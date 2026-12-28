import type { Rational } from '../types/agrimatrix';
import {
  R_ONE,
  R_ZERO,
  addR,
  divR,
  formatRational,
  formatScalar,
  isZeroR,
  mulR,
  negR,
  numberToExactRational,
  parseNumberOrFraction,
  rationalExceedsPrecisionLimit,
  subR,
} from './rational';

export const MATRIX_EPS = 1e-10;

export interface ParsedMatrixResult {
  numeric: number[][];
  exact: Rational[][] | null;
  isExact: boolean;
  errors: { row: number; col: number; message: string }[];
}

export function validateMatrixShapeAndFinite(A: number[][]): string | null {
  if (!Array.isArray(A) || A.length === 0) {
    return 'Matrix cannot be empty.';
  }
  const cols = A[0]?.length ?? 0;
  if (cols === 0) {
    return 'Matrix rows cannot be empty.';
  }
  for (let r = 0; r < A.length; r++) {
    const row = A[r];
    if (!row || row.length !== cols) {
      return `Ragged matrix: row ${r + 1} has length ${row?.length ?? 0}, expected ${cols}.`;
    }
    for (let c = 0; c < cols; c++) {
      if (!Number.isFinite(row[c]!)) {
        return `Non-finite value at entry (${r + 1}, ${c + 1}).`;
      }
    }
  }
  return null;
}

export function matrixMaxAbs(A: number[][]): number {
  let maxVal = 0;
  for (const row of A) {
    for (const v of row) {
      const a = Math.abs(v);
      if (a > maxVal) maxVal = a;
    }
  }
  return maxVal;
}

export function parseStringMatrix(grid: string[][]): ParsedMatrixResult {
  const errors: { row: number; col: number; message: string }[] = [];
  const numeric: number[][] = [];
  const exactGrid: Rational[][] = [];
  let allExact = true;

  for (let r = 0; r < grid.length; r++) {
    const row = grid[r]!;
    const numRow: number[] = [];
    const exRow: Rational[] = [];
    for (let c = 0; c < row.length; c++) {
      const parsed = parseNumberOrFraction(row[c] ?? '');
      if (parsed.error || !Number.isFinite(parsed.value)) {
        errors.push({ row: r, col: c, message: parsed.error ?? 'Invalid number' });
        numRow.push(0);
        exRow.push(R_ZERO);
        allExact = false;
      } else {
        numRow.push(parsed.value);
        if (parsed.rational && parsed.isExactInput) {
          exRow.push(parsed.rational);
        } else {
          allExact = false;
          exRow.push(R_ZERO);
        }
      }
    }
    numeric.push(numRow);
    exactGrid.push(exRow);
  }

  return {
    numeric,
    exact: allExact ? exactGrid : null,
    isExact: allExact && errors.length === 0,
    errors,
  };
}

export function cloneMatrix(A: number[][]): number[][] {
  return A.map((row) => [...row]);
}

export function cloneExactMatrix(A: Rational[][]): Rational[][] {
  return A.map((row) => row.map((cell) => ({ ...cell })));
}

export function identityMatrix(n: number): number[][] {
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (__, j) => (i === j ? 1 : 0))
  );
}

export function exactIdentityMatrix(n: number): Rational[][] {
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (__, j) => (i === j ? R_ONE : R_ZERO))
  );
}

export function getDimensions(A: number[][]): { rows: number; cols: number } {
  const rows = A.length;
  const cols = rows > 0 ? A[0]!.length : 0;
  return { rows, cols };
}

export function tryToExactMatrix(A: number[][]): Rational[][] | null {
  const res: Rational[][] = [];
  for (const row of A) {
    const rRow: Rational[] = [];
    for (const v of row) {
      const r = numberToExactRational(v);
      if (!r) return null;
      rRow.push(r);
    }
    res.push(rRow);
  }
  return res;
}

export function addMatrices(
  A: number[][],
  B: number[][],
  exactA?: Rational[][] | null,
  exactB?: Rational[][] | null
): { numeric: number[][]; exact: Rational[][] | null; error?: string } {
  const dimA = getDimensions(A);
  const dimB = getDimensions(B);
  if (dimA.rows !== dimB.rows || dimA.cols !== dimB.cols) {
    return {
      numeric: [],
      exact: null,
      error: `Dimension mismatch for addition: Matrix A is ${dimA.rows}×${dimA.cols}, while Matrix B is ${dimB.rows}×${dimB.cols}. Matrices must have identical dimensions.`,
    };
  }
  const numeric = A.map((row, i) => row.map((v, j) => v + B[i]![j]!));
  const exact =
    exactA && exactB
      ? exactA.map((row, i) => row.map((v, j) => addR(v, exactB[i]![j]!)))
      : null;
  return { numeric, exact };
}

export function subtractMatrices(
  A: number[][],
  B: number[][],
  exactA?: Rational[][] | null,
  exactB?: Rational[][] | null
): { numeric: number[][]; exact: Rational[][] | null; error?: string } {
  const dimA = getDimensions(A);
  const dimB = getDimensions(B);
  if (dimA.rows !== dimB.rows || dimA.cols !== dimB.cols) {
    return {
      numeric: [],
      exact: null,
      error: `Dimension mismatch for subtraction: Matrix A is ${dimA.rows}×${dimA.cols}, while Matrix B is ${dimB.rows}×${dimB.cols}.`,
    };
  }
  const numeric = A.map((row, i) => row.map((v, j) => v - B[i]![j]!));
  const exact =
    exactA && exactB
      ? exactA.map((row, i) => row.map((v, j) => subR(v, exactB[i]![j]!)))
      : null;
  return { numeric, exact };
}

export function scaleMatrix(
  A: number[][],
  scalar: number,
  exactA?: Rational[][] | null,
  exactScalar?: Rational | null
): { numeric: number[][]; exact: Rational[][] | null } {
  const numeric = A.map((row) => row.map((v) => v * scalar));
  const exact =
    exactA && exactScalar
      ? exactA.map((row) => row.map((v) => mulR(v, exactScalar)))
      : null;
  return { numeric, exact };
}

export function multiplyMatrices(
  A: number[][],
  B: number[][],
  exactA?: Rational[][] | null,
  exactB?: Rational[][] | null
): { numeric: number[][]; exact: Rational[][] | null; error?: string } {
  const dimA = getDimensions(A);
  const dimB = getDimensions(B);
  if (dimA.cols !== dimB.rows) {
    return {
      numeric: [],
      exact: null,
      error: `Dimension mismatch for multiplication: A is ${dimA.rows}×${dimA.cols} and B is ${dimB.rows}×${dimB.cols}. Inner dimensions must match (${dimA.cols} ≠ ${dimB.rows}).`,
    };
  }
  const numeric: number[][] = Array.from({ length: dimA.rows }, (_, i) =>
    Array.from({ length: dimB.cols }, (__, j) => {
      let sum = 0;
      for (let k = 0; k < dimA.cols; k++) {
        sum += A[i]![k]! * B[k]![j]!;
      }
      return sum;
    })
  );

  let exact: Rational[][] | null = null;
  if (exactA && exactB) {
    exact = Array.from({ length: dimA.rows }, (_, i) =>
      Array.from({ length: dimB.cols }, (__, j) => {
        let sum = R_ZERO;
        for (let k = 0; k < dimA.cols; k++) {
          sum = addR(sum, mulR(exactA[i]![k]!, exactB[k]![j]!));
        }
        return sum;
      })
    );
  }
  return { numeric, exact };
}

export function transposeMatrix(
  A: number[][],
  exactA?: Rational[][] | null
): { numeric: number[][]; exact: Rational[][] | null } {
  const { rows, cols } = getDimensions(A);
  const numeric = Array.from({ length: cols }, (_, j) =>
    Array.from({ length: rows }, (__, i) => A[i]![j]!)
  );
  const exact = exactA
    ? Array.from({ length: cols }, (_, j) =>
        Array.from({ length: rows }, (__, i) => exactA[i]![j]!)
      )
    : null;
  return { numeric, exact };
}

export function traceMatrix(
  A: number[][],
  exactA?: Rational[][] | null
): { numeric: number; exact: Rational | null; error?: string } {
  const { rows, cols } = getDimensions(A);
  if (rows !== cols) {
    return {
      numeric: NaN,
      exact: null,
      error: `Trace is only defined for square matrices (got ${rows}×${cols}).`,
    };
  }
  let numeric = 0;
  let exact: Rational | null = exactA ? R_ZERO : null;
  for (let i = 0; i < rows; i++) {
    numeric += A[i]![i]!;
    if (exact && exactA) {
      exact = addR(exact, exactA[i]![i]!);
    }
  }
  return { numeric, exact };
}

export interface RowOperationStep {
  stepNumber: number;
  type: 'initial' | 'swap' | 'scale' | 'eliminate';
  notation: string;
  explanation: string;
  matrix: number[][];
  exactMatrix: Rational[][] | null;
}

export interface RowReductionResult {
  ref: number[][];
  rref: number[][];
  exactRef: Rational[][] | null;
  exactRref: Rational[][] | null;
  isExact: boolean;
  isIllConditioned: boolean;
  pivotRatioMin: number | null;
  steps: RowOperationStep[];
  pivotCols: number[];
  pivotPositions: [number, number][];
  rank: number;
  nullity: number;
  rowSwaps: number;
  scaleProduct: number;
  exactScaleProduct: Rational | null;
}

/**
 * Performs Gaussian elimination (REF) and Gauss-Jordan elimination (RREF) with partial pivoting,
 * using scale-relative tolerances in floating point and exact nonzero pivot checks in Rational mode.
 */
export function rowReduce(
  A: number[][],
  options?: {
    exactA?: Rational[][] | null;
    stopAtRef?: boolean;
    partialPivot?: boolean;
    maxVarCols?: number;
  }
): RowReductionResult {
  const { rows, cols } = getDimensions(A);
  const partialPivot = options?.partialPivot ?? true;
  const maxVarCols = options?.maxVarCols ?? cols;
  const M = cloneMatrix(A);
  let E: Rational[][] | null = options?.exactA
    ? cloneExactMatrix(options.exactA)
    : tryToExactMatrix(A);
  let isExact = E !== null;

  const scaleRef = matrixMaxAbs(A);
  const colScales = Array.from({ length: cols }, (_, c) => {
    let m = 0;
    for (let i = 0; i < rows; i++) m = Math.max(m, Math.abs(A[i]![c]!));
    return m;
  });
  const opFactor = Math.max(rows, cols) * Number.EPSILON;
  const colPivotTol = (c: number): number => {
    const cs = colScales[c] ?? scaleRef;
    return cs > 0 ? opFactor * 1e3 * cs : 0;
  };

  const steps: RowOperationStep[] = [
    {
      stepNumber: 0,
      type: 'initial',
      notation: 'Initial',
      explanation: 'Starting matrix before elementary row operations.',
      matrix: cloneMatrix(M),
      exactMatrix: E ? cloneExactMatrix(E) : null,
    },
  ];

  const pivotPositions: [number, number][] = [];
  const pivotCols: number[] = [];
  let rowSwaps = 0;
  let scaleProduct = 1;
  let exactScaleProduct: Rational | null = isExact ? R_ONE : null;
  let stepCounter = 1;
  let r = 0;
  let minPivotSeen = Infinity;
  let maxPivotSeen = 0;

  const dropExactIfHuge = () => {
    if (!E) return;
    for (const row of E) {
      for (const cell of row) {
        if (rationalExceedsPrecisionLimit(cell)) {
          E = null;
          isExact = false;
          exactScaleProduct = null;
          return;
        }
      }
    }
  };

  // Forward Elimination -> Row Echelon Form (REF)
  for (let c = 0; c < maxVarCols && r < rows; c++) {
    const cPivotTol = colPivotTol(c);
    let pivotRow = -1;
    if (partialPivot) {
      let maxAbs = E ? 0 : cPivotTol;
      for (let i = r; i < rows; i++) {
        if (E && isZeroR(E[i]![c]!)) continue;
        const val = Math.abs(M[i]![c]!);
        if (E ? (pivotRow === -1 || val > maxAbs) : val > maxAbs) {
          maxAbs = val;
          pivotRow = i;
        }
      }
    } else {
      for (let i = r; i < rows; i++) {
        const isNz = E ? !isZeroR(E[i]![c]!) : Math.abs(M[i]![c]!) > cPivotTol;
        if (isNz) {
          pivotRow = i;
          break;
        }
      }
    }

    if (pivotRow === -1) {
      continue;
    }

    if (pivotRow !== r) {
      [M[r], M[pivotRow]] = [M[pivotRow]!, M[r]!];
      if (E) {
        [E[r], E[pivotRow]] = [E[pivotRow]!, E[r]!];
      }
      rowSwaps++;
      steps.push({
        stepNumber: stepCounter++,
        type: 'swap',
        notation: `R${r + 1} ↔ R${pivotRow + 1}`,
        explanation: `Swap row ${r + 1} and row ${pivotRow + 1} to bring the largest pivot into position (${r + 1}, ${c + 1}).`,
        matrix: cloneMatrix(M),
        exactMatrix: E ? cloneExactMatrix(E) : null,
      });
    }

    const absPiv = Math.abs(M[r]![c]!);
    if (absPiv > 0) {
      minPivotSeen = Math.min(minPivotSeen, absPiv);
      maxPivotSeen = Math.max(maxPivotSeen, absPiv);
    }

    pivotPositions.push([r, c]);
    pivotCols.push(c);

    for (let i = r + 1; i < rows; i++) {
      const targetVal = M[i]![c]!;
      const pivotVal = M[r]![c]!;
      const isZero = E ? isZeroR(E[i]![c]!) : Math.abs(targetVal) <= cPivotTol;
      if (isZero) continue;

      const factor = targetVal / pivotVal;
      const exactFactor = E ? divR(E[i]![c]!, E[r]![c]!) : null;

      for (let j = c; j < cols; j++) {
        const oldVal = M[i]![j]!;
        const subTerm = factor * M[r]![j]!;
        const diff = oldVal - subTerm;
        const termScale = Math.max(Math.abs(oldVal), Math.abs(subTerm));
        M[i]![j] =
          termScale > 0 && Math.abs(diff) <= opFactor * 64 * termScale ? 0 : diff;
        if (E && exactFactor) {
          E[i]![j] = subR(E[i]![j]!, mulR(exactFactor, E[r]![j]!));
        }
      }
      if (E && exactFactor) {
        E[i]![c] = R_ZERO;
      }
      M[i]![c] = 0;
      dropExactIfHuge();

      const factorStr = exactFactor
        ? formatRational(exactFactor)
        : formatScalar(factor, { decimals: 4 });
      const signOp = factor >= 0 ? `- ${factorStr}` : `+ ${factorStr.replace(/^-/, '')}`;

      steps.push({
        stepNumber: stepCounter++,
        type: 'eliminate',
        notation: `R${i + 1} ← R${i + 1} ${signOp}·R${r + 1}`,
        explanation: `Eliminate entry in row ${i + 1}, column ${c + 1} using pivot row ${r + 1}.`,
        matrix: cloneMatrix(M),
        exactMatrix: E ? cloneExactMatrix(E) : null,
      });
    }

    r++;
  }

  const ref = cloneMatrix(M);
  const exactRef = E ? cloneExactMatrix(E) : null;

  if (!options?.stopAtRef) {
    for (let idx = pivotPositions.length - 1; idx >= 0; idx--) {
      const [pr, pc] = pivotPositions[idx]!;
      const pivotVal = M[pr]![pc]!;
      const exactPivot = E ? E[pr]![pc]! : null;

      const needsScale = exactPivot
        ? exactPivot.num !== 1n || exactPivot.den !== 1n
        : Math.abs(pivotVal - 1) > 1e-13;

      if (needsScale) {
        scaleProduct *= pivotVal;
        if (exactScaleProduct && exactPivot) {
          exactScaleProduct = mulR(exactScaleProduct, exactPivot);
        }
        for (let j = pc; j < cols; j++) {
          const scaled = M[pr]![j]! / pivotVal;
          M[pr]![j] = scaled === 0 ? 0 : scaled;
          if (E && exactPivot) {
            E[pr]![j] = divR(E[pr]![j]!, exactPivot);
          }
        }
        M[pr]![pc] = 1;
        if (E) E[pr]![pc] = R_ONE;
        dropExactIfHuge();

        const invStr = exactPivot
          ? formatRational(divR(R_ONE, exactPivot))
          : formatScalar(1 / pivotVal, { decimals: 4 });
        steps.push({
          stepNumber: stepCounter++,
          type: 'scale',
          notation: `R${pr + 1} ← (${invStr})·R${pr + 1}`,
          explanation: `Scale row ${pr + 1} so the leading entry in column ${pc + 1} becomes 1.`,
          matrix: cloneMatrix(M),
          exactMatrix: E ? cloneExactMatrix(E) : null,
        });
      }

      const colTolPc = colPivotTol(pc);
      for (let i = 0; i < pr; i++) {
        const aboveVal = M[i]![pc]!;
        const isZero = E ? isZeroR(E[i]![pc]!) : Math.abs(aboveVal) <= colTolPc;
        if (isZero) continue;

        const exactFactor = E ? E[i]![pc]! : null;
        for (let j = pc; j < cols; j++) {
          const oldVal = M[i]![j]!;
          const subTerm = aboveVal * M[pr]![j]!;
          const diff = oldVal - subTerm;
          const termScale = Math.max(Math.abs(oldVal), Math.abs(subTerm));
          M[i]![j] =
            termScale > 0 && Math.abs(diff) <= opFactor * 64 * termScale ? 0 : diff;
          if (E && exactFactor) {
            E[i]![j] = subR(E[i]![j]!, mulR(exactFactor, E[pr]![j]!));
          }
        }
        M[i]![pc] = 0;
        if (E) E[i]![pc] = R_ZERO;
        dropExactIfHuge();

        const factorStr = exactFactor
          ? formatRational(exactFactor)
          : formatScalar(aboveVal, { decimals: 4 });
        const signOp = aboveVal >= 0 ? `- ${factorStr}` : `+ ${factorStr.replace(/^-/, '')}`;

        steps.push({
          stepNumber: stepCounter++,
          type: 'eliminate',
          notation: `R${i + 1} ← R${i + 1} ${signOp}·R${pr + 1}`,
          explanation: `Clear entry above pivot (${pr + 1}, ${pc + 1}) in row ${i + 1}.`,
          matrix: cloneMatrix(M),
          exactMatrix: E ? cloneExactMatrix(E) : null,
        });
      }
    }
  }

  const rank = pivotPositions.length;
  const nullity = maxVarCols - rank;
  const pivotRatioMin =
    maxPivotSeen > 0 && Number.isFinite(minPivotSeen) ? minPivotSeen / maxPivotSeen : null;
  const isIllConditioned = pivotRatioMin !== null && pivotRatioMin < 1e-8;

  return {
    ref,
    rref: cloneMatrix(M),
    exactRef,
    exactRref: E ? cloneExactMatrix(E) : null,
    isExact,
    isIllConditioned,
    pivotRatioMin,
    steps,
    pivotCols,
    pivotPositions,
    rank,
    nullity,
    rowSwaps,
    scaleProduct,
    exactScaleProduct,
  };
}

export interface DeterminantResult {
  value: number;
  exact: Rational | null;
  isExact: boolean;
  formulaNote: string;
  error?: string;
}

export function computeDeterminant(
  A: number[][],
  exactA?: Rational[][] | null
): DeterminantResult {
  const shapeErr = validateMatrixShapeAndFinite(A);
  if (shapeErr) {
    return { value: NaN, exact: null, isExact: false, formulaNote: '', error: shapeErr };
  }

  const { rows, cols } = getDimensions(A);
  if (rows !== cols) {
    return {
      value: NaN,
      exact: null,
      isExact: false,
      formulaNote: '',
      error: `Determinant requires a square matrix (got ${rows}×${cols}).`,
    };
  }

  const E = exactA ?? tryToExactMatrix(A);

  if (rows === 1) {
    const val = A[0]![0]!;
    return {
      value: val,
      exact: E ? E[0]![0]! : null,
      isExact: E !== null,
      formulaNote: `det([a]) = a = ${E ? formatRational(E[0]![0]!) : formatScalar(val)}`,
    };
  }

  if (rows === 2) {
    const a = A[0]![0]!,
      b = A[0]![1]!,
      c = A[1]![0]!,
      d = A[1]![1]!;
    const val = a * d - b * c;
    let exact: Rational | null = null;
    if (E) {
      exact = subR(mulR(E[0]![0]!, E[1]![1]!), mulR(E[0]![1]!, E[1]![0]!));
    }
    const scale = Math.max(Math.abs(a * d), Math.abs(b * c));
    const cleanVal = exact
      ? Number(exact.num) / Number(exact.den)
      : scale > 0 && Math.abs(val) <= 1e-13 * scale
        ? 0
        : val;
    return {
      value: cleanVal,
      exact,
      isExact: exact !== null,
      formulaNote: `ad − bc = (${formatScalar(a)})(${formatScalar(d)}) − (${formatScalar(b)})(${formatScalar(c)})`,
    };
  }

  const rr = rowReduce(A, { exactA: E, stopAtRef: true, partialPivot: true });
  if (rr.rank < rows) {
    return {
      value: 0,
      exact: rr.isExact ? R_ZERO : null,
      isExact: rr.isExact,
      formulaNote: `Matrix has rank ${rr.rank} < ${rows} (zero pivot encountered during elimination), so det(A) = 0.`,
    };
  }

  const sign = rr.rowSwaps % 2 === 0 ? 1 : -1;
  let detNum = sign;
  let detExact: Rational | null = rr.isExact ? (sign === 1 ? R_ONE : negR(R_ONE)) : null;

  for (let i = 0; i < rows; i++) {
    detNum *= rr.ref[i]![i]!;
    if (detExact && rr.exactRef) {
      detExact = mulR(detExact, rr.exactRef[i]![i]!);
      if (rationalExceedsPrecisionLimit(detExact)) {
        detExact = null;
      }
    }
  }

  return {
    value: detExact ? Number(detExact.num) / Number(detExact.den) : detNum,
    exact: detExact,
    isExact: detExact !== null,
    formulaNote: `det(A) = (-1)^{${rr.rowSwaps} swaps} × ∏(REF diagonal pivots)`,
  };
}

export interface InverseResult {
  inverse: number[][] | null;
  exactInverse: Rational[][] | null;
  isExact: boolean;
  isSingular: boolean;
  isIllConditioned: boolean;
  determinant: number;
  maxResidualError: number | null;
  steps: RowOperationStep[];
  error?: string;
}

export function computeInverse(
  A: number[][],
  exactA?: Rational[][] | null
): InverseResult {
  const shapeErr = validateMatrixShapeAndFinite(A);
  if (shapeErr) {
    return {
      inverse: null,
      exactInverse: null,
      isExact: false,
      isSingular: true,
      isIllConditioned: false,
      determinant: NaN,
      maxResidualError: null,
      steps: [],
      error: shapeErr,
    };
  }

  const { rows, cols } = getDimensions(A);
  if (rows !== cols) {
    return {
      inverse: null,
      exactInverse: null,
      isExact: false,
      isSingular: true,
      isIllConditioned: false,
      determinant: NaN,
      maxResidualError: null,
      steps: [],
      error: `Only square matrices can be inverted (got ${rows}×${cols}).`,
    };
  }

  const detRes = computeDeterminant(A, exactA);
  const E = exactA ?? tryToExactMatrix(A);
  const augNumeric = A.map((row, i) => [...row, ...identityMatrix(rows)[i]!]);
  const augExact = E
    ? E.map((row, i) => [...row, ...exactIdentityMatrix(rows)[i]!])
    : null;

  const rr = rowReduce(augNumeric, {
    exactA: augExact,
    stopAtRef: false,
    partialPivot: true,
    maxVarCols: rows,
  });

  if (rr.rank < rows || detRes.value === 0) {
    return {
      inverse: null,
      exactInverse: null,
      isExact: rr.isExact,
      isSingular: true,
      isIllConditioned: false,
      determinant: 0,
      maxResidualError: null,
      steps: rr.steps,
      error: `Matrix is singular (rank ${rr.rank} < ${rows}, det(A) = 0). No inverse exists because the transformation collapses space onto a lower dimension.`,
    };
  }

  const inverse = rr.rref.map((row) => row.slice(rows));
  const exactInverse = rr.exactRref
    ? rr.exactRref.map((row) => row.slice(rows))
    : null;

  const prod = multiplyMatrices(A, inverse).numeric;
  let maxErr = 0;
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < rows; j++) {
      const target = i === j ? 1 : 0;
      maxErr = Math.max(maxErr, Math.abs(prod[i]![j]! - target));
    }
  }

  return {
    inverse,
    exactInverse,
    isExact: exactInverse !== null,
    isSingular: false,
    isIllConditioned: rr.isIllConditioned || maxErr > 1e-6,
    determinant: detRes.value,
    maxResidualError: maxErr,
    steps: rr.steps,
  };
}

export interface SubspaceAnalysisResult {
  rows: number;
  cols: number;
  rank: number;
  nullity: number;
  pivotCols: number[];
  freeCols: number[];
  colSpaceBasis: number[][];
  rowSpaceBasis: number[][];
  nullSpaceBasis: number[][];
  exactNullSpaceBasis: Rational[][] | null;
  isExact: boolean;
}

export function analyzeSubspaces(
  A: number[][],
  exactA?: Rational[][] | null
): SubspaceAnalysisResult {
  const { rows, cols } = getDimensions(A);
  const rr = rowReduce(A, { exactA, stopAtRef: false, partialPivot: true });
  const pivotSet = new Set(rr.pivotCols);
  const freeCols: number[] = [];
  for (let c = 0; c < cols; c++) {
    if (!pivotSet.has(c)) freeCols.push(c);
  }

  const colSpaceBasis = rr.pivotCols.map((pc) => A.map((row) => row[pc]!));

  const scaleRef = matrixMaxAbs(A);
  const dustTol = scaleRef > 0 ? 1e-12 * scaleRef : 0;
  const rowSpaceBasis = rr.rref
    .slice(0, rr.rank)
    .map((row) => row.map((v) => (Math.abs(v) <= dustTol ? 0 : v)));

  const nullSpaceBasis: number[][] = [];
  const exactNullSpaceBasis: Rational[][] | null = rr.exactRref ? [] : null;

  for (const fc of freeCols) {
    const vec = new Array<number>(cols).fill(0);
    const eVec = exactNullSpaceBasis ? new Array<Rational>(cols).fill(R_ZERO) : null;
    vec[fc] = 1;
    if (eVec) eVec[fc] = R_ONE;

    for (let rIdx = 0; rIdx < rr.pivotPositions.length; rIdx++) {
      const [pr, pc] = rr.pivotPositions[rIdx]!;
      const coeff = rr.rref[pr]![fc]!;
      vec[pc] = Math.abs(coeff) <= 1e-13 ? 0 : -coeff;
      if (eVec && rr.exactRref) {
        eVec[pc] = negR(rr.exactRref[pr]![fc]!);
      }
    }
    nullSpaceBasis.push(vec);
    if (exactNullSpaceBasis && eVec) {
      exactNullSpaceBasis.push(eVec);
    }
  }

  return {
    rows,
    cols,
    rank: rr.rank,
    nullity: rr.nullity,
    pivotCols: rr.pivotCols,
    freeCols,
    colSpaceBasis,
    rowSpaceBasis,
    nullSpaceBasis,
    exactNullSpaceBasis,
    isExact: rr.isExact,
  };
}

export function matrixVectorMultiply(A: number[][], x: number[]): number[] {
  return A.map((row) => row.reduce((acc, v, j) => acc + v * (x[j] ?? 0), 0));
}

export function l2Norm(v: number[]): number {
  let maxAbs = 0;
  for (const val of v) maxAbs = Math.max(maxAbs, Math.abs(val));
  if (maxAbs === 0) return 0;
  let sumSq = 0;
  for (const val of v) {
    const s = val / maxAbs;
    sumSq += s * s;
  }
  return maxAbs * Math.sqrt(sumSq);
}

export function lInfNorm(v: number[]): number {
  return v.reduce((acc, val) => Math.max(acc, Math.abs(val)), 0);
}
