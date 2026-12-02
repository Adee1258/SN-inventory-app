import { Decimal, toQuantity, toMoney, formatQuantity, formatMoney } from './decimal-utils.js';
import type { StockOwnershipType } from '@erp/shared-types';

export interface EligibleBatchInput {
  id: number;
  batchNumber: string;
  ownershipType: StockOwnershipType;
  supplierId?: number | null;
  receivedDate: string | Date;
  remainingBaseQty: Decimal.Value;
  initialBags?: Decimal.Value;
  remainingBags?: Decimal.Value;
  unitCost: Decimal.Value; // Landed cost for OWN, 0 for CONSIGNMENT
}

export interface FifoAllocationLine {
  batchId: number;
  batchNumber: string;
  allocatedBaseQty: string;
  allocatedBags: string;
  unitCost: string;
  totalCost: string;
  newRemainingBaseQty: string;
  newRemainingBags: string;
  isExhausted: boolean;
}

export interface FifoAllocationResult {
  totalAllocatedBaseQty: string;
  totalAllocatedBags: string;
  totalCogs: string; // Zero for CONSIGNMENT
  allocations: FifoAllocationLine[];
}

/**
 * Deterministic FIFO batch allocation algorithm.
 * Allocates from oldest eligible batches first.
 * Throws an error if available stock is insufficient to prevent negative inventory.
 */
export function allocateFifo(
  batches: EligibleBatchInput[],
  requestedBaseQty: Decimal.Value,
  expectedOwnership: StockOwnershipType,
  expectedSupplierId?: number | null,
  requestedBags?: Decimal.Value
): FifoAllocationResult {
  const reqQtyDec = toQuantity(requestedBaseQty);
  const reqBagsDec = requestedBags !== undefined && requestedBags !== '' ? toQuantity(requestedBags) : new Decimal(0);

  if (reqQtyDec.isZero() && reqBagsDec.isZero()) {
    return {
      totalAllocatedBaseQty: '0.000000',
      totalAllocatedBags: '0.000000',
      totalCogs: '0.0000',
      allocations: [],
    };
  }

  if (reqQtyDec.isNegative()) {
    throw new Error(`Requested allocation quantity cannot be negative: ${requestedBaseQty}`);
  }
  if (reqBagsDec.isNegative()) {
    throw new Error(`Requested allocation bags cannot be negative: ${requestedBags}`);
  }

  // Filter batches matching exact ownership and supplier restriction
  const eligible = batches.filter((b) => {
    if (b.ownershipType !== expectedOwnership) return false;
    if (expectedOwnership === 'CONSIGNMENT') {
      if (!expectedSupplierId) {
        throw new Error('Consignment stock allocation requires an explicit supplierId');
      }
      return b.supplierId === expectedSupplierId;
    }
    return true;
  });

  // Sort deterministically: receivedDate ASC, then id ASC
  eligible.sort((a, b) => {
    const timeA = new Date(a.receivedDate).getTime();
    const timeB = new Date(b.receivedDate).getTime();
    if (timeA !== timeB) return timeA - timeB;
    return a.id - b.id;
  });

  // Check total available
  const totalAvailable = eligible.reduce((acc, b) => acc.plus(toQuantity(b.remainingBaseQty)), new Decimal(0));

  if (totalAvailable.lessThan(reqQtyDec)) {
    throw new Error(
      `INSUFFICIENT_STOCK: Requested ${formatQuantity(reqQtyDec)} KG, but only ${formatQuantity(
        totalAvailable
      )} KG is available under ${expectedOwnership}${
        expectedSupplierId ? ` (Supplier ID: ${expectedSupplierId})` : ''
      }`
    );
  }

  const anyBatchTracksBags = eligible.some((b) =>
    toQuantity(b.initialBags ?? b.remainingBags ?? 0).greaterThan(0)
  );
  const totalAvailableBags = eligible.reduce(
    (acc, b) => acc.plus(toQuantity(b.remainingBags ?? 0)),
    new Decimal(0)
  );

  if (reqBagsDec.greaterThan(0) && anyBatchTracksBags && totalAvailableBags.lessThan(reqBagsDec)) {
    throw new Error(
      `INSUFFICIENT_BAGS: اسٹاک میں اتنی تعداد موجود نہیں ہے — مطلوب: ${parseFloat(
        formatQuantity(reqBagsDec)
      )}, دستیاب: ${parseFloat(formatQuantity(totalAvailableBags))}`
    );
  }

  let qtyRemainingToAllocate = reqQtyDec;
  let accumulatedCogs = new Decimal(0);
  const allocations: FifoAllocationLine[] = [];

  for (const batch of eligible) {
    if (qtyRemainingToAllocate.isZero()) break;
    const batchRemaining = toQuantity(batch.remainingBaseQty);
    if (batchRemaining.isZero() || batchRemaining.isNegative()) continue;

    let takeQty: Decimal;
    let newRemaining: Decimal;
    let isExhausted = false;

    if (batchRemaining.lessThanOrEqualTo(qtyRemainingToAllocate)) {
      takeQty = batchRemaining;
      newRemaining = new Decimal(0);
      isExhausted = true;
    } else {
      takeQty = qtyRemainingToAllocate;
      newRemaining = batchRemaining.minus(takeQty);
      isExhausted = false;
    }

    const unitCostDec = toMoney(batch.unitCost);
    // For consignment, COGS is always 0.0000
    const lineCost = expectedOwnership === 'OWN' ? toMoney(takeQty.times(unitCostDec)) : new Decimal(0);

    accumulatedCogs = accumulatedCogs.plus(lineCost);
    qtyRemainingToAllocate = qtyRemainingToAllocate.minus(takeQty);

    const batchRemBags = toQuantity(batch.remainingBags ?? 0);

    allocations.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      allocatedBaseQty: formatQuantity(takeQty),
      allocatedBags: '0.000000',
      unitCost: formatMoney(unitCostDec),
      totalCost: formatMoney(lineCost),
      newRemainingBaseQty: formatQuantity(newRemaining),
      newRemainingBags: formatQuantity(batchRemBags),
      isExhausted,
    });
  }

  // Allocate bags in deterministic FIFO order
  let bagsRemainingToAllocate = anyBatchTracksBags ? reqBagsDec : new Decimal(0);
  let totalAllocatedBagsDec = new Decimal(0);
  const allocatedBatchIds = new Set<number>();

  for (const alloc of allocations) {
    allocatedBatchIds.add(alloc.batchId);
    if (bagsRemainingToAllocate.isZero()) continue;
    const batch = eligible.find((b) => b.id === alloc.batchId);
    if (!batch) continue;
    const batchRemBags = toQuantity(batch.remainingBags ?? 0);
    if (batchRemBags.isZero() || batchRemBags.isNegative()) continue;

    const takeBags = batchRemBags.lessThanOrEqualTo(bagsRemainingToAllocate)
      ? batchRemBags
      : bagsRemainingToAllocate;
    const newRemBags = batchRemBags.minus(takeBags);

    alloc.allocatedBags = formatQuantity(takeBags);
    alloc.newRemainingBags = formatQuantity(newRemBags);
    bagsRemainingToAllocate = bagsRemainingToAllocate.minus(takeBags);
    totalAllocatedBagsDec = totalAllocatedBagsDec.plus(takeBags);
  }

  // If weight was satisfied by earlier batch(es) but bags span into subsequent eligible batch(es)
  if (bagsRemainingToAllocate.greaterThan(0)) {
    for (const batch of eligible) {
      if (bagsRemainingToAllocate.isZero()) break;
      if (allocatedBatchIds.has(batch.id)) continue;
      const batchRemBags = toQuantity(batch.remainingBags ?? 0);
      if (batchRemBags.isZero() || batchRemBags.isNegative()) continue;

      const takeBags = batchRemBags.lessThanOrEqualTo(bagsRemainingToAllocate)
        ? batchRemBags
        : bagsRemainingToAllocate;
      const newRemBags = batchRemBags.minus(takeBags);
      const batchRemQty = toQuantity(batch.remainingBaseQty);

      allocations.push({
        batchId: batch.id,
        batchNumber: batch.batchNumber,
        allocatedBaseQty: '0.000000',
        allocatedBags: formatQuantity(takeBags),
        unitCost: formatMoney(toMoney(batch.unitCost)),
        totalCost: '0.0000',
        newRemainingBaseQty: formatQuantity(batchRemQty),
        newRemainingBags: formatQuantity(newRemBags),
        isExhausted: batchRemQty.isZero(),
      });

      bagsRemainingToAllocate = bagsRemainingToAllocate.minus(takeBags);
      totalAllocatedBagsDec = totalAllocatedBagsDec.plus(takeBags);
    }
  }

  return {
    totalAllocatedBaseQty: formatQuantity(reqQtyDec),
    totalAllocatedBags: formatQuantity(totalAllocatedBagsDec),
    totalCogs: formatMoney(accumulatedCogs),
    allocations,
  };
}
