import type { Rational } from '../types/agrimatrix';
import { ComplexNumber, formatComplex } from './eigen';
import {
  formatScalar,
  gcdBigInt,
  numberToExactRational,
  parseNumberOrFraction,
} from './rational';

export interface PolynomialStep {
  title: string;
  detail: string;
}

export interface PolynomialSolveResult {
  degree: number;
  equationText: string;
  roots: { value: ComplexNumber; multiplicity: number; residual: number; isRationalExact?: string }[];
  discriminant: number | null;
  steps: PolynomialStep[];
  companionMatrix: number[][] | null;
  evaluateAt: (x: number) => number;
  error?: string;
}

export interface ReciprocalPolyResult {
  variant: 'even-plus' | 'even-minus' | 'odd-plus';
  equationText: string;
  isValidReciprocal: boolean;
  steps: PolynomialStep[];
  tValues: ComplexNumber[];
  roots: { value: ComplexNumber; residual: number }[];
  error?: string;
}

export interface RationalReciprocalResult {
  equationText: string;
  excludedValues: number[];
  simplifiedQuadraticText: string;
  validRoots: ComplexNumber[];
  extraneousRoots: number[];
  steps: PolynomialStep[];
  error?: string;
}

function evalRealPoly(coeffsDesc: number[], x: number): number {
  let acc = 0;
  for (const c of coeffsDesc) {
    acc = acc * x + c;
  }
  return acc;
}

function evalComplexPoly(coeffsDesc: number[], z: ComplexNumber): ComplexNumber {
  let re = 0;
  let im = 0;
  for (const c of coeffsDesc) {
    const nextRe = re * z.re - im * z.im + c;
    const nextIm = re * z.im + im * z.re;
    re = nextRe;
    im = nextIm;
  }
  return { re, im };
}

export function formatPolynomial(coeffsDesc: number[], variable = 'x'): string {
  const deg = coeffsDesc.length - 1;
  const maxMag = Math.max(1e-300, ...coeffsDesc.map((c) => Math.abs(c)));
  const parts: string[] = [];
  coeffsDesc.forEach((c, idx) => {
    const p = deg - idx;
    if (c === 0 || Math.abs(c) < maxMag * 1e-13) return;
    const isFirst = parts.length === 0;
    const sign = c < 0 ? (isFirst ? '−' : ' − ') : isFirst ? '' : ' + ';
    const mag = Math.abs(c);
    const numStr = p > 0 && Math.abs(mag - 1) < 1e-9 ? '' : formatScalar(mag, { decimals: 4 });
    const vStr = p === 0 ? '' : p === 1 ? variable : `${variable}^${p}`;
    parts.push(`${sign}${numStr}${vStr}`);
  });
  return parts.length > 0 ? `${parts.join('')} = 0` : '0 = 0';
}

function buildCompanionMatrix(coeffsDesc: number[]): number[][] | null {
  const deg = coeffsDesc.length - 1;
  const maxMag = Math.max(1e-300, ...coeffsDesc.map((c) => Math.abs(c)));
  if (deg < 1 || Math.abs(coeffsDesc[0]!) <= maxMag * 1e-13) return null;
  const a0 = coeffsDesc[0]!;
  return Array.from({ length: deg }, (_, r) =>
    Array.from({ length: deg }, (__, c) => {
      if (r === deg - 1) return -coeffsDesc[deg - c]! / a0;
      return c === r + 1 ? 1 : 0;
    })
  );
}

function getPositiveDivisors(n: number): number[] {
  const absN = Math.abs(Math.round(n));
  if (absN === 0 || absN > 1_000_000) return [];
  const divs = new Set<number>();
  for (let i = 1; i * i <= absN; i++) {
    if (absN % i === 0) {
      divs.add(i);
      divs.add(absN / i);
    }
  }
  return Array.from(divs).sort((a, b) => a - b);
}

function evalHomogeneousIntPoly(ints: bigint[], p: bigint, q: bigint): bigint {
  // Sum_{i=0..d} ints[i] * p^(d-i) * q^i === 0 iff p/q is an exact root
  const d = ints.length - 1;
  let sum = 0n;
  let qPow = 1n;
  const pPows = new Array<bigint>(d + 1);
  pPows[0] = 1n;
  for (let i = 1; i <= d; i++) pPows[i] = pPows[i - 1]! * p;

  for (let i = 0; i <= d; i++) {
    sum += ints[i]! * pPows[d - i]! * qPow;
    qPow *= q;
  }
  return sum;
}

function tryFindRationalRoots(
  coeffsDesc: number[],
  exactRationals?: Rational[] | null
): { root: number; label: string; rationalValue: Rational }[] {
  if (coeffsDesc.length < 2) return [];

  // Convert floats or exact Rationals into cleared primitive integers via LCM of denominators
  let rats: Rational[] | null = exactRationals && exactRationals.length === coeffsDesc.length ? exactRationals : null;
  if (!rats) {
    const converted: Rational[] = [];
    for (const c of coeffsDesc) {
      const r = numberToExactRational(c);
      if (!r) return [];
      converted.push(r);
    }
    rats = converted;
  }

  let lcm = 1n;
  for (const r of rats) {
    const g = gcdBigInt(lcm, r.den);
    lcm = (lcm / g) * r.den;
    if (lcm > 1_000_000n) return [];
  }

  const bigInts = rats.map((r) => r.num * (lcm / r.den));
  if (bigInts[0] === 0n || bigInts[bigInts.length - 1] === 0n) return [];

  const maxAbsBig = bigInts.reduce((acc, v) => {
    const av = v < 0n ? -v : v;
    return av > acc ? av : acc;
  }, 0n);
  if (maxAbsBig > 10_000_000n) return [];

  const leadNum = Number(bigInts[0]!);
  const tailNum = Number(bigInts[bigInts.length - 1]!);
  const pDivs = getPositiveDivisors(tailNum);
  const qDivs = getPositiveDivisors(leadNum);
  if (pDivs.length === 0 || qDivs.length === 0) return [];

  const found: { root: number; label: string; rationalValue: Rational }[] = [];
  const seen = new Set<string>();

  for (const p of pDivs) {
    for (const q of qDivs) {
      for (const sign of [1, -1]) {
        const bp = BigInt(sign * p);
        const bq = BigInt(q);
        const g = gcdBigInt(bp < 0n ? -bp : bp, bq);
        const pn = bp / g;
        const qd = bq / g;
        const key = `${pn}/${qd}`;
        if (seen.has(key)) continue;
        seen.add(key);

        if (evalHomogeneousIntPoly(bigInts, pn, qd) === 0n) {
          const val = Number(pn) / Number(qd);
          found.push({
            root: val,
            label: qd === 1n ? `${pn}` : key,
            rationalValue: { num: pn, den: qd },
          });
        }
      }
    }
  }
  return found;
}

function syntheticDivide(coeffsDesc: number[], root: number): number[] {
  const out: number[] = [coeffsDesc[0]!];
  for (let i = 1; i < coeffsDesc.length - 1; i++) {
    out.push(coeffsDesc[i]! + out[i - 1]! * root);
  }
  return out;
}

function solveQuadraticNumeric(a: number, b: number, c: number): ComplexNumber[] {
  const disc = b * b - 4 * a * c;
  const discScale = Math.max(b * b, Math.abs(4 * a * c), 1e-300);
  const discTol = discScale * 1e-12;

  if (disc > discTol) {
    const s = Math.sqrt(disc);
    // Vieta formula avoids catastrophic cancellation when |4ac| << b^2
    const q = -0.5 * (b + (b >= 0 ? s : -s));
    const r1 = q !== 0 ? q / a : (-b - s) / (2 * a);
    const r2 = q !== 0 ? c / q : (-b + s) / (2 * a);
    return r1 >= r2
      ? [
          { re: r1, im: 0 },
          { re: r2, im: 0 },
        ]
      : [
          { re: r2, im: 0 },
          { re: r1, im: 0 },
        ];
  }
  if (Math.abs(disc) <= discTol) {
    const r = -b / (2 * a);
    return [
      { re: r, im: 0 },
      { re: r, im: 0 },
    ];
  }
  const s = Math.sqrt(-disc) / (2 * a);
  return [
    { re: -b / (2 * a), im: Math.abs(s) },
    { re: -b / (2 * a), im: -Math.abs(s) },
  ];
}

function findComplexRootsDurandKerner(coeffsDesc: number[]): ComplexNumber[] {
  const deg = coeffsDesc.length - 1;
  if (deg === 1) return [{ re: -coeffsDesc[1]! / coeffsDesc[0]!, im: 0 }];
  if (deg === 2) return solveQuadraticNumeric(coeffsDesc[0]!, coeffsDesc[1]!, coeffsDesc[2]!);

  const lead = coeffsDesc[0]!;
  const monic = coeffsDesc.map((c) => c / lead);

  let polyScale = 1;
  for (let k = 1; k <= deg; k++) {
    const ck = Math.abs(monic[k]!);
    if (ck > 0) polyScale = Math.max(polyScale, Math.pow(ck, 1 / k));
  }
  if (!Number.isFinite(polyScale) || polyScale === 0) polyScale = 1;

  const scaledMonic = monic.map((c, k) => c / Math.pow(polyScale, k));
  const radius = 1 + Math.max(...scaledMonic.slice(1).map((c) => Math.abs(c)));
  const roots: ComplexNumber[] = Array.from({ length: deg }, (_, k) => {
    const angle = (2 * Math.PI * k) / deg + 0.19;
    return { re: radius * Math.cos(angle), im: radius * Math.sin(angle) };
  });

  for (let iter = 0; iter < 500; iter++) {
    let maxStep = 0;
    for (let i = 0; i < deg; i++) {
      const zi = roots[i]!;
      const pVal = evalComplexPoly(scaledMonic, zi);
      let dr = 1,
        di = 0;
      for (let j = 0; j < deg; j++) {
        if (i === j) continue;
        const vr = zi.re - roots[j]!.re;
        const vi = zi.im - roots[j]!.im;
        const nr = dr * vr - di * vi;
        const ni = dr * vi + di * vr;
        dr = nr;
        di = ni;
      }
      const mag = dr * dr + di * di;
      if (mag < 1e-30) continue;
      const sr = (pVal.re * dr + pVal.im * di) / mag;
      const si = (pVal.im * dr - pVal.re * di) / mag;
      roots[i] = { re: zi.re - sr, im: zi.im - si };
      maxStep = Math.max(maxStep, Math.hypot(sr, si));
    }
    if (maxStep < 1e-13) break;
  }

  return roots.map((r) => {
    const re = r.re * polyScale;
    const im = r.im * polyScale;
    const rootMag = Math.max(Math.hypot(re, im), polyScale * 1e-12);
    return {
      re: Math.abs(re) < 1e-11 * polyScale ? 0 : re,
      im: Math.abs(im) < 1e-7 * rootMag ? 0 : im,
    };
  });
}

/**
 * Solve a polynomial equation of degree 1..5 with educational step-by-step derivations.
 */
export function solvePolynomialEquation(rawCoeffs: string[]): PolynomialSolveResult {
  const parsed = rawCoeffs.map((s) => parseNumberOrFraction(s));
  if (parsed.some((p) => p.error || !Number.isFinite(p.value))) {
    return {
      degree: 0,
      equationText: '',
      roots: [],
      discriminant: null,
      steps: [],
      companionMatrix: null,
      evaluateAt: () => NaN,
      error: 'All polynomial coefficients must be valid finite numbers or fractions.',
    };
  }

  let coeffs = parsed.map((p) => p.value);
  const rawMax = Math.max(1e-300, ...coeffs.map((c) => Math.abs(c)));
  // Strip leading zeros using scale-relative check
  while (coeffs.length > 1 && Math.abs(coeffs[0]!) <= rawMax * 1e-13) {
    coeffs = coeffs.slice(1);
  }

  const deg = coeffs.length - 1;
  if (deg < 1) {
    const c0 = coeffs[0] ?? 0;
    return {
      degree: 0,
      equationText: `${formatScalar(c0)} = 0`,
      roots: [],
      discriminant: null,
      steps: [
        {
          title: 'Constant Equation',
          detail:
            Math.abs(c0) <= rawMax * 1e-13 || c0 === 0
              ? '0 = 0 is an identity satisfied by all x.'
              : `${formatScalar(c0)} = 0 has no solution.`,
        },
      ],
      companionMatrix: null,
      evaluateAt: () => c0,
      error:
        Math.abs(c0) <= rawMax * 1e-13 || c0 === 0
          ? 'Identity 0 = 0: every real/complex x is a solution.'
          : `Contradiction ${formatScalar(c0)} = 0: no solution exists.`,
    };
  }

  const steps: PolynomialStep[] = [];
  const equationText = formatPolynomial(coeffs, 'x');
  steps.push({
    title: 'Standard Polynomial Form',
    detail: `Degree ${deg} equation: ${equationText}`,
  });

  const coeffScale = Math.max(1e-300, ...coeffs.map((c) => Math.abs(c)));
  const allRoots: { value: ComplexNumber; exactLabel?: string }[] = [];
  let working = [...coeffs];

  // Factor out x = 0 roots first
  while (working.length > 1 && Math.abs(working[working.length - 1]!) <= coeffScale * 1e-12) {
    allRoots.push({ value: { re: 0, im: 0 }, exactLabel: '0' });
    working = working.slice(0, -1);
  }
  if (allRoots.length > 0) {
    steps.push({
      title: 'Factor Out Zero Roots',
      detail: `Constant term is 0, so x^${allRoots.length} factors out (x = 0 with multiplicity ${allRoots.length}). Reduced polynomial: ${formatPolynomial(working, 'x')}`,
    });
  }

  let discriminant: number | null = null;
  if (working.length === 3) {
    const [a, b, c] = working as [number, number, number];
    discriminant = b * b - 4 * a * c;
    const discTol = Math.max(b * b, Math.abs(4 * a * c), 1e-300) * 1e-12;
    const nature =
      discriminant > discTol
        ? 'Two distinct real roots'
        : Math.abs(discriminant) <= discTol
          ? 'One repeated real root'
          : 'Two complex conjugate roots';
    steps.push({
      title: 'Quadratic Formula & Discriminant',
      detail: `Δ = b² − 4ac = (${formatScalar(b)})² − 4(${formatScalar(a)})(${formatScalar(c)}) = ${formatScalar(discriminant)} → ${nature}.`,
    });
    const qRoots = solveQuadraticNumeric(a, b, c);
    for (const r of qRoots) allRoots.push({ value: r });
  } else if (working.length === 2) {
    const [a, b] = working as [number, number];
    const x = -b / a;
    steps.push({
      title: 'Linear Root',
      detail: `${formatScalar(a)}x + ${formatScalar(b)} = 0 ⇒ x = ${formatScalar(x)}.`,
    });
    allRoots.push({ value: { re: x, im: 0 } });
  } else if (working.length > 3) {
    // Rational Root Test + Synthetic Division deflation while degree > 2
    while (working.length > 3) {
      const ratCandidates = tryFindRationalRoots(working);
      if (ratCandidates.length === 0) break;
      const hit = ratCandidates[0]!;
      allRoots.push({ value: { re: hit.root, im: 0 }, exactLabel: hit.label });
      const nextWorking = syntheticDivide(working, hit.root);
      steps.push({
        title: `Rational Root & Synthetic Division (x = ${hit.label})`,
        detail: `P(${hit.label}) = 0. Dividing by (x − ${hit.label}) gives depressed quotient ${formatPolynomial(nextWorking, 'x')}`,
      });
      working = nextWorking;
    }

    if (working.length === 3) {
      const [a, b, c] = working as [number, number, number];
      discriminant = b * b - 4 * a * c;
      steps.push({
        title: 'Solve Remaining Quadratic Factor',
        detail: `Δ = ${formatScalar(discriminant)} for ${formatPolynomial(working, 'x')}.`,
      });
      for (const r of solveQuadraticNumeric(a, b, c)) allRoots.push({ value: r });
    } else if (working.length > 3) {
      steps.push({
        title: 'Companion Matrix & Numerical Root Extraction',
        detail: `No further rational factors found. Remaining degree-${working.length - 1} factor ${formatPolynomial(working, 'x')} solved via scaled Durand-Kerner complex iteration.`,
      });
      for (const r of findComplexRootsDurandKerner(working)) {
        allRoots.push({ value: r });
      }
    }
  }

  // Group multiplicity using scale-aware tolerance
  const rootMax = Math.max(1e-12, ...allRoots.map((item) => Math.hypot(item.value.re, item.value.im)));
  const groupTol = 1e-5 * rootMax;
  const grouped: { value: ComplexNumber; multiplicity: number; residual: number; isRationalExact?: string }[] = [];
  for (const item of allRoots) {
    const res = evalComplexPoly(coeffs, item.value);
    const resMag = Math.hypot(res.re, res.im);
    const match = grouped.find(
      (g) => Math.hypot(g.value.re - item.value.re, g.value.im - item.value.im) < groupTol
    );
    if (match) {
      match.multiplicity++;
    } else {
      grouped.push({
        value: item.value,
        multiplicity: 1,
        residual: resMag,
        isRationalExact: item.exactLabel,
      });
    }
  }

  return {
    degree: deg,
    equationText,
    roots: grouped,
    discriminant,
    steps,
    companionMatrix: buildCompanionMatrix(coeffs),
    evaluateAt: (x: number) => evalRealPoly(coeffs, x),
  };
}

/**
 * Dedicated Educational Solver for Symmetric / Skew-Symmetric Reciprocal Polynomial Equations:
 * - even-plus: a x^4 + b x^3 + c x^2 + b x + a = 0   (substitute t = x + 1/x)
 * - even-minus: a x^4 + b x^3 + c x^2 - b x + a = 0  (substitute t = x - 1/x)
 * - odd-plus: a x^5 + b x^4 + c x^3 + c x^2 + b x + a = 0 (extract x = -1, reduce to even-plus)
 */
export function solveSymmetricReciprocal(
  variant: 'even-plus' | 'even-minus' | 'odd-plus',
  rawParams: string[]
): ReciprocalPolyResult {
  const parsed = rawParams.map((s) => parseNumberOrFraction(s));
  if (parsed.some((p) => p.error || !Number.isFinite(p.value))) {
    return {
      variant,
      equationText: '',
      isValidReciprocal: false,
      steps: [],
      tValues: [],
      roots: [],
      error: 'Coefficients must be valid finite numbers or fractions.',
    };
  }

  const nums = parsed.map((p) => p.value);
  const a = nums[0] ?? 1;
  const b = nums[1] ?? 0;
  const c = nums[2] ?? 0;
  const scale = Math.max(Math.abs(a), Math.abs(b), Math.abs(c), 1e-300);

  if (Math.abs(a) <= scale * 1e-13) {
    return {
      variant,
      equationText: '',
      isValidReciprocal: false,
      steps: [],
      tValues: [],
      roots: [],
      error: 'Leading coefficient a cannot be zero for a standard reciprocal equation.',
    };
  }

  const steps: PolynomialStep[] = [];
  let fullCoeffs: number[];
  let working4Coeffs: [number, number, number]; // [a, b, c] for degree-4 inner equation

  if (variant === 'odd-plus') {
    fullCoeffs = [a, b, c, c, b, a];
    const eqText = formatPolynomial(fullCoeffs, 'x');
    steps.push({
      title: 'Step 1 — Odd-Degree Type I Reciprocal Check',
      detail: `${eqText} satisfies P(x) = x⁵ P(1/x), so x = −1 is guaranteed to be a root.`,
    });
    const q4 = syntheticDivide(fullCoeffs, -1); // [a, b-a, c-b+a, b-a, a]
    working4Coeffs = [q4[0]!, q4[1]!, q4[2]!];
    steps.push({
      title: 'Step 2 — Factor Out (x + 1)',
      detail: `Dividing by (x + 1) produces the symmetric degree-4 reciprocal factor: ${formatPolynomial(q4, 'x')}`,
    });
  } else if (variant === 'even-minus') {
    fullCoeffs = [a, b, c, -b, a];
    working4Coeffs = [a, b, c];
    steps.push({
      title: 'Step 1 — Type II Degree-4 Reciprocal Equation',
      detail: `${formatPolynomial(fullCoeffs, 'x')}. Since a ≠ 0, x = 0 is not a root; divide both sides by x².`,
    });
  } else {
    fullCoeffs = [a, b, c, b, a];
    working4Coeffs = [a, b, c];
    steps.push({
      title: 'Step 1 — Type I Degree-4 Reciprocal Equation',
      detail: `${formatPolynomial(fullCoeffs, 'x')}. Since a ≠ 0, x = 0 is not a root; divide both sides by x².`,
    });
  }

  const [qa, qb, qc] = working4Coeffs;
  const isMinus = variant === 'even-minus';
  const subLabel = isMinus ? 't = x − 1/x' : 't = x + 1/x';
  const identityLabel = isMinus ? 'x² + 1/x² = t² + 2' : 'x² + 1/x² = t² − 2';
  const constT = isMinus ? qc + 2 * qa : qc - 2 * qa;

  steps.push({
    title: `Step ${variant === 'odd-plus' ? '3' : '2'} — Group Reciprocal Pairs & Substitute ${subLabel}`,
    detail: `${formatScalar(qa)}(x² + 1/x²) + ${formatScalar(qb)}(${isMinus ? 'x − 1/x' : 'x + 1/x'}) + ${formatScalar(qc)} = 0. Using ${identityLabel} reduces this to: ${formatPolynomial([qa, qb, constT], 't')}`,
  });

  const tValues = solveQuadraticNumeric(qa, qb, constT);
  steps.push({
    title: `Step ${variant === 'odd-plus' ? '4' : '3'} — Solve Quadratic in t`,
    detail: `Roots for t: t₁ = ${formatComplex(tValues[0]!)}, t₂ = ${formatComplex(tValues[1]!)}.`,
  });

  const roots: ComplexNumber[] = variant === 'odd-plus' ? [{ re: -1, im: 0 }] : [];
  for (const tVal of tValues) {
    const tMag = Math.max(1e-12, Math.hypot(tVal.re, tVal.im));
    if (Math.abs(tVal.im) < 1e-10 * tMag) {
      const cTerm = isMinus ? -1 : 1;
      const xPair = solveQuadraticNumeric(1, -tVal.re, cTerm);
      roots.push(...xPair);
    } else {
      const signC = isMinus ? -1 : 1;
      const discRe = tVal.re * tVal.re - tVal.im * tVal.im - 4 * signC;
      const discIm = 2 * tVal.re * tVal.im;
      const rMag = Math.hypot(discRe, discIm);
      const sqrtRe = Math.sqrt((rMag + discRe) / 2);
      const sqrtIm = (discIm >= 0 ? 1 : -1) * Math.sqrt(Math.max(0, (rMag - discRe) / 2));
      roots.push({ re: (tVal.re + sqrtRe) / 2, im: (tVal.im + sqrtIm) / 2 });
      roots.push({ re: (tVal.re - sqrtRe) / 2, im: (tVal.im - sqrtIm) / 2 });
    }
  }

  steps.push({
    title: `Step ${variant === 'odd-plus' ? '5' : '4'} — Recover x from ${subLabel}`,
    detail: `Each t gives x² − t·x ${isMinus ? '− 1' : '+ 1'} = 0, yielding reciprocal pairs (r and ${isMinus ? '−1/r' : '1/r'}).`,
  });

  return {
    variant,
    equationText: formatPolynomial(fullCoeffs, 'x'),
    isValidReciprocal: true,
    steps,
    tValues,
    roots: roots.map((r) => {
      const ev = evalComplexPoly(fullCoeffs, r);
      return { value: r, residual: Math.hypot(ev.re, ev.im) };
    }),
  };
}

/**
 * Dedicated Educational Solver for Rational Reciprocal Equations:
 * a / (x - h1) + b / (x - h2) = c
 */
export function solveRationalReciprocal(params: {
  a: string;
  h1: string;
  b: string;
  h2: string;
  c: string;
}): RationalReciprocalResult {
  const pa = parseNumberOrFraction(params.a);
  const ph1 = parseNumberOrFraction(params.h1);
  const pb = parseNumberOrFraction(params.b);
  const ph2 = parseNumberOrFraction(params.h2);
  const pc = parseNumberOrFraction(params.c);

  if (
    pa.error ||
    ph1.error ||
    pb.error ||
    ph2.error ||
    pc.error ||
    !Number.isFinite(pa.value) ||
    !Number.isFinite(ph1.value) ||
    !Number.isFinite(pb.value) ||
    !Number.isFinite(ph2.value) ||
    !Number.isFinite(pc.value)
  ) {
    return {
      equationText: '',
      excludedValues: [],
      simplifiedQuadraticText: '',
      validRoots: [],
      extraneousRoots: [],
      steps: [],
      error: 'All parameters (a, h₁, b, h₂, c) must be valid finite numbers or fractions.',
    };
  }

  const a = pa.value,
    h1 = ph1.value,
    b = pb.value,
    h2 = ph2.value,
    c = pc.value;

  const shiftScale = Math.max(1, Math.abs(h1), Math.abs(h2));
  const paramScale = Math.max(1e-12, Math.abs(a), Math.abs(b), Math.abs(c)) * shiftScale;
  const isEqualH = Math.abs(h1 - h2) <= 1e-10 * shiftScale;

  const fmtShift = (h: number) =>
    Math.abs(h) < 1e-12 ? 'x' : h > 0 ? `(x − ${formatScalar(h)})` : `(x + ${formatScalar(-h)})`;
  const equationText = `${formatScalar(a)}/${fmtShift(h1)} + ${formatScalar(b)}/${fmtShift(h2)} = ${formatScalar(c)}`;

  const excludedValues = isEqualH ? [h1] : [h1, h2];
  const steps: PolynomialStep[] = [
    {
      title: 'Step 1 — Domain Restrictions',
      detail: `Denominators cannot vanish, so x ≠ ${excludedValues.map((v) => formatScalar(v)).join(' and x ≠ ')}.`,
    },
  ];

  // Handle shared denominator h1 === h2 directly so no artificial root is introduced
  let qa = c;
  let qb = -(c * (h1 + h2) + a + b);
  let qc = c * h1 * h2 + a * h2 + b * h1;
  let simplifiedQuadraticText = formatPolynomial([qa, qb, qc], 'x');

  if (isEqualH) {
    qa = 0;
    qb = c;
    qc = -(c * h1 + a + b);
    simplifiedQuadraticText = formatPolynomial([qb, qc], 'x');
    steps.push({
      title: 'Step 2 — Combine Over Common Denominator',
      detail: `Both fractions share ${fmtShift(h1)}: ${formatScalar(a + b)}/${fmtShift(h1)} = ${formatScalar(c)}, yielding ${simplifiedQuadraticText}`,
    });
  } else {
    steps.push({
      title: 'Step 2 — Multiply by Least Common Denominator',
      detail: `Multiply by ${fmtShift(h1)}·${fmtShift(h2)}: ${formatScalar(a)}${fmtShift(h2)} + ${formatScalar(b)}${fmtShift(h1)} = ${formatScalar(c)}${fmtShift(h1)}${fmtShift(h2)}. Expanding gives: ${simplifiedQuadraticText}`,
    });
  }

  let candidates: ComplexNumber[] = [];
  if (Math.abs(qa) <= paramScale * 1e-12) {
    if (Math.abs(qb) <= paramScale * 1e-12) {
      return {
        equationText,
        excludedValues,
        simplifiedQuadraticText,
        validRoots: [],
        extraneousRoots: [],
        steps,
        error:
          Math.abs(qc) <= paramScale * shiftScale * 1e-12
            ? 'Identity over the entire permitted domain (every x not in the excluded set satisfies the equation).'
            : 'Equation reduces to a contradiction (no solution exists).',
      };
    }
    candidates = [{ re: -qc / qb, im: 0 }];
  } else {
    candidates = solveQuadraticNumeric(qa, qb, qc);
  }

  const validRoots: ComplexNumber[] = [];
  const extraneousRoots: number[] = [];

  for (const r of candidates) {
    const rScale = Math.max(1, Math.hypot(r.re, r.im));
    if (
      Math.abs(r.im) < 1e-9 * rScale &&
      excludedValues.some((ex) => Math.abs(r.re - ex) < 1e-8 * Math.max(1, Math.abs(ex)))
    ) {
      extraneousRoots.push(r.re);
    } else {
      validRoots.push(r);
    }
  }

  steps.push({
    title: 'Step 3 — Solve & Filter Extraneous Roots',
    detail:
      extraneousRoots.length > 0
        ? `Candidate(s) ${extraneousRoots.map((v) => formatScalar(v)).join(', ')} violate the domain restrictions and are discarded. Valid solutions: ${validRoots.length > 0 ? validRoots.map((v) => formatComplex(v)).join(', ') : 'None'}.`
        : `All ${validRoots.length} root(s) satisfy the domain restrictions: ${validRoots.map((v) => formatComplex(v)).join(', ')}.`,
  });

  return {
    equationText,
    excludedValues,
    simplifiedQuadraticText,
    validRoots,
    extraneousRoots,
    steps,
  };
}
