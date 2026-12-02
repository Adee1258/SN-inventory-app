import React from 'react';

const DIGIT_MAP: Record<string, string> = {
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

/**
 * Normalizes Urdu/Arabic digits and decimal separators (۔, ،, ٫, ,) into
 * standard ASCII decimal characters (`0-9`, `.`, and optional leading `-`).
 */
export function sanitizeDecimalInput(raw: string, allowNegative = false): string {
  let out = '';
  let hasDot = false;

  for (let i = 0; i < raw.length; i += 1) {
    let ch = raw[i];
    if (DIGIT_MAP[ch] !== undefined) {
      ch = DIGIT_MAP[ch];
    } else if (ch === '۔' || ch === '٫' || ch === '،' || ch === ',') {
      ch = '.';
    } else if (ch === '−') {
      ch = '-';
    }

    if (allowNegative && ch === '-' && out.length === 0) {
      out += '-';
    } else if (ch === '.' && !hasDot) {
      hasDot = true;
      out += '.';
    } else if (ch >= '0' && ch <= '9') {
      out += ch;
    }
  }

  return out;
}

/**
 * Cleans dangling decimal markers on blur (e.g. `.5` -> `0.5`, `5.` -> `5`).
 */
export function normalizeDecimalOnBlur(raw: string, allowNegative = false): string {
  let cleaned = sanitizeDecimalInput(raw, allowNegative);
  if (!cleaned || cleaned === '-' || cleaned === '.' || cleaned === '-.') {
    return '';
  }
  if (cleaned.startsWith('.')) {
    cleaned = `0${cleaned}`;
  } else if (cleaned.startsWith('-.')) {
    cleaned = `-0.${cleaned.slice(2)}`;
  }
  if (cleaned.endsWith('.')) {
    cleaned = cleaned.slice(0, -1);
  }
  return cleaned;
}

export interface DecimalInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  allowNegative?: boolean;
  step?: string | number;
  min?: string | number;
  max?: string | number;
}

/**
 * Locale- and keyboard-independent decimal input.
 * Avoids `<input type="number">` blocking `.` when Windows keyboard is Urdu (`۔`)
 * or regional decimal separator differs from `.`.
 */
export const DecimalInput = React.forwardRef<HTMLInputElement, DecimalInputProps>(
  (
    {
      allowNegative = false,
      step: _step,
      min: _min,
      max: _max,
      onChange,
      onBlur,
      dir,
      autoComplete,
      ...rest
    },
    ref
  ) => {
    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      const caret = e.target.selectionStart;
      const cleaned = sanitizeDecimalInput(raw, allowNegative);

      if (cleaned !== raw) {
        e.target.value = cleaned;
        if (caret !== null) {
          const nextCaret = sanitizeDecimalInput(raw.slice(0, caret), allowNegative).length;
          requestAnimationFrame(() => {
            if (document.activeElement === e.target) {
              e.target.setSelectionRange(nextCaret, nextCaret);
            }
          });
        }
      }

      onChange?.(e);
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      const normalized = normalizeDecimalOnBlur(raw, allowNegative);
      if (normalized !== raw) {
        e.target.value = normalized;
        onChange?.(e as unknown as React.ChangeEvent<HTMLInputElement>);
      }
      onBlur?.(e);
    };

    return (
      <input
        ref={ref}
        type="text"
        inputMode="decimal"
        lang="en"
        dir={dir ?? 'ltr'}
        autoComplete={autoComplete ?? 'off'}
        onChange={handleChange}
        onBlur={handleBlur}
        {...rest}
      />
    );
  }
);

DecimalInput.displayName = 'DecimalInput';
