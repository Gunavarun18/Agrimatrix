import {
  cloneMatrix,
  getDimensions,
  multiplyMatrices,
  transposeMatrix,
  validateMatrixShapeAndFinite,
} from './matrix';

export interface SVDResult {
  m: number;
  n: number;
  U: number[][];
  singularValues: number[];
  Sigma: number[][];
  V: number[][];
  Vt: number[][];
  rank: number;
  conditionNumber: number;
  frobeniusNorm: number;
  spectralNorm: number;
  totalEnergy: number;
  reconstructionError: number;
  converged: boolean;
  error?: string;
}

export interface RankKResult {
  k: number;
  approxMatrix: number[][];
  residualMatrix: number[][];
  frobeniusError: number;
  relativeError: number;
  energyRetainedRatio: number;
  compressedParams: number;
  originalParams: number;
  compressionRatio: number;
}

function dotCols(M: number[][], c1: number, c2: number): number {
  let sum = 0;
  for (let i = 0; i < M.length; i++) {
    sum += M[i]![c1]! * M[i]![c2]!;
  }
  return sum;
}

/**
 * Complete an orthonormal basis of R^targetDim using two-pass Modified Gram-Schmidt (MGS2)
 * for tight orthogonality ||U^T U - I|| ~ 1e-15.
 */
function completeOrthonormalBasis(partialCols: number[][], targetDim: number): number[][] {
  const basis: number[][] = [];

  const projectAndAdd = (raw: number[]) => {
    const v = [...raw];
    // Twice is enough (MGS2)
    for (let pass = 0; pass < 2; pass++) {
      for (const q of basis) {
        const d = v.reduce((s, val, i) => s + val * q[i]!, 0);
        for (let i = 0; i < targetDim; i++) v[i] = v[i]! - d * q[i]!;
      }
    }
    const norm = Math.hypot(...v);
    if (norm > 1e-11) {
      basis.push(v.map((x) => x / norm));
      return true;
    }
    return false;
  };

  for (const col of partialCols) {
    projectAndAdd(col);
  }

  for (let eIdx = 0; eIdx < targetDim && basis.length < targetDim; eIdx++) {
    const cand = new Array<number>(targetDim).fill(0);
    cand[eIdx] = 1;
    projectAndAdd(cand);
  }

  return Array.from({ length: targetDim }, (_, r) =>
    Array.from({ length: targetDim }, (__, c) => basis[c]?.[r] ?? (r === c ? 1 : 0))
  );
}

/**
 * Compute full Singular Value Decomposition A = U · Σ · V^T using One-Sided Jacobi rotations
 * on the taller orientation (m >= n), with LAPACK-style scale-relative rank tolerances.
 */
export function computeSVD(A: number[][]): SVDResult {
  const shapeErr = validateMatrixShapeAndFinite(A);
  if (shapeErr) {
    return {
      m: 0,
      n: 0,
      U: [],
      singularValues: [],
      Sigma: [],
      V: [],
      Vt: [],
      rank: 0,
      conditionNumber: Infinity,
      frobeniusNorm: 0,
      spectralNorm: 0,
      totalEnergy: 0,
      reconstructionError: 0,
      converged: false,
      error: shapeErr,
    };
  }

  const { rows: m, cols: n } = getDimensions(A);

  if (m < n) {
    const At = transposeMatrix(A).numeric;
    const svdT = computeSVD(At);
    const U = svdT.V;
    const V = svdT.U;
    const Vt = transposeMatrix(V).numeric;
    const Sigma = Array.from({ length: m }, (_, i) =>
      Array.from({ length: n }, (__, j) => (i === j ? (svdT.singularValues[i] ?? 0) : 0))
    );
    const recon = multiplyMatrices(multiplyMatrices(U, Sigma).numeric, Vt).numeric;
    let errSq = 0;
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < n; j++) {
        const d = A[i]![j]! - recon[i]![j]!;
        errSq += d * d;
      }
    }
    return {
      m,
      n,
      U,
      singularValues: svdT.singularValues,
      Sigma,
      V,
      Vt,
      rank: svdT.rank,
      conditionNumber: svdT.conditionNumber,
      frobeniusNorm: svdT.frobeniusNorm,
      spectralNorm: svdT.spectralNorm,
      totalEnergy: svdT.totalEnergy,
      reconstructionError: Math.sqrt(errSq),
      converged: svdT.converged,
    };
  }

  const B = cloneMatrix(A);
  const Vmat: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (__, j) => (i === j ? 1 : 0))
  );

  const maxSweeps = 60;
  let converged = n <= 1;
  const tol = 1e-14;

  for (let sweep = 0; sweep < maxSweeps && !converged; sweep++) {
    let maxOffDiagRatio = 0;
    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        const alpha = dotCols(B, p, p);
        const beta = dotCols(B, q, q);
        const gamma = dotCols(B, p, q);
        const denom = Math.sqrt(alpha * beta);
        if (denom <= 1e-300) continue;

        const ratio = Math.abs(gamma) / denom;
        maxOffDiagRatio = Math.max(maxOffDiagRatio, ratio);
        if (ratio <= tol) continue;

        const tau = (beta - alpha) / (2 * gamma);
        const t =
          tau >= 0
            ? 1 / (tau + Math.sqrt(1 + tau * tau))
            : -1 / (-tau + Math.sqrt(1 + tau * tau));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = t * c;

        for (let i = 0; i < m; i++) {
          const bp = B[i]![p]!;
          const bq = B[i]![q]!;
          B[i]![p] = c * bp - s * bq;
          B[i]![q] = s * bp + c * bq;
        }
        for (let i = 0; i < n; i++) {
          const vp = Vmat[i]![p]!;
          const vq = Vmat[i]![q]!;
          Vmat[i]![p] = c * vp - s * vq;
          Vmat[i]![q] = s * vp + c * vq;
        }
      }
    }
    if (maxOffDiagRatio <= tol) {
      converged = true;
      break;
    }
  }

  const pairs = Array.from({ length: n }, (_, j) => {
    const col = B.map((row) => row[j]!);
    const vCol = Vmat.map((row) => row[j]!);
    const sigma = Math.hypot(...col);
    return { sigma, col, vCol };
  });
  pairs.sort((a, b) => b.sigma - a.sigma);

  const maxSigRaw = pairs[0]?.sigma ?? 0;
  const zeroFloor = maxSigRaw * Math.max(m, n) * Number.EPSILON * 4;
  const singularValues = pairs.map((p) => (p.sigma <= zeroFloor ? 0 : p.sigma));

  const V = Array.from({ length: n }, (_, r) =>
    Array.from({ length: n }, (__, c) => pairs[c]!.vCol[r]!)
  );
  const Vt = transposeMatrix(V).numeric;

  const activeUCols: number[][] = [];
  for (let j = 0; j < n; j++) {
    const s = singularValues[j]!;
    if (s > 0) {
      activeUCols.push(pairs[j]!.col.map((x) => x / pairs[j]!.sigma));
    }
  }
  const U = completeOrthonormalBasis(activeUCols, m);

  const Sigma = Array.from({ length: m }, (_, i) =>
    Array.from({ length: n }, (__, j) => (i === j ? (singularValues[i] ?? 0) : 0))
  );

  // Standard LAPACK / NumPy numerical rank tolerance: max(m, n) * eps * sigma_max
  const rankTol = Math.max(m, n) * Number.EPSILON * maxSigRaw * 64;
  const rank = singularValues.filter((s) => s > rankTol).length;
  const minSig = singularValues[singularValues.length - 1] ?? 0;
  const maxSig = singularValues[0] ?? 0;
  const conditionNumber = minSig > rankTol ? maxSig / minSig : Infinity;
  const totalEnergy = singularValues.reduce((acc, s) => acc + s * s, 0);
  const frobeniusNorm = Math.sqrt(totalEnergy);
  const spectralNorm = maxSig;

  const recon = multiplyMatrices(multiplyMatrices(U, Sigma).numeric, Vt).numeric;
  let errSq = 0;
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < n; j++) {
      const d = A[i]![j]! - recon[i]![j]!;
      errSq += d * d;
    }
  }

  return {
    m,
    n,
    U,
    singularValues,
    Sigma,
    V,
    Vt,
    rank,
    conditionNumber,
    frobeniusNorm,
    spectralNorm,
    totalEnergy,
    reconstructionError: Math.sqrt(errSq),
    converged,
  };
}

/**
 * Reconstruct rank-k approximation A_k = Σ_{i=1}^k σ_i u_i v_i^T from an SVD decomposition.
 */
export function computeRankKApproximation(
  originalA: number[][],
  svd: SVDResult,
  k: number
): RankKResult {
  const { m, n, U, singularValues, Vt, totalEnergy, frobeniusNorm } = svd;
  const clampedK = Math.max(0, Math.min(k, singularValues.length));

  const approxMatrix = Array.from({ length: m }, () => new Array<number>(n).fill(0));
  for (let r = 0; r < clampedK; r++) {
    const sigma = singularValues[r]!;
    for (let i = 0; i < m; i++) {
      const uVal = U[i]![r]!;
      for (let j = 0; j < n; j++) {
        approxMatrix[i]![j] = approxMatrix[i]![j]! + sigma * uVal * Vt[r]![j]!;
      }
    }
  }

  let errSq = 0;
  const residualMatrix = Array.from({ length: m }, (_, i) =>
    Array.from({ length: n }, (__, j) => {
      const diff = originalA[i]![j]! - approxMatrix[i]![j]!;
      errSq += diff * diff;
      return diff;
    })
  );

  const frobeniusError = Math.sqrt(errSq);
  const relativeError = frobeniusNorm > 0 ? frobeniusError / frobeniusNorm : 0;
  const retainedEnergy = singularValues
    .slice(0, clampedK)
    .reduce((acc, s) => acc + s * s, 0);
  const energyRetainedRatio = totalEnergy > 0 ? retainedEnergy / totalEnergy : 1;
  const originalParams = m * n;
  const compressedParams = clampedK * (m + n + 1);

  return {
    k: clampedK,
    approxMatrix,
    residualMatrix,
    frobeniusError,
    relativeError,
    energyRetainedRatio,
    compressedParams,
    originalParams,
    compressionRatio: originalParams > 0 ? compressedParams / originalParams : 1,
  };
}
