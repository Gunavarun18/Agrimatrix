import type { Rational } from '../types/agrimatrix';
import {
  MATRIX_EPS,
  RowOperationStep,
  l2Norm,
  matrixMaxAbs,
  matrixVectorMultiply,
  rowReduce,
  validateMatrixShapeAndFinite,
} from './matrix';
import {
  R_ONE,
  R_ZERO,
  formatRational,
  formatScalar,
  isZeroR,
  negR,
  parseNumberOrFraction,
  rationalToNumber,
} from './rational';

export type SolutionStatus = 'unique' | 'infinite' | 'inconsistent';

export interface LinearSystemResult {
  status: SolutionStatus;
  numEquations: number;
  numVariables: number;
  rankA: number;
  rankAugmented: number;
  pivotCols: number[];
  freeCols: number[];
  steps: RowOperationStep[];
  rrefAugmented: number[][];
  exactRrefAugmented: Rational[][] | null;
  isExact: boolean;
  isIllConditioned: boolean;
  particularSolution: number[] | null;
  exactParticular: Rational[] | null;
  nullSpaceBasis: number[][];
  exactNullSpaceBasis: Rational[][] | null;
  parametricExpression: string[];
  residualNorm: number | null;
  contradictoryRowIndex: number | null;
  explanation: string;
  error?: string;
}

export function parseSystemInputs(
  gridA: string[][],
  vecB: string[]
): {
  A: number[][];
  b: number[];
  exactAug: Rational[][] | null;
  errors: string[];
} {
  const errors: string[] = [];
  const A: number[][] = [];
  const b: number[] = [];
  const exactAug: Rational[][] = [];
  let allExact = true;

  for (let i = 0; i < gridA.length; i++) {
    const row = gridA[i]!;
    const numRow: number[] = [];
    const exRow: Rational[] = [];
    for (let j = 0; j < row.length; j++) {
      const p = parseNumberOrFraction(row[j] ?? '');
      if (p.error) {
        errors.push(`A[${i + 1},${j + 1}]: ${p.error}`);
        numRow.push(0);
        exRow.push(R_ZERO);
        allExact = false;
      } else {
        numRow.push(p.value);
        if (p.rational && p.isExactInput) {
          exRow.push(p.rational);
        } else {
          exRow.push(R_ZERO);
          allExact = false;
        }
      }
    }
    const pb = parseNumberOrFraction(vecB[i] ?? '');
    if (pb.error) {
      errors.push(`b[${i + 1}]: ${pb.error}`);
      b.push(0);
      exRow.push(R_ZERO);
      allExact = false;
    } else {
      b.push(pb.value);
      if (pb.rational && pb.isExactInput) {
        exRow.push(pb.rational);
      } else {
        exRow.push(R_ZERO);
        allExact = false;
      }
    }
    A.push(numRow);
    exactAug.push(exRow);
  }

  return {
    A,
    b,
    exactAug: allExact ? exactAug : null,
    errors,
  };
}

export function solveLinearSystem(
  A: number[][],
  b: number[],
  options?: {
    method?: 'gaussian' | 'gauss-jordan';
    exactAug?: Rational[][] | null;
  }
): LinearSystemResult {
  const shapeErr = validateMatrixShapeAndFinite(A);
  const numEquations = A.length;
  const numVariables = numEquations > 0 ? A[0]!.length : 0;

  if (
    shapeErr ||
    numEquations === 0 ||
    numVariables === 0 ||
    b.length !== numEquations ||
    b.some((v) => !Number.isFinite(v))
  ) {
    const errMsg =
      shapeErr ??
      (numEquations === 0 || numVariables === 0
        ? 'Linear system must contain at least one equation and one unknown.'
        : b.length !== numEquations
          ? `Dimension mismatch: A has ${numEquations} equations, b has ${b.length} entries.`
          : 'Right-hand vector b contains non-finite numbers (NaN/Infinity).');
    return {
      status: 'inconsistent',
      numEquations,
      numVariables,
      rankA: 0,
      rankAugmented: 0,
      pivotCols: [],
      freeCols: [],
      steps: [],
      rrefAugmented: [],
      exactRrefAugmented: null,
      isExact: false,
      isIllConditioned: false,
      particularSolution: null,
      exactParticular: null,
      nullSpaceBasis: [],
      exactNullSpaceBasis: null,
      parametricExpression: [],
      residualNorm: null,
      contradictoryRowIndex: null,
      explanation: errMsg,
      error: errMsg,
    };
  }

  const aug = A.map((row, i) => [...row, b[i]!]);
  const bMax = b.reduce((acc, v) => Math.max(acc, Math.abs(v)), 0);
  const contradictionTol = bMax === 0 ? 0 : bMax * 1e-11;

  const rr = rowReduce(aug, {
    exactA: options?.exactAug,
    stopAtRef: false, // Always compute full RREF internally for clean classification + parametric readout
    partialPivot: true,
    maxVarCols: numVariables,
  });

  const rankA = rr.rank;
  let contradictoryRowIndex: number | null = null;
  for (let i = rankA; i < numEquations; i++) {
    const rhsVal = rr.rref[i]![numVariables]!;
    const isNz = rr.exactRref
      ? !isZeroR(rr.exactRref[i]![numVariables]!)
      : Math.abs(rhsVal) > contradictionTol;
    if (isNz) {
      contradictoryRowIndex = i;
      break;
    }
  }

  const rankAugmented = contradictoryRowIndex !== null ? rankA + 1 : rankA;
  const freeCols: number[] = [];
  for (let c = 0; c < numVariables; c++) {
    if (!rr.pivotCols.includes(c)) freeCols.push(c);
  }

  const displaySteps =
    options?.method === 'gaussian'
      ? rowReduce(aug, {
          exactA: options.exactAug,
          stopAtRef: true,
          partialPivot: true,
          maxVarCols: numVariables,
        }).steps
      : rr.steps;

  if (contradictoryRowIndex !== null) {
    const cVal = rr.rref[contradictoryRowIndex]![numVariables]!;
    const cExact = rr.exactRref ? rr.exactRref[contradictoryRowIndex]![numVariables]! : null;
    const cStr = cExact ? formatRational(cExact) : formatScalar(cVal);
    return {
      status: 'inconsistent',
      numEquations,
      numVariables,
      rankA,
      rankAugmented,
      pivotCols: rr.pivotCols,
      freeCols,
      steps: displaySteps,
      rrefAugmented: rr.rref,
      exactRrefAugmented: rr.exactRref,
      isExact: rr.isExact,
      isIllConditioned: rr.isIllConditioned,
      particularSolution: null,
      exactParticular: null,
      nullSpaceBasis: [],
      exactNullSpaceBasis: null,
      parametricExpression: [],
      residualNorm: null,
      contradictoryRowIndex,
      explanation: `System is inconsistent: row ${contradictoryRowIndex + 1} reduces to 0 = ${cStr} ≠ 0, meaning rank(A) = ${rankA} < rank([A|b]) = ${rankAugmented}. No exact solution exists; use SVD Least Squares for the closest approximate fit.`,
    };
  }

  // Particular solution: set all free variables to 0
  const rawParticular = new Array<number>(numVariables).fill(0);
  const exactParticular = rr.exactRref
    ? new Array<Rational>(numVariables).fill(R_ZERO)
    : null;

  for (let idx = 0; idx < rr.pivotPositions.length; idx++) {
    const [pr, pc] = rr.pivotPositions[idx]!;
    const rhs = rr.rref[pr]![numVariables]!;
    rawParticular[pc] = rhs === 0 ? 0 : rhs;
    if (exactParticular && rr.exactRref) {
      exactParticular[pc] = rr.exactRref[pr]![numVariables]!;
    }
  }

  const aMax = matrixMaxAbs(A);
  const particularMax = rawParticular.reduce((acc, v) => Math.max(acc, Math.abs(v)), 0);
  const xDustTol = particularMax === 0 ? 0 : particularMax * 1e-13;
  const particularSolution = rawParticular.map((v) => (Math.abs(v) <= xDustTol ? 0 : v));

  // Null space basis for free columns
  const nullSpaceBasis: number[][] = [];
  const exactNullSpaceBasis: Rational[][] | null = rr.exactRref ? [] : null;
  for (const fc of freeCols) {
    const vec = new Array<number>(numVariables).fill(0);
    const eVec = exactNullSpaceBasis ? new Array<Rational>(numVariables).fill(R_ZERO) : null;
    vec[fc] = 1;
    if (eVec) eVec[fc] = R_ONE;
    for (let idx = 0; idx < rr.pivotPositions.length; idx++) {
      const [pr, pc] = rr.pivotPositions[idx]!;
      const coeff = rr.rref[pr]![fc]!;
      vec[pc] = Math.abs(coeff) < 1e-13 ? 0 : -coeff;
      if (eVec && rr.exactRref) {
        eVec[pc] = negR(rr.exactRref[pr]![fc]!);
      }
    }
    nullSpaceBasis.push(vec);
    if (exactNullSpaceBasis && eVec) {
      exactNullSpaceBasis.push(eVec);
    }
  }

  // Verify ||A * x_p - b||_2
  const ax = matrixVectorMultiply(A, particularSolution);
  const diff = ax.map((v, i) => v - b[i]!);
  const residualNorm = l2Norm(diff);

  // Build readable per-variable equations
  const parametricExpression: string[] = [];
  for (let v = 0; v < numVariables; v++) {
    if (freeCols.includes(v)) {
      const paramIdx = freeCols.indexOf(v) + 1;
      parametricExpression.push(`x${v + 1} = t${paramIdx} (free parameter)`);
    } else {
      const pVal = particularSolution[v]!;
      const pEx = exactParticular ? exactParticular[v]! : null;
      let expr = `x${v + 1} = ${pEx ? formatRational(pEx) : formatScalar(pVal)}`;
      let hasTerms = !(pEx ? isZeroR(pEx) : Math.abs(pVal) <= xDustTol);
      if (!hasTerms && freeCols.length > 0) {
        expr = `x${v + 1} = `;
      }
      freeCols.forEach((_, k) => {
        const vecMax = Math.max(1, ...nullSpaceBasis[k]!.map((x) => Math.abs(x)));
        const coeff = nullSpaceBasis[k]![v]!;
        const cEx = exactNullSpaceBasis ? exactNullSpaceBasis[k]![v]! : null;
        const isZ = cEx ? isZeroR(cEx) : Math.abs(coeff) <= 1e-13 * vecMax;
        if (isZ) return;
        const absCoeff = cEx
          ? formatRational(cEx.num < 0n ? negR(cEx) : cEx)
          : formatScalar(Math.abs(coeff));
        const isNeg = cEx ? cEx.num < 0n : coeff < 0;
        const coeffDisplay = absCoeff === '1' ? '' : `${absCoeff}·`;
        if (!hasTerms) {
          expr += `${isNeg ? '-' : ''}${coeffDisplay}t${k + 1}`;
          hasTerms = true;
        } else {
          expr += ` ${isNeg ? '−' : '+'} ${coeffDisplay}t${k + 1}`;
        }
      });
      if (!hasTerms) expr = `x${v + 1} = 0`;
      parametricExpression.push(expr);
    }
  }

  const illNote =
    rr.isIllConditioned && aMax > 0
      ? ' Warning: pivot ratios indicate an ill-conditioned system; floating-point solutions are sensitive to small input perturbations.'
      : '';

  if (freeCols.length === 0) {
    return {
      status: 'unique',
      numEquations,
      numVariables,
      rankA,
      rankAugmented,
      pivotCols: rr.pivotCols,
      freeCols,
      steps: displaySteps,
      rrefAugmented: rr.rref,
      exactRrefAugmented: rr.exactRref,
      isExact: rr.isExact,
      isIllConditioned: rr.isIllConditioned,
      particularSolution,
      exactParticular,
      nullSpaceBasis: [],
      exactNullSpaceBasis: null,
      parametricExpression,
      residualNorm,
      contradictoryRowIndex: null,
      explanation: `Unique solution: rank(A) = rank([A|b]) = ${rankA} equals the number of unknowns (${numVariables}). Every column has a pivot, so no free parameters exist.${illNote}`,
    };
  }

  return {
    status: 'infinite',
    numEquations,
    numVariables,
    rankA,
    rankAugmented,
    pivotCols: rr.pivotCols,
    freeCols,
    steps: displaySteps,
    rrefAugmented: rr.rref,
    exactRrefAugmented: rr.exactRref,
    isExact: rr.isExact,
    isIllConditioned: rr.isIllConditioned,
    particularSolution,
    exactParticular,
    nullSpaceBasis,
    exactNullSpaceBasis,
    parametricExpression,
    residualNorm,
    contradictoryRowIndex: null,
    explanation: `Infinitely many solutions (${freeCols.length} free parameter${freeCols.length > 1 ? 's' : ''}): rank(A) = rank([A|b]) = ${rankA} < ${numVariables} unknowns. The solution set is an affine subspace x = xₚ + span(Null(A)).${illNote}`,
  };
}

export function formatNumberFromRref(
  num: number,
  ex: Rational | null,
  preferExact: boolean
): string {
  if (preferExact && ex) return formatRational(ex);
  if (ex) return formatRational(ex);
  return formatScalar(num);
}

export { MATRIX_EPS, rationalToNumber };
