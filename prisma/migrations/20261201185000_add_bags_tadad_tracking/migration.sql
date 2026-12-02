-- AlterTable
ALTER TABLE `opening_stock_items` ADD COLUMN `bags` DECIMAL(19, 6) NOT NULL DEFAULT 0.000000;

-- AlterTable
ALTER TABLE `stock_batches` ADD COLUMN `initialBags` DECIMAL(19, 6) NOT NULL DEFAULT 0.000000,
    ADD COLUMN `remainingBags` DECIMAL(19, 6) NOT NULL DEFAULT 0.000000;

-- AlterTable
ALTER TABLE `stock_movements` ADD COLUMN `bags` DECIMAL(19, 6) NOT NULL DEFAULT 0.000000;

-- AlterTable
ALTER TABLE `stock_allocations` ADD COLUMN `allocatedBags` DECIMAL(19, 6) NOT NULL DEFAULT 0.000000;

-- AlterTable
ALTER TABLE `purchase_invoice_items` ADD COLUMN `bags` DECIMAL(19, 6) NOT NULL DEFAULT 0.000000;

-- AlterTable
ALTER TABLE `purchase_return_items` ADD COLUMN `bags` DECIMAL(19, 6) NOT NULL DEFAULT 0.000000;

-- AlterTable
ALTER TABLE `consignment_receipt_items` ADD COLUMN `bags` DECIMAL(19, 6) NOT NULL DEFAULT 0.000000;

-- AlterTable
ALTER TABLE `consignment_return_items` ADD COLUMN `bags` DECIMAL(19, 6) NOT NULL DEFAULT 0.000000;

-- AlterTable
ALTER TABLE `sales_invoice_items` ADD COLUMN `bags` DECIMAL(19, 6) NOT NULL DEFAULT 0.000000;

-- AlterTable
ALTER TABLE `sales_return_items` ADD COLUMN `bags` DECIMAL(19, 6) NOT NULL DEFAULT 0.000000;
