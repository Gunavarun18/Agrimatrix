import {
  MATRIX_EPS,
  addMatrices,
  cloneMatrix,
  computeDeterminant,
  computeInverse,
  getDimensions,
  identityMatrix,
  l2Norm,
  matrixMaxAbs,
  matrixVectorMultiply,
  multiplyMatrices,
  scaleMatrix,
  traceMatrix,
  validateMatrixShapeAndFinite,
} from './matrix';
import { formatScalar } from './rational';
import { computeSVD } from './svd';

export interface ComplexNumber {
  re: number;
  im: number;
}

export interface EigenPairInfo {
  eigenvalue: ComplexNumber;
  isReal: boolean;
  algebraicMultiplicity: number;
  geometricMultiplicity: number;
  eigenvectors: number[][]; // Real basis vectors when real
  complexEigenvector?: ComplexNumber[]; // Normalized complex eigenvector when non-real
  residualNorm: number | null;
}

export interface EigenAnalysisResult {
  n: number;
  trace: number;
  determinant: number;
  characteristicCoeffs: number[]; // Highest degree first: [1, c_{n-1}, ..., c_0] for det(λI - A)
  characteristicPolyText: string;
  discriminant2x2: number | null;
  eigenPairs: EigenPairInfo[];
  isDiagonalizable: boolean;
  diagonalizationNote: string;
  P: number[][] | null;
  D: number[][] | null;
  PInv: number[][] | null;
  reconstructionError: number | null;
  error?: string;
}

function cleanZero(val: number, scale: number): number {
  const tol = scale === 0 ? 1e-13 : 1e-12 * scale;
  return Math.abs(val) <= tol ? 0 : val;
}

export function formatComplex(c: ComplexNumber, decimals = 4): string {
  const mag = Math.hypot(c.re, c.im);
  const reClean = Math.abs(c.re) < 1e-12 * Math.max(1e-12, mag) || Math.abs(c.re) < 1e-15 ? 0 : c.re;
  const imClean = Math.abs(c.im) < 1e-12 * Math.max(1e-12, mag) || Math.abs(c.im) < 1e-15 ? 0 : c.im;
  if (imClean === 0) return formatScalar(reClean, { decimals });
  const sign = imClean >= 0 ? '+' : '−';
  const absIm = formatScalar(Math.abs(imClean), { decimals });
  if (reClean === 0) return `${imClean < 0 ? '−' : ''}${absIm === '1' ? '' : absIm}i`;
  return `${formatScalar(reClean, { decimals })} ${sign} ${absIm === '1' ? '' : absIm}i`;
}

/**
 * Compute characteristic polynomial det(λI - A) via Faddeev-LeVerrier algorithm.
 */
export function characteristicPolynomialCoeffs(A: number[][]): number[] {
  const n = A.length;
  if (n === 0) return [1];
  const scale = matrixMaxAbs(A);
  const coeffs = new Array<number>(n + 1).fill(0);
  coeffs[0] = 1;

  if (scale === 0) {
    return coeffs;
  }

  let M = identityMatrix(n);
  const firstTrace = traceMatrix(A).numeric;
  coeffs[1] = -firstTrace;

  for (let k = 2; k <= n; k++) {
    const AM = multiplyMatrices(A, M).numeric;
    const cPrevI = scaleMatrix(identityMatrix(n), coeffs[k - 1]!).numeric;
    M = addMatrices(AM, cPrevI).numeric;
    const AMNext = multiplyMatrices(A, M).numeric;
    coeffs[k] = -traceMatrix(AMNext).numeric / k;
  }

  // Scale-consistent cleaning: coefficient c_k carries units scale^k
  let scalePow = 1;
  return coeffs.map((c, k) => {
    if (k === 0) return 1;
    scalePow *= scale;
    return Math.abs(c) <= 1e-11 * scalePow ? 0 : c;
  });
}

export function formatCharacteristicPolynomial(coeffs: number[]): string {
  const deg = coeffs.length - 1;
  const maxCoeff = Math.max(1e-300, ...coeffs.map((c) => Math.abs(c)));
  const terms: string[] = [];
  coeffs.forEach((c, idx) => {
    const power = deg - idx;
    if (Math.abs(c) < maxCoeff * 1e-13 && c === 0) return;
    if (c === 0) return;
    const isFirst = terms.length === 0;
    const sign = c < 0 ? (isFirst ? '−' : ' − ') : isFirst ? '' : ' + ';
    const absC = Math.abs(c);
    const numStr =
      power > 0 && Math.abs(absC - 1) < 1e-9 ? '' : formatScalar(absC, { decimals: 4 });
    const varStr = power === 0 ? '' : power === 1 ? 'λ' : `λ^${power}`;
    terms.push(`${sign}${numStr}${varStr}`);
  });
  return terms.length > 0 ? `${terms.join('')} = 0` : '0 = 0';
}

function solve2x2Eigenvalues(a: number, b: number, c: number, d: number): ComplexNumber[] {
  const tr = a + d;
  const det = a * d - b * c;
  // Form (a - d)^2 + 4bc to avoid catastrophic cancellation in tr^2 - 4*det
  const diff = a - d;
  const disc = diff * diff + 4 * b * c;
  const discScale = Math.max(diff * diff + Math.abs(4 * b * c), tr * tr + Math.abs(4 * det));
  const tol = discScale * 1e-12;

  if (disc > tol) {
    const s = Math.sqrt(disc);
    const lam1 = tr >= 0 ? (tr + s) / 2 : (tr - s) / 2;
    const lam2 = Math.abs(lam1) > 0 ? det / lam1 : (tr - s) / 2;
    return [
      { re: lam1, im: 0 },
      { re: lam2, im: 0 },
    ];
  }
  if (Math.abs(disc) <= tol) {
    return [
      { re: tr / 2, im: 0 },
      { re: tr / 2, im: 0 },
    ];
  }
  const s = Math.sqrt(-disc) / 2;
  return [
    { re: tr / 2, im: s },
    { re: tr / 2, im: -s },
  ];
}

function isUpperTriangular(A: number[][], scale: number): boolean {
  const tol = scale * 1e-13;
  for (let i = 1; i < A.length; i++) {
    for (let j = 0; j < i; j++) {
      if (Math.abs(A[i]![j]!) > tol) return false;
    }
  }
  return true;
}

function isLowerTriangular(A: number[][], scale: number): boolean {
  const tol = scale * 1e-13;
  for (let i = 0; i < A.length; i++) {
    for (let j = i + 1; j < A.length; j++) {
      if (Math.abs(A[i]![j]!) > tol) return false;
    }
  }
  return true;
}

function isSymmetricMatrix(A: number[][], scale: number): boolean {
  const tol = scale * 1e-12;
  for (let i = 0; i < A.length; i++) {
    for (let j = i + 1; j < A.length; j++) {
      if (Math.abs(A[i]![j]! - A[j]![i]!) > tol) return false;
    }
  }
  return true;
}

/**
 * Classic Jacobi Eigenvalue solver for real symmetric matrices (converges to O(eps * scale) even on repeated eigenvalues).
 */
function symmetricJacobiEigenvalues(A: number[][], scale: number): ComplexNumber[] {
  const n = A.length;
  const S: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (__, j) => 0.5 * (A[i]![j]! + A[j]![i]!))
  );
  const stopTol = scale * 1e-14;
  const maxIter = Math.max(80, 50 * n * n);

  for (let iter = 0; iter < maxIter; iter++) {
    let p = 0;
    let q = 1;
    let maxOff = 0;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const val = Math.abs(S[i]![j]!);
        if (val > maxOff) {
          maxOff = val;
          p = i;
          q = j;
        }
      }
    }
    if (maxOff <= stopTol) break;

    const app = S[p]![p]!;
    const aqq = S[q]![q]!;
    const apq = S[p]![q]!;
    const tau = (aqq - app) / (2 * apq);
    const t =
      tau >= 0
        ? 1 / (tau + Math.sqrt(1 + tau * tau))
        : -1 / (-tau + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;

    S[p]![p] = app - t * apq;
    S[q]![q] = aqq + t * apq;
    S[p]![q] = 0;
    S[q]![p] = 0;

    for (let k = 0; k < n; k++) {
      if (k === p || k === q) continue;
      const skp = S[k]![p]!;
      const skq = S[k]![q]!;
      const newP = c * skp - s * skq;
      const newQ = s * skp + c * skq;
      S[k]![p] = newP;
      S[p]![k] = newP;
      S[k]![q] = newQ;
      S[q]![k] = newQ;
    }
  }

  return Array.from({ length: n }, (_, i) => ({ re: S[i]![i]!, im: 0 }));
}

function evalPolyComplex(coeffs: number[], z: ComplexNumber): ComplexNumber {
  let re = coeffs[0]!;
  let im = 0;
  for (let i = 1; i < coeffs.length; i++) {
    const nextRe = re * z.re - im * z.im + coeffs[i]!;
    const nextIm = re * z.im + im * z.re;
    re = nextRe;
    im = nextIm;
  }
  return { re, im };
}

/**
 * Fallback root finder via Durand-Kerner on scaled monic polynomial.
 */
function findPolyRootsDurandKerner(coeffs: number[]): ComplexNumber[] {
  const deg = coeffs.length - 1;
  if (deg <= 0) return [];
  const lead = coeffs[0]!;
  const monic = coeffs.map((c) => c / lead);

  if (deg === 1) return [{ re: -monic[1]!, im: 0 }];
  if (deg === 2) {
    return solve2x2Eigenvalues(0, 1, -monic[2]!, -monic[1]!);
  }

  // Scale-normalize variable z = r * w to prevent overflow/underflow
  let polyScale = 1;
  for (let k = 1; k <= deg; k++) {
    const ck = Math.abs(monic[k]!);
    if (ck > 0) polyScale = Math.max(polyScale, Math.pow(ck, 1 / k));
  }
  const scaledMonic = monic.map((c, k) => c / Math.pow(polyScale, k));
  const radius = 1 + Math.max(...scaledMonic.slice(1).map((c) => Math.abs(c)));
  const roots: ComplexNumber[] = Array.from({ length: deg }, (_, k) => {
    const angle = (2 * Math.PI * k) / deg + 0.137;
    return { re: radius * Math.cos(angle), im: radius * Math.sin(angle) };
  });

  for (let iter = 0; iter < 400; iter++) {
    let maxStep = 0;
    for (let i = 0; i < deg; i++) {
      const zi = roots[i]!;
      const pVal = evalPolyComplex(scaledMonic, zi);
      let denomRe = 1;
      let denomIm = 0;
      for (let j = 0; j < deg; j++) {
        if (i === j) continue;
        const dr = zi.re - roots[j]!.re;
        const di = zi.im - roots[j]!.im;
        const nextRe = denomRe * dr - denomIm * di;
        const nextIm = denomRe * di + denomIm * dr;
        denomRe = nextRe;
        denomIm = nextIm;
      }
      const denomMag = denomRe * denomRe + denomIm * denomIm;
      if (denomMag < 1e-30) continue;
      const stepRe = (pVal.re * denomRe + pVal.im * denomIm) / denomMag;
      const stepIm = (pVal.im * denomRe - pVal.re * denomIm) / denomMag;
      roots[i] = { re: zi.re - stepRe, im: zi.im - stepIm };
      maxStep = Math.max(maxStep, Math.hypot(stepRe, stepIm));
    }
    if (maxStep < 1e-13) break;
  }

  return roots.map((r) => ({ re: r.re * polyScale, im: r.im * polyScale }));
}

/**
 * Householder Hessenberg reduction + Francis Double-Shift QR iteration (Golub & Van Loan 7.5.1)
 * for small dense general real matrices (3 <= n <= 5).
 */
function hessenbergFrancisQREigenvalues(A: number[][], scale: number): ComplexNumber[] | null {
  const n = A.length;
  // Normalize by matrix scale to avoid overflow/underflow
  const H: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (__, j) => A[i]![j]! / scale)
  );

  // 1. Reduce to Upper Hessenberg via Householder reflections
  for (let k = 0; k <= n - 3; k++) {
    const colVec: number[] = [];
    for (let i = k + 1; i < n; i++) colVec.push(H[i]![k]!);
    const normX = Math.hypot(...colVec);
    if (normX <= 1e-15) continue;

    const u = [...colVec];
    u[0] = u[0]! + (u[0]! >= 0 ? normX : -normX);
    const uNorm = Math.hypot(...u);
    if (uNorm <= 1e-30) continue;
    for (let i = 0; i < u.length; i++) u[i] = u[i]! / uNorm;

    // Left multiply: H[k+1..n-1, k..n-1] -= 2 u (u^T H[k+1..n-1, k..n-1])
    for (let col = k; col < n; col++) {
      let dot = 0;
      for (let i = 0; i < u.length; i++) dot += u[i]! * H[k + 1 + i]![col]!;
      for (let i = 0; i < u.length; i++) {
        H[k + 1 + i]![col] = H[k + 1 + i]![col]! - 2 * u[i]! * dot;
      }
    }

    // Right multiply: H[0..n-1, k+1..n-1] -= 2 (H[0..n-1, k+1..n-1] u) u^T
    for (let row = 0; row < n; row++) {
      let dot = 0;
      for (let j = 0; j < u.length; j++) dot += H[row]![k + 1 + j]! * u[j]!;
      for (let j = 0; j < u.length; j++) {
        H[row]![k + 1 + j] = H[row]![k + 1 + j]! - 2 * dot * u[j]!;
      }
    }

    // Enforce exact zeros below subdiagonal in column k
    for (let i = k + 2; i < n; i++) H[i]![k] = 0;
  }

  // 2. Francis Double-Shift QR iteration
  const roots: ComplexNumber[] = [];
  let qIdx = n - 1;
  let totalIters = 0;
  let blockIters = 0;
  const maxIters = 240;

  while (qIdx >= 0) {
    if (totalIters++ > maxIters) {
      return null; // Signal fallback if pathological
    }

    // Find lowest unreduced index l <= qIdx
    let l = qIdx;
    while (l > 0) {
      const sDiag = Math.abs(H[l - 1]![l - 1]!) + Math.abs(H[l]![l]!);
      const thresh = 1e-13 * (sDiag > 1e-12 ? sDiag : 1);
      if (Math.abs(H[l]![l - 1]!) <= thresh) {
        H[l]![l - 1] = 0;
        break;
      }
      l--;
    }

    if (l === qIdx) {
      // 1x1 block deflated
      roots.push({ re: H[qIdx]![qIdx]! * scale, im: 0 });
      qIdx -= 1;
      blockIters = 0;
      continue;
    }

    if (l === qIdx - 1) {
      // 2x2 block deflated
      const eig2 = solve2x2Eigenvalues(
        H[qIdx - 1]![qIdx - 1]!,
        H[qIdx - 1]![qIdx]!,
        H[qIdx]![qIdx - 1]!,
        H[qIdx]![qIdx]!
      );
      roots.push(
        { re: eig2[0]!.re * scale, im: eig2[0]!.im * scale },
        { re: eig2[1]!.re * scale, im: eig2[1]!.im * scale }
      );
      qIdx -= 2;
      blockIters = 0;
      continue;
    }

    // Active block is H[l..qIdx, l..qIdx] with size >= 3
    blockIters++;
    let s: number;
    let t: number;
    if (blockIters % 15 === 0) {
      // Exceptional Wilkinson/EISPACK shift to break cyclic/permutation symmetry
      const t1 = Math.abs(H[qIdx]![qIdx - 1]!) + Math.abs(H[qIdx - 1]![qIdx - 2]!);
      const shiftBase = t1 > 1e-12 ? t1 : 1;
      const aSh = 0.75 * shiftBase + Math.abs(H[qIdx]![qIdx]!);
      const dSh = aSh;
      const bSh = -0.4375 * shiftBase;
      const cSh = shiftBase;
      s = aSh + dSh;
      t = aSh * dSh - bSh * cSh;
    } else {
      const a = H[qIdx - 1]![qIdx - 1]!;
      const b = H[qIdx - 1]![qIdx]!;
      const c = H[qIdx]![qIdx - 1]!;
      const d = H[qIdx]![qIdx]!;
      s = a + d;
      t = a * d - b * c;
    }

    let x = H[l]![l]! * H[l]![l]! + H[l]![l + 1]! * H[l + 1]![l]! - s * H[l]![l]! + t;
    let y = H[l + 1]![l]! * (H[l]![l]! + H[l + 1]![l + 1]! - s);
    let z = l + 2 <= qIdx ? H[l + 1]![l]! * H[l + 2]![l + 1]! : 0;

    for (let k = l; k <= qIdx - 1; k++) {
      const len = Math.min(3, qIdx - k + 1);
      const vec = len === 3 ? [x, y, z] : [x, y];
      const vNorm = Math.hypot(...vec);
      if (vNorm > 1e-30) {
        const w = [...vec];
        w[0] = w[0]! + (w[0]! >= 0 ? vNorm : -vNorm);
        const wNorm = Math.hypot(...w);
        if (wNorm > 1e-30) {
          for (let i = 0; i < len; i++) w[i] = w[i]! / wNorm;

          const colStart = k > l ? k - 1 : l;
          for (let col = colStart; col < n; col++) {
            let dot = 0;
            for (let i = 0; i < len; i++) dot += w[i]! * H[k + i]![col]!;
            for (let i = 0; i < len; i++) {
              H[k + i]![col] = H[k + i]![col]! - 2 * w[i]! * dot;
            }
          }

          const rowEnd = Math.min(qIdx, k + 3);
          for (let row = 0; row <= rowEnd; row++) {
            let dot = 0;
            for (let j = 0; j < len; j++) dot += H[row]![k + j]! * w[j]!;
            for (let j = 0; j < len; j++) {
              H[row]![k + j] = H[row]![k + j]! - 2 * dot * w[j]!;
            }
          }
        }
      }

      if (k + 1 <= qIdx - 1) {
        x = H[k + 1]![k]!;
        y = H[k + 2]![k]!;
        z = k + 3 <= qIdx ? H[k + 3]![k]! : 0;
      }
    }
  }

  return roots;
}

/**
 * Orthonormal null-space basis via SVD using matrix-scale relative tolerance.
 */
function realNullSpaceSVD(M: number[][], matrixScale: number): number[][] {
  const n = M.length;
  const svd = computeSVD(M);
  const scaleRef = Math.max(matrixScale, svd.singularValues[0] ?? 0);
  if (scaleRef === 0) {
    return identityMatrix(n);
  }

  const basis: number[][] = [];
  const collectIndices: number[] = [];
  const strictTol = 1e-7 * scaleRef;

  for (let j = 0; j < svd.n; j++) {
    if ((svd.singularValues[j] ?? 0) <= strictTol) {
      collectIndices.push(j);
    }
  }

  // Fallback for slightly perturbed defective/ill-conditioned root: include best candidate if reasonably close
  if (collectIndices.length === 0 && (svd.singularValues[svd.n - 1] ?? Infinity) <= 1e-4 * scaleRef) {
    collectIndices.push(svd.n - 1);
  }

  for (const j of collectIndices) {
    const vec = svd.V.map((row) => {
      const val = row[j]!;
      return Math.abs(val) < 1e-12 ? 0 : val;
    });
    // Canonical sign: largest magnitude entry positive
    let maxIdx = 0;
    for (let i = 1; i < vec.length; i++) {
      if (Math.abs(vec[i]!) > Math.abs(vec[maxIdx]!)) maxIdx = i;
    }
    if (vec[maxIdx]! < 0) {
      for (let i = 0; i < vec.length; i++) vec[i] = vec[i]! === 0 ? 0 : -vec[i]!;
    }
    basis.push(vec);
  }
  return basis;
}

function cSub(a: ComplexNumber, b: ComplexNumber): ComplexNumber {
  return { re: a.re - b.re, im: a.im - b.im };
}
function cMul(a: ComplexNumber, b: ComplexNumber): ComplexNumber {
  return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re };
}
function cDiv(a: ComplexNumber, b: ComplexNumber): ComplexNumber {
  const denom = b.re * b.re + b.im * b.im;
  if (denom === 0) return { re: 0, im: 0 };
  return { re: (a.re * b.re + a.im * b.im) / denom, im: (a.im * b.re - a.re * b.im) / denom };
}
function cAbs(a: ComplexNumber): number {
  return Math.hypot(a.re, a.im);
}

/**
 * Solve (A - λI) v = 0 in C^n via complex partial-pivoted RREF.
 */
function complexNullSpaceBasis(
  A: number[][],
  lambda: ComplexNumber,
  matrixScale: number
): ComplexNumber[][] {
  const n = A.length;
  const scaleRef = Math.max(matrixScale, cAbs(lambda));
  const pivotTol = 1e-7 * scaleRef;

  const M: ComplexNumber[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (__, j) => ({
      re: A[i]![j]! - (i === j ? lambda.re : 0),
      im: i === j ? -lambda.im : 0,
    }))
  );

  const pivotCols: number[] = [];
  const freeCols: number[] = [];
  let row = 0;

  for (let col = 0; col < n; col++) {
    let bestRow = row;
    let bestMag = row < n ? cAbs(M[row]![col]!) : -1;
    for (let r = row + 1; r < n; r++) {
      const m = cAbs(M[r]![col]!);
      if (m > bestMag) {
        bestMag = m;
        bestRow = r;
      }
    }

    if (row >= n || bestMag <= pivotTol) {
      freeCols.push(col);
      continue;
    }

    if (bestRow !== row) {
      const tmp = M[row]!;
      M[row] = M[bestRow]!;
      M[bestRow] = tmp;
    }

    const piv = M[row]![col]!;
    for (let c = col; c < n; c++) {
      M[row]![c] = cDiv(M[row]![c]!, piv);
    }

    for (let r = 0; r < n; r++) {
      if (r === row) continue;
      const factor = M[r]![col]!;
      if (cAbs(factor) <= 1e-15 * scaleRef) continue;
      for (let c = col; c < n; c++) {
        M[r]![c] = cSub(M[r]![c]!, cMul(factor, M[row]![c]!));
      }
      M[r]![col] = { re: 0, im: 0 };
    }

    pivotCols.push(col);
    row++;
  }

  // Fallback if slight numeric perturbation kept rank at n
  if (freeCols.length === 0 && pivotCols.length === n) {
    freeCols.push(n - 1);
    pivotCols.pop();
  }

  const basis: ComplexNumber[][] = [];
  for (const fc of freeCols) {
    const v: ComplexNumber[] = Array.from({ length: n }, () => ({ re: 0, im: 0 }));
    v[fc] = { re: 1, im: 0 };
    for (let idx = 0; idx < pivotCols.length; idx++) {
      const pc = pivotCols[idx]!;
      const entry = M[idx]![fc]!;
      v[pc] = { re: -entry.re, im: -entry.im };
    }

    // Normalize to unit Euclidean norm & align phase of dominant component to real >= 0
    let normSq = 0;
    let maxIdx = 0;
    let maxComp = -1;
    for (let i = 0; i < n; i++) {
      const mag = cAbs(v[i]!);
      normSq += mag * mag;
      if (mag > maxComp) {
        maxComp = mag;
        maxIdx = i;
      }
    }
    const norm = Math.sqrt(normSq);
    if (norm > 0) {
      const dom = v[maxIdx]!;
      const domMag = cAbs(dom);
      const unitPhase = domMag > 0 ? { re: dom.re / domMag, im: -dom.im / domMag } : { re: 1, im: 0 };
      for (let i = 0; i < n; i++) {
        const rotated = cMul(v[i]!, unitPhase);
        v[i] = {
          re: Math.abs(rotated.re / norm) < 1e-12 ? 0 : rotated.re / norm,
          im: Math.abs(rotated.im / norm) < 1e-12 ? 0 : rotated.im / norm,
        };
      }
    }
    basis.push(v);
  }

  return basis;
}

function complexResidualNorm(A: number[][], v: ComplexNumber[], lambda: ComplexNumber): number {
  const n = A.length;
  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    let avRe = 0;
    let avIm = 0;
    for (let j = 0; j < n; j++) {
      const aij = A[i]![j]!;
      avRe += aij * v[j]!.re;
      avIm += aij * v[j]!.im;
    }
    const lv = cMul(lambda, v[i]!);
    const diffRe = avRe - lv.re;
    const diffIm = avIm - lv.im;
    sumSq += diffRe * diffRe + diffIm * diffIm;
  }
  return Math.sqrt(sumSq);
}

export function analyzeEigen(A: number[][]): EigenAnalysisResult {
  const shapeErr = validateMatrixShapeAndFinite(A);
  const { rows, cols } = getDimensions(A);
  if (shapeErr || rows !== cols || rows === 0) {
    return {
      n: rows,
      trace: NaN,
      determinant: NaN,
      characteristicCoeffs: [],
      characteristicPolyText: '',
      discriminant2x2: null,
      eigenPairs: [],
      isDiagonalizable: false,
      diagonalizationNote: '',
      P: null,
      D: null,
      PInv: null,
      reconstructionError: null,
      error: shapeErr ?? `Eigenvalues require a non-empty square matrix (got ${rows}×${cols}).`,
    };
  }

  if (rows > 5) {
    return {
      n: rows,
      trace: NaN,
      determinant: NaN,
      characteristicCoeffs: [],
      characteristicPolyText: '',
      discriminant2x2: null,
      eigenPairs: [],
      isDiagonalizable: false,
      diagonalizationNote: '',
      P: null,
      D: null,
      PInv: null,
      reconstructionError: null,
      error: 'Eigenvalue Explorer supports square matrices up to 5×5 for exact polynomial and eigenspace inspection.',
    };
  }

  const scale = matrixMaxAbs(A);
  const tr = traceMatrix(A).numeric;
  const det = computeDeterminant(A).value;
  const characteristicCoeffs = characteristicPolynomialCoeffs(A);
  const characteristicPolyText = formatCharacteristicPolynomial(characteristicCoeffs);

  if (scale === 0) {
    const stdBasis = identityMatrix(rows);
    return {
      n: rows,
      trace: 0,
      determinant: 0,
      characteristicCoeffs,
      characteristicPolyText,
      discriminant2x2: rows === 2 ? 0 : null,
      eigenPairs: [
        {
          eigenvalue: { re: 0, im: 0 },
          isReal: true,
          algebraicMultiplicity: rows,
          geometricMultiplicity: rows,
          eigenvectors: stdBasis,
          residualNorm: 0,
        },
      ],
      isDiagonalizable: true,
      diagonalizationNote: `Zero matrix is trivially diagonal: all ${rows} eigenvalues equal 0 with full standard basis.`,
      P: stdBasis,
      D: cloneMatrix(A),
      PInv: stdBasis,
      reconstructionError: 0,
    };
  }

  if (rows === 1) {
    const lam = A[0]![0]!;
    return {
      n: 1,
      trace: tr,
      determinant: det,
      characteristicCoeffs,
      characteristicPolyText,
      discriminant2x2: null,
      eigenPairs: [
        {
          eigenvalue: { re: lam, im: 0 },
          isReal: true,
          algebraicMultiplicity: 1,
          geometricMultiplicity: 1,
          eigenvectors: [[1]],
          residualNorm: 0,
        },
      ],
      isDiagonalizable: true,
      diagonalizationNote: '1×1 scalar matrix is trivially diagonal.',
      P: [[1]],
      D: [[lam]],
      PInv: [[1]],
      reconstructionError: 0,
    };
  }

  let discriminant2x2: number | null = null;
  let rawRoots: ComplexNumber[];

  if (rows === 2) {
    discriminant2x2 = tr * tr - 4 * det;
    const discTol = Math.max(scale * scale, tr * tr + Math.abs(4 * det)) * 1e-12;
    if (Math.abs(discriminant2x2) <= discTol) discriminant2x2 = 0;
    rawRoots = solve2x2Eigenvalues(A[0]![0]!, A[0]![1]!, A[1]![0]!, A[1]![1]!);
  } else if (isUpperTriangular(A, scale) || isLowerTriangular(A, scale)) {
    rawRoots = Array.from({ length: rows }, (_, i) => ({ re: A[i]![i]!, im: 0 }));
  } else if (isSymmetricMatrix(A, scale)) {
    rawRoots = symmetricJacobiEigenvalues(A, scale);
  } else {
    const qrRoots = hessenbergFrancisQREigenvalues(A, scale);
    rawRoots = qrRoots ?? findPolyRootsDurandKerner(characteristicCoeffs);
  }

  // Group identical eigenvalues using scale-relative proximity tolerance
  const imRealTol = 1e-7 * scale;
  const groupTol = 1e-5 * scale;
  const grouped: { root: ComplexNumber; mult: number }[] = [];

  for (const raw of rawRoots) {
    const r: ComplexNumber = Math.abs(raw.im) <= imRealTol ? { re: raw.re, im: 0 } : raw;
    const found = grouped.find((g) => Math.hypot(g.root.re - r.re, g.root.im - r.im) <= groupTol);
    if (found) {
      found.mult++;
    } else {
      grouped.push({ root: r, mult: 1 });
    }
  }

  // Sort real eigenvalues descending first, then complex conjugates descending by real then imaginary part
  grouped.sort((a, b) => {
    const aReal = a.root.im === 0 ? 0 : 1;
    const bReal = b.root.im === 0 ? 0 : 1;
    if (aReal !== bReal) return aReal - bReal;
    if (Math.abs(b.root.re - a.root.re) > groupTol) return b.root.re - a.root.re;
    return b.root.im - a.root.im;
  });

  const eigenPairs: EigenPairInfo[] = grouped.map(({ root, mult }) => {
    const isReal = root.im === 0;
    if (isReal) {
      const lam = cleanZero(root.re, scale);
      const shifted = cloneMatrix(A);
      for (let i = 0; i < rows; i++) shifted[i]![i] = shifted[i]![i]! - lam;
      const basis = realNullSpaceSVD(shifted, scale);
      let maxRes: number | null = null;
      for (const v of basis) {
        const av = matrixVectorMultiply(A, v);
        const diff = av.map((val, idx) => val - lam * v[idx]!);
        const res = l2Norm(diff);
        maxRes = maxRes === null ? res : Math.max(maxRes, res);
      }
      return {
        eigenvalue: { re: lam, im: 0 },
        isReal: true,
        algebraicMultiplicity: mult,
        geometricMultiplicity: basis.length,
        eigenvectors: basis,
        residualNorm: maxRes,
      };
    }

    const cBasis = complexNullSpaceBasis(A, root, scale);
    const complexEigenvector = cBasis[0];
    let maxRes: number | null = null;
    for (const cv of cBasis) {
      const res = complexResidualNorm(A, cv, root);
      maxRes = maxRes === null ? res : Math.max(maxRes, res);
    }

    return {
      eigenvalue: root,
      isReal: false,
      algebraicMultiplicity: mult,
      geometricMultiplicity: Math.max(1, cBasis.length),
      eigenvectors: [],
      complexEigenvector,
      residualNorm: maxRes,
    };
  });

  const allReal = eigenPairs.every((p) => p.isReal);
  const totalGeo = eigenPairs.reduce((acc, p) => acc + (p.isReal ? p.eigenvectors.length : 0), 0);
  const isDiagonalizableOverR = allReal && totalGeo === rows;

  let P: number[][] | null = null;
  let D: number[][] | null = null;
  let PInv: number[][] | null = null;
  let reconstructionError: number | null = null;
  let diagonalizationNote = '';

  if (!allReal) {
    diagonalizationNote =
      'Matrix has complex conjugate eigenvalues (rotation/spiral action); it is not diagonalizable over real numbers ℝ.';
  } else if (!isDiagonalizableOverR) {
    diagonalizationNote = `Defective matrix: total geometric multiplicity (${totalGeo}) is strictly less than dimension n = ${rows}. Cannot form an eigenbasis P over ℝ.`;
  } else {
    const colsP: number[][] = [];
    const diagVals: number[] = [];
    for (const pair of eigenPairs) {
      for (const vec of pair.eigenvectors) {
        colsP.push(vec);
        diagVals.push(pair.eigenvalue.re);
      }
    }
    P = Array.from({ length: rows }, (_, r) =>
      Array.from({ length: rows }, (__, c) => colsP[c]![r]!)
    );
    D = Array.from({ length: rows }, (_, r) =>
      Array.from({ length: rows }, (__, c) => (r === c ? diagVals[r]! : 0))
    );
    const invPRes = computeInverse(P);
    if (invPRes.inverse) {
      PInv = invPRes.inverse;
      const recon = multiplyMatrices(multiplyMatrices(P, D).numeric, PInv).numeric;
      let err = 0;
      for (let i = 0; i < rows; i++) {
        for (let j = 0; j < rows; j++) {
          err = Math.max(err, Math.abs(recon[i]![j]! - A[i]![j]!));
        }
      }
      reconstructionError = err;
      diagonalizationNote = invPRes.isIllConditioned
        ? `Diagonalizable over ℝ, though eigenbasis P is ill-conditioned (max reconstruction diff ${formatScalar(err)}).`
        : `Diagonalizable over ℝ: A = P D P⁻¹ with n = ${rows} linearly independent eigenvectors.`;
    } else {
      diagonalizationNote =
        'Eigenvectors are nearly collinear (ill-conditioned eigenbasis); P is numerically singular.';
    }
  }

  return {
    n: rows,
    trace: tr,
    determinant: det,
    characteristicCoeffs,
    characteristicPolyText,
    discriminant2x2,
    eigenPairs,
    isDiagonalizable: PInv !== null,
    diagonalizationNote,
    P,
    D,
    PInv,
    reconstructionError,
  };
}

export { MATRIX_EPS };
