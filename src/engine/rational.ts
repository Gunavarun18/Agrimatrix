import type { Rational } from '../types/agrimatrix';

/**
 * Compute greatest common divisor for two non-negative BigInts.
 */
export function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

/**
 * Create a normalized Rational fraction with positive denominator and reduced terms.
 */
export function makeRational(num: bigint, den: bigint = 1n): Rational {
  if (den === 0n) {
    throw new Error('Division by zero in rational arithmetic');
  }
  if (num === 0n) {
    return { num: 0n, den: 1n };
  }
  let n = num;
  let d = den;
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = gcdBigInt(n, d);
  return { num: n / g, den: d / g };
}

export const R_ZERO: Rational = { num: 0n, den: 1n };
export const R_ONE: Rational = { num: 1n, den: 1n };

export function addR(a: Rational, b: Rational): Rational {
  return makeRational(a.num * b.den + b.num * a.den, a.den * b.den);
}

export function subR(a: Rational, b: Rational): Rational {
  return makeRational(a.num * b.den - b.num * a.den, a.den * b.den);
}

export function mulR(a: Rational, b: Rational): Rational {
  return makeRational(a.num * b.num, a.den * b.den);
}

export function divR(a: Rational, b: Rational): Rational {
  if (b.num === 0n) {
    throw new Error('Division by zero in rational division');
  }
  return makeRational(a.num * b.den, a.den * b.num);
}

export function negR(a: Rational): Rational {
  return { num: -a.num, den: a.den };
}

export function absR(a: Rational): Rational {
  return a.num < 0n ? { num: -a.num, den: a.den } : a;
}

export function isZeroR(a: Rational): boolean {
  return a.num === 0n;
}

export function rationalToNumber(r: Rational): number {
  return Number(r.num) / Number(r.den);
}

export function formatRational(r: Rational): string {
  if (r.den === 1n) return r.num.toString();
  return `${r.num.toString()}/${r.den.toString()}`;
}

export function rationalExceedsPrecisionLimit(r: Rational, maxDigits = 36): boolean {
  return r.num.toString().length > maxDigits || r.den.toString().length > maxDigits;
}

/**
 * Parse a decimal or fraction string (e.g., "-3/4", "2.5", "7") into both numeric value
 * and an exact Rational representation when exactness can be guaranteed.
 */
export function parseNumberOrFraction(raw: string): {
  value: number;
  rational: Rational | null;
  isExactInput: boolean;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { value: NaN, rational: null, isExactInput: false, error: 'Empty cell' };
  }

  // Handle fraction p/q
  if (trimmed.includes('/')) {
    const parts = trimmed.split('/');
    if (parts.length !== 2) {
      return { value: NaN, rational: null, isExactInput: false, error: 'Invalid fraction syntax' };
    }
    const left = parts[0]!.trim();
    const right = parts[1]!.trim();
    if (!/^[+-]?\d+$/.test(left) || !/^[+-]?\d+$/.test(right)) {
      return {
        value: NaN,
        rational: null,
        isExactInput: false,
        error: 'Fraction must use integer numerator and denominator',
      };
    }
    const den = BigInt(right);
    if (den === 0n) {
      return { value: NaN, rational: null, isExactInput: false, error: 'Denominator cannot be zero' };
    }
    const r = makeRational(BigInt(left), den);
    const val = rationalToNumber(r);
    if (!Number.isFinite(val)) {
      return { value: NaN, rational: null, isExactInput: false, error: 'Value out of range' };
    }
    return { value: val, rational: r, isExactInput: true };
  }

  // Handle standard integer / decimal
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    return { value: NaN, rational: null, isExactInput: false, error: 'Must be a finite number or p/q' };
  }

  // Convert exact decimal string without floating-point binary rounding drift
  const match = /^([+-])?(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(trimmed);
  if (match) {
    const sign = match[1] === '-' ? -1n : 1n;
    const intPart = match[2] ?? '0';
    const fracPart = match[3] ?? '';
    const exp = match[4] ? Number.parseInt(match[4], 10) : 0;

    if (Math.abs(exp) <= 12 && fracPart.length <= 12) {
      const digits = BigInt(intPart + fracPart) * sign;
      const netExp = exp - fracPart.length;
      if (netExp >= 0) {
        const factor = 10n ** BigInt(netExp);
        return { value: num, rational: makeRational(digits * factor, 1n), isExactInput: true };
      }
      const factor = 10n ** BigInt(-netExp);
      return { value: num, rational: makeRational(digits, factor), isExactInput: true };
    }
  }

  return { value: num, rational: null, isExactInput: false };
}

/**
 * Convert a finite JS number to an exact Rational if it represents a clean integer
 * or decimal with up to `maxDecimalPlaces` places; otherwise returns null.
 */
export function numberToExactRational(val: number, maxDecimalPlaces = 6): Rational | null {
  if (!Number.isFinite(val)) return null;
  if (val === 0) return R_ZERO;
  if (Math.abs(val) > 1e12) return null;
  const roundedInt = Math.round(val);
  if (
    roundedInt !== 0 &&
    Math.abs(val - roundedInt) < 1e-12 * Math.max(1, Math.abs(roundedInt))
  ) {
    return makeRational(BigInt(roundedInt), 1n);
  }
  const fixed = val.toFixed(maxDecimalPlaces);
  const back = Number(fixed);
  if (back !== 0 && Math.abs(val - back) < 1e-12 * Math.abs(val)) {
    const parsed = parseNumberOrFraction(fixed);
    return parsed.rational;
  }
  return null;
}

/**
 * Format a numeric value cleanly for scientific display, stripping -0 and tiny float dust.
 */
export function formatScalar(
  value: number,
  options?: { decimals?: number; tol?: number; rational?: Rational | null; preferExact?: boolean }
): string {
  const tol = options?.tol ?? 1e-10;
  const decimals = options?.decimals ?? 4;
  if (!Number.isFinite(value)) return String(value);
  if (options?.preferExact && options.rational) {
    return formatRational(options.rational);
  }
  const clean = Math.abs(value) < tol ? 0 : value;
  const nearInt = Math.round(clean);
  if (Math.abs(clean - nearInt) < tol) {
    return String(nearInt === 0 ? 0 : nearInt);
  }
  const fixed = clean.toFixed(decimals);
  return fixed.replace(/\.?0+$/, '') || '0';
}
