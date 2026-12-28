import type { RegressionPoint } from '../types/agrimatrix';
import {
  l2Norm,
  matrixVectorMultiply,
  multiplyMatrices,
  transposeMatrix,
  validateMatrixShapeAndFinite,
} from './matrix';
import { formatScalar } from './rational';
import { computeSVD } from './svd';

export interface GramSchmidtStep {
  index: number;
  inputVector: number[];
  projectionsSubtracted: { ontoIndex: number; coeff: number; term: number[] }[];
  orthogonalU: number[];
  normU: number;
  orthonormalE: number[] | null;
  isDependent: boolean;
}

export interface GramSchmidtResult {
  dim: number;
  numVectors: number;
  rank: number;
  isIndependent: boolean;
  steps: GramSchmidtStep[];
  Q: number[][]; // m × r orthonormal columns
  R: number[][]; // r × k upper triangular
  orthogonalityError: number; // ||Q^T Q - I||_inf
  reconstructionError: number; // ||A - Q R||_inf
  error?: string;
}

export function dotProduct(u: number[], v: number[]): number {
  let sum = 0;
  for (let i = 0; i < u.length; i++) {
    sum += u[i]! * (v[i] ?? 0);
  }
  return sum;
}

export function angleDegrees(u: number[], v: number[]): number | null {
  const nu = l2Norm(u);
  const nv = l2Norm(v);
  if (nu === 0 || nv === 0) return null;
  const cosTheta = Math.max(-1, Math.min(1, dotProduct(u, v) / (nu * nv)));
  return (Math.acos(cosTheta) * 180) / Math.PI;
}

/**
 * Two-pass Modified Gram-Schmidt (MGS2) orthonormalization yielding A = Q R
 * with scale-relative linear-dependence tolerance.
 */
export function runGramSchmidt(vectors: number[][]): GramSchmidtResult {
  if (vectors.length === 0 || vectors[0]!.length === 0) {
    return {
      dim: 0,
      numVectors: 0,
      rank: 0,
      isIndependent: false,
      steps: [],
      Q: [],
      R: [],
      orthogonalityError: 0,
      reconstructionError: 0,
      error: 'Provide at least one non-empty vector.',
    };
  }

  const dim = vectors[0]!.length;
  const k = vectors.length;
  for (const v of vectors) {
    if (v.length !== dim || v.some((c) => !Number.isFinite(c))) {
      return {
        dim,
        numVectors: k,
        rank: 0,
        isIndependent: false,
        steps: [],
        Q: [],
        R: [],
        orthogonalityError: 0,
        reconstructionError: 0,
        error: 'All vectors must share the same dimension and contain finite numbers.',
      };
    }
  }

  const qBasis: number[][] = [];
  const steps: GramSchmidtStep[] = [];
  const rRows: number[][] = [];

  for (let j = 0; j < k; j++) {
    const a_j = [...vectors[j]!];
    const origNorm = l2Norm(a_j);
    const u = [...a_j];
    const coeffTotals = new Array<number>(qBasis.length).fill(0);

    // MGS2: two passes keep Q orthogonal even for ill-conditioned Vandermonde columns
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < qBasis.length; i++) {
        const q_i = qBasis[i]!;
        const c = dotProduct(u, q_i);
        coeffTotals[i] = coeffTotals[i]! + c;
        for (let r = 0; r < dim; r++) {
          u[r] = u[r]! - c * q_i[r]!;
        }
      }
    }

    const projectionsSubtracted = coeffTotals.map((coeff, i) => {
      rRows[i]![j] = coeff;
      return {
        ontoIndex: i,
        coeff,
        term: qBasis[i]!.map((val) => coeff * val),
      };
    });

    const normU = l2Norm(u);
    const depTol = origNorm > 0 ? Math.max(dim, k) * Number.EPSILON * origNorm * 1e4 : 0;
    const isDependent = normU <= depTol;
    let e: number[] | null = null;

    if (!isDependent) {
      e = u.map((val) => val / normU);
      qBasis.push(e);
      const newRRow = new Array<number>(k).fill(0);
      newRRow[j] = normU;
      rRows.push(newRRow);
    }

    steps.push({
      index: j,
      inputVector: a_j,
      projectionsSubtracted,
      orthogonalU: u,
      normU,
      orthonormalE: e,
      isDependent,
    });
  }

  const rank = qBasis.length;
  const Q =
    rank > 0
      ? Array.from({ length: dim }, (_, r) =>
          Array.from({ length: rank }, (__, c) => qBasis[c]![r]!)
        )
      : [];
  const R = rRows;

  let orthogonalityError = 0;
  if (rank > 0) {
    const Qt = transposeMatrix(Q).numeric;
    const QtQ = multiplyMatrices(Qt, Q).numeric;
    for (let i = 0; i < rank; i++) {
      for (let j = 0; j < rank; j++) {
        const target = i === j ? 1 : 0;
        orthogonalityError = Math.max(orthogonalityError, Math.abs(QtQ[i]![j]! - target));
      }
    }
  }

  let reconstructionError = 0;
  const Acols = Array.from({ length: dim }, (_, r) =>
    Array.from({ length: k }, (__, c) => vectors[c]![r]!)
  );
  if (rank > 0) {
    const QR = multiplyMatrices(Q, R).numeric;
    for (let i = 0; i < dim; i++) {
      for (let j = 0; j < k; j++) {
        reconstructionError = Math.max(
          reconstructionError,
          Math.abs(Acols[i]![j]! - QR[i]![j]!)
        );
      }
    }
  } else {
    for (let i = 0; i < dim; i++) {
      for (let j = 0; j < k; j++) {
        reconstructionError = Math.max(reconstructionError, Math.abs(Acols[i]![j]!));
      }
    }
  }

  return {
    dim,
    numVectors: k,
    rank,
    isIndependent: rank === k,
    steps,
    Q,
    R,
    orthogonalityError,
    reconstructionError,
  };
}

export interface SubspaceProjectionResult {
  projection: number[];
  residual: number[];
  distance: number;
  projectionMatrixP: number[][];
  orthogonalityResidual: number;
  idempotenceError: number;
  subspaceRank: number;
  error?: string;
}

/**
 * Compute orthogonal projection of target vector b onto Col(A) using orthonormal basis Q.
 */
export function projectOntoSubspace(
  basisVectors: number[][],
  b: number[]
): SubspaceProjectionResult {
  if (b.some((v) => !Number.isFinite(v))) {
    return {
      projection: [],
      residual: [],
      distance: NaN,
      projectionMatrixP: [],
      orthogonalityResidual: NaN,
      idempotenceError: NaN,
      subspaceRank: 0,
      error: 'Target vector b contains non-finite values.',
    };
  }

  const gs = runGramSchmidt(basisVectors);
  if (gs.error || gs.dim !== b.length) {
    return {
      projection: [],
      residual: [],
      distance: NaN,
      projectionMatrixP: [],
      orthogonalityResidual: NaN,
      idempotenceError: NaN,
      subspaceRank: 0,
      error:
        gs.error ??
        `Dimension mismatch: subspace vectors live in ℝ^${gs.dim}, while b is in ℝ^${b.length}.`,
    };
  }

  if (gs.rank === 0) {
    const zeroProj = new Array<number>(b.length).fill(0);
    return {
      projection: zeroProj,
      residual: [...b],
      distance: l2Norm(b),
      projectionMatrixP: Array.from({ length: b.length }, () => new Array<number>(b.length).fill(0)),
      orthogonalityResidual: 0,
      idempotenceError: 0,
      subspaceRank: 0,
    };
  }

  const Qt = transposeMatrix(gs.Q).numeric;
  const P = multiplyMatrices(gs.Q, Qt).numeric;
  const projection = matrixVectorMultiply(P, b);
  const residual = b.map((val, i) => val - projection[i]!);
  const distance = l2Norm(residual);

  const maxAtRes = Math.max(...basisVectors.map((col) => Math.abs(dotProduct(col, residual))));

  const P2 = multiplyMatrices(P, P).numeric;
  let idempErr = 0;
  for (let i = 0; i < P.length; i++) {
    for (let j = 0; j < P.length; j++) {
      idempErr = Math.max(idempErr, Math.abs(P2[i]![j]! - P[i]![j]!));
    }
  }

  return {
    projection,
    residual,
    distance,
    projectionMatrixP: P,
    orthogonalityResidual: maxAtRes,
    idempotenceError: idempErr,
    subspaceRank: gs.rank,
  };
}

export interface GeneralLeastSquaresResult {
  xHat: number[];
  residualNorm: number;
  normalOrthogonalityNorm: number;
  rank: number;
  conditionNumber: number;
  isRankDeficient: boolean;
  isIllConditioned: boolean;
  error?: string;
}

/**
 * Solve general least-squares min ||Ax - b||_2 via SVD pseudoinverse x̂ = V Σ^+ U^T b,
 * avoiding condition-number squaring of A^T A and supporting rank-deficient matrices (minimum-norm x̂).
 */
export function solveGeneralLeastSquares(A: number[][], b: number[]): GeneralLeastSquaresResult {
  const shapeErr = validateMatrixShapeAndFinite(A);
  if (shapeErr || b.length !== A.length || b.some((v) => !Number.isFinite(v))) {
    return {
      xHat: [],
      residualNorm: NaN,
      normalOrthogonalityNorm: NaN,
      rank: 0,
      conditionNumber: Infinity,
      isRankDeficient: true,
      isIllConditioned: false,
      error: shapeErr ?? 'Invalid or mismatched RHS vector b for least squares.',
    };
  }

  const svd = computeSVD(A);
  const maxSig = svd.singularValues[0] ?? 0;
  const tol = Math.max(svd.m, svd.n) * Number.EPSILON * maxSig * 64;

  // u^T b
  const utb = Array.from({ length: svd.m }, (_, i) => {
    let s = 0;
    for (let r = 0; r < svd.m; r++) s += svd.U[r]![i]! * b[r]!;
    return s;
  });

  // Σ^+ (u^T b)
  const scaled = Array.from({ length: svd.n }, (_, i) => {
    const sig = svd.singularValues[i] ?? 0;
    return sig > tol ? (utb[i] ?? 0) / sig : 0;
  });

  // V * scaled
  const xHat = Array.from({ length: svd.n }, (_, r) => {
    let s = 0;
    for (let c = 0; c < svd.n; c++) s += svd.V[r]![c]! * scaled[c]!;
    return Math.abs(s) < 1e-14 * (maxSig > 0 ? 1 : 0) ? 0 : s;
  });

  const ax = matrixVectorMultiply(A, xHat);
  const residual = ax.map((val, i) => val - b[i]!);
  const At = transposeMatrix(A).numeric;
  const atRes = matrixVectorMultiply(At, residual);

  return {
    xHat,
    residualNorm: l2Norm(residual),
    normalOrthogonalityNorm: l2Norm(atRes),
    rank: svd.rank,
    conditionNumber: svd.conditionNumber,
    isRankDeficient: svd.rank < svd.n,
    isIllConditioned: Number.isFinite(svd.conditionNumber) && svd.conditionNumber > 1e8,
  };
}

export interface LeastSquaresResult {
  degree: number;
  designMatrixA: number[][];
  normalMatrixAtA: number[][];
  normalRhsAtb: number[];
  coefficients: number[];
  equationText: string;
  predictedY: number[];
  residuals: number[];
  sse: number;
  rmse: number;
  rSquared: number | null;
  orthogonalityCheck: number;
  conditionNumber: number | null;
  isIllConditioned: boolean;
  isFullRank: boolean;
  error?: string;
}

/**
 * Fit polynomial y = β₀ + β₁x + ... + β_d x^d via MGS2 QR least squares,
 * checking condition number and reporting ill-conditioning honestly.
 */
export function fitPolynomialLeastSquares(
  points: RegressionPoint[],
  degree: number
): LeastSquaresResult {
  const n = points.length;
  const p = degree + 1;
  if (!Number.isInteger(degree) || degree < 0 || degree > 6) {
    return {
      degree,
      designMatrixA: [],
      normalMatrixAtA: [],
      normalRhsAtb: [],
      coefficients: [],
      equationText: '',
      predictedY: [],
      residuals: [],
      sse: NaN,
      rmse: NaN,
      rSquared: null,
      orthogonalityCheck: NaN,
      conditionNumber: null,
      isIllConditioned: false,
      isFullRank: false,
      error: 'Polynomial degree must be an integer between 0 and 6.',
    };
  }
  if (n < p) {
    return {
      degree,
      designMatrixA: [],
      normalMatrixAtA: [],
      normalRhsAtb: [],
      coefficients: [],
      equationText: '',
      predictedY: [],
      residuals: [],
      sse: NaN,
      rmse: NaN,
      rSquared: null,
      orthogonalityCheck: NaN,
      conditionNumber: null,
      isIllConditioned: false,
      isFullRank: false,
      error: `Need at least ${p} data points to fit a degree-${degree} curve (currently ${n}).`,
    };
  }
  if (points.some((pt) => !Number.isFinite(pt.x) || !Number.isFinite(pt.y))) {
    return {
      degree,
      designMatrixA: [],
      normalMatrixAtA: [],
      normalRhsAtb: [],
      coefficients: [],
      equationText: '',
      predictedY: [],
      residuals: [],
      sse: NaN,
      rmse: NaN,
      rSquared: null,
      orthogonalityCheck: NaN,
      conditionNumber: null,
      isIllConditioned: false,
      isFullRank: false,
      error: 'All observation coordinates must be finite numbers.',
    };
  }

  const A = points.map((pt) => Array.from({ length: p }, (_, k) => Math.pow(pt.x, k)));
  const b = points.map((pt) => pt.y);
  const At = transposeMatrix(A).numeric;
  const AtA = multiplyMatrices(At, A).numeric;
  const Atb = matrixVectorMultiply(At, b);

  const colsA = Array.from({ length: p }, (_, j) => A.map((row) => row[j]!));
  const gs = runGramSchmidt(colsA);
  const svdA = computeSVD(A);
  const isIllConditioned =
    !Number.isFinite(svdA.conditionNumber) || svdA.conditionNumber > 1e7;

  if (!gs.isIndependent || gs.rank < p || svdA.rank < p) {
    return {
      degree,
      designMatrixA: A,
      normalMatrixAtA: AtA,
      normalRhsAtb: Atb,
      coefficients: [],
      equationText: '',
      predictedY: [],
      residuals: [],
      sse: NaN,
      rmse: NaN,
      rSquared: null,
      orthogonalityCheck: NaN,
      conditionNumber: svdA.conditionNumber,
      isIllConditioned: true,
      isFullRank: false,
      error:
        'Design matrix columns are linearly dependent (e.g., too few distinct X coordinates for the chosen polynomial degree). Reduce degree or add distinct X points.',
    };
  }

  const Qt = transposeMatrix(gs.Q).numeric;
  const qty = matrixVectorMultiply(Qt, b);
  const beta = new Array<number>(p).fill(0);
  for (let i = p - 1; i >= 0; i--) {
    let sum = qty[i]!;
    for (let j = i + 1; j < p; j++) {
      sum -= gs.R[i]![j]! * beta[j]!;
    }
    beta[i] = sum / gs.R[i]![i]!;
  }

  const predictedY = matrixVectorMultiply(A, beta);
  const residuals = b.map((y, i) => y - predictedY[i]!);
  const sse = residuals.reduce((acc, r) => acc + r * r, 0);
  const rmse = Math.sqrt(sse / n);
  const meanY = b.reduce((acc, y) => acc + y, 0) / n;
  const sst = b.reduce((acc, y) => acc + (y - meanY) * (y - meanY), 0);
  const rSquared = sst > 1e-12 * Math.max(1, meanY * meanY) ? Math.max(0, 1 - sse / sst) : null;
  const atResidual = matrixVectorMultiply(At, residuals);
  const orthogonalityCheck = l2Norm(atResidual);

  const terms: string[] = [];
  beta.forEach((c, idx) => {
    const clean = Math.abs(c) < 1e-12 ? 0 : c;
    const isFirst = terms.length === 0;
    const sign = clean < 0 ? (isFirst ? '−' : ' − ') : isFirst ? '' : ' + ';
    const mag = formatScalar(Math.abs(clean), { decimals: 4 });
    const varStr = idx === 0 ? '' : idx === 1 ? 'x' : `x^${idx}`;
    terms.push(`${sign}${mag}${varStr}`);
  });

  return {
    degree,
    designMatrixA: A,
    normalMatrixAtA: AtA,
    normalRhsAtb: Atb,
    coefficients: beta,
    equationText: `ŷ = ${terms.join('')}`,
    predictedY,
    residuals,
    sse,
    rmse,
    rSquared,
    orthogonalityCheck,
    conditionNumber: svdA.conditionNumber,
    isIllConditioned,
    isFullRank: true,
  };
}
