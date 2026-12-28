import React, { useMemo } from 'react';
import { ArrowRight, CheckCircle2, Info, XCircle } from 'lucide-react';
import type { NumberDisplayMode, WorkspaceProject } from '../types/agrimatrix';
import { SOLVER_PRESETS } from '../data/presets';
import { solveGeneralLeastSquares } from '../engine/orthogonality';
import { formatRational, formatScalar, parseNumberOrFraction } from '../engine/rational';
import { parseSystemInputs, solveLinearSystem } from '../engine/solver';
import { Badge } from '../components/ui/Badge';
import { MatrixGridInput } from '../components/ui/MatrixGridInput';
import { MatrixView } from '../components/ui/MatrixView';
import { ModuleHeader } from '../components/ui/ModuleHeader';
import { PanelCard } from '../components/ui/PanelCard';

interface LinearSolverModuleProps {
  state: WorkspaceProject['linearSolver'];
  displayMode: NumberDisplayMode;
  onChange: (next: WorkspaceProject['linearSolver']) => void;
  onSendToLeastSquares?: () => void;
}

export const LinearSolverModule: React.FC<LinearSolverModuleProps> = ({
  state,
  displayMode,
  onChange,
  onSendToLeastSquares,
}) => {
  const numEquations = state.matrixA.length;

  const parsed = useMemo(
    () => parseSystemInputs(state.matrixA, state.vectorB),
    [state.matrixA, state.vectorB]
  );

  const errorCellsA = useMemo(() => {
    const cells: { row: number; col: number; message: string }[] = [];
    state.matrixA.forEach((row, r) =>
      row.forEach((cell, c) => {
        const p = parseNumberOrFraction(cell);
        if (p.error || !Number.isFinite(p.value)) {
          cells.push({ row: r, col: c, message: p.error ?? 'Invalid number' });
        }
      })
    );
    return cells;
  }, [state.matrixA]);

  const errorRowsB = useMemo(() => {
    const bad = new Set<number>();
    for (let i = 0; i < numEquations; i++) {
      const p = parseNumberOrFraction(state.vectorB[i] ?? '');
      if (p.error || !Number.isFinite(p.value)) bad.add(i);
    }
    return bad;
  }, [numEquations, state.vectorB]);

  const solution = useMemo(() => {
    if (parsed.errors.length > 0) return null;
    return solveLinearSystem(parsed.A, parsed.b, {
      method: state.method,
      exactAug: parsed.exactAug,
    });
  }, [parsed, state.method]);

  const inconsistentLeastSquares = useMemo(() => {
    if (!solution || solution.status !== 'inconsistent' || parsed.A.length === 0) return null;
    const res = solveGeneralLeastSquares(parsed.A, parsed.b);
    if (res.error) return null;
    return res;
  }, [solution, parsed.A, parsed.b]);

  const handleResizeMatrixA = (nextA: string[][]) => {
    const newRows = nextA.length;
    const nextB = Array.from({ length: newRows }, (_, i) => state.vectorB[i] ?? '0');
    onChange({ ...state, matrixA: nextA, vectorB: nextB });
  };

  const handlePreset = (idx: number) => {
    const p = SOLVER_PRESETS[idx];
    if (!p) return;
    onChange({
      ...state,
      matrixA: p.A.map((r) => [...r]),
      vectorB: [...p.b],
    });
  };

  return (
    <div className="space-y-4">
      <ModuleHeader
        category="LAE Module 2 · Systems of Equations"
        title={
          <>
            Linear Equation Solver (<code className="font-mono">Ax = b</code>)
          </>
        }
        subtitle="Gaussian elimination with partial pivoting, Gauss-Jordan RREF, solution classification, and parametric null-space working."
        actions={
          <>
            <select
              aria-label="Load linear system preset"
              value=""
              onChange={(e) => e.target.value !== '' && handlePreset(Number(e.target.value))}
              className="ag-input h-[30px] px-2.5 text-xs"
            >
              <option value="" disabled>
                Load Worked Example...
              </option>
              {SOLVER_PRESETS.map((p, idx) => (
                <option key={p.name} value={idx}>
                  {p.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Elimination method"
              value={state.method}
              onChange={(e) =>
                onChange({ ...state, method: e.target.value as 'gaussian' | 'gauss-jordan' })
              }
              className="ag-input h-[30px] px-2.5 text-xs"
            >
              <option value="gauss-jordan">Gauss-Jordan (Full RREF)</option>
              <option value="gaussian">Gaussian Elimination (REF)</option>
            </select>
          </>
        }
      />

      <PanelCard
        title="Augmented System [A | b]"
        subtitle="Resize equations (rows) or unknowns (columns) independently. Supports decimals and p/q fractions."
      >
        <div className="flex flex-wrap items-start gap-6">
          <MatrixGridInput
            title="Coefficient Matrix A"
            matrix={state.matrixA}
            onChange={handleResizeMatrixA}
            errorCells={errorCellsA}
          />
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[var(--text-primary)]">RHS Vector b</span>
              <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                {numEquations}×1
              </span>
            </div>
            <div className="inline-grid gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-2">
              {Array.from({ length: numEquations }, (_, i) => (
                <input
                  key={i}
                  type="text"
                  value={state.vectorB[i] ?? '0'}
                  onChange={(e) => {
                    const nextB = Array.from({ length: numEquations }, (__, idx) =>
                      idx === i ? e.target.value : state.vectorB[idx] ?? '0'
                    );
                    onChange({ ...state, vectorB: nextB });
                  }}
                  aria-label={`RHS b row ${i + 1}`}
                  className={`ag-input w-20 px-1.5 py-1 text-center font-mono text-xs tabular-nums ${
                    errorRowsB.has(i) ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]' : ''
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        {parsed.errors.length > 0 && (
          <div
            role="alert"
            className="mt-3 rounded-md border border-[var(--status-err)]/40 bg-[var(--status-err-bg)] px-3 py-2 text-xs text-[var(--status-err)]"
          >
            {parsed.errors.join(' · ')}
          </div>
        )}
      </PanelCard>

      {solution && (
        <>
          <PanelCard
            title="Solution Classification & Result"
            actions={
              <div className="flex flex-wrap items-center gap-1.5">
                {solution.status === 'unique' && (
                  <Badge tone="ok">
                    <CheckCircle2 className="h-3 w-3" /> Unique Solution
                  </Badge>
                )}
                {solution.status === 'infinite' && (
                  <Badge tone="lime">
                    <Info className="h-3 w-3" /> Infinitely Many Solutions ({solution.freeCols.length}{' '}
                    Free)
                  </Badge>
                )}
                {solution.status === 'inconsistent' && (
                  <Badge tone="err">
                    <XCircle className="h-3 w-3" /> Inconsistent (No Solution)
                  </Badge>
                )}
                <Badge tone={solution.isExact ? 'ok' : 'neutral'}>
                  {solution.isExact ? 'Exact Rational' : '≈ Numerical'}
                </Badge>
              </div>
            }
          >
            <p className="mb-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              {solution.explanation}
            </p>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3.5">
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  {solution.status === 'inconsistent'
                    ? 'Rank Diagnostics'
                    : solution.status === 'unique'
                      ? 'Exact / Verified Solution Vector x'
                      : 'Parametric Solution Family'}
                </div>

                {solution.status === 'inconsistent' ? (
                  <div className="space-y-2.5 text-xs">
                    <div className="font-mono text-[var(--text-secondary)]">
                      rank(A) = {solution.rankA} &lt; rank([A|b]) = {solution.rankAugmented}
                    </div>
                    {inconsistentLeastSquares && (
                      <div className="space-y-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5 font-mono text-[11px]">
                        <div className="font-sans font-semibold text-[var(--text-primary)]">
                          Closest SVD Pseudoinverse Least Squares x̂ (V Σ⁺ Uᵀ b):
                        </div>
                        <div className="text-[var(--brand-forest)]">
                          x̂ = [
                          {inconsistentLeastSquares.xHat
                            .map((v) => formatScalar(v, { decimals: 4 }))
                            .join(', ')}
                          ]ᵀ
                        </div>
                        <div className="text-[var(--text-muted)]">
                          Minimum residual ‖Ax̂ − b‖₂ ={' '}
                          {inconsistentLeastSquares.residualNorm.toExponential(3)} · Orthogonal check{' '}
                          ‖Aᵀ(Ax̂ − b)‖₂ ={' '}
                          {inconsistentLeastSquares.normalOrthogonalityNorm.toExponential(2)}
                        </div>
                        {inconsistentLeastSquares.isRankDeficient && (
                          <div className="font-sans text-[11px] text-[var(--status-warn)]">
                            Note: A is rank-deficient (rank {inconsistentLeastSquares.rank} &lt;{' '}
                            {solution.numVariables}); x̂ shown is the unique minimum-norm pseudoinverse
                            solution.
                          </div>
                        )}
                        {inconsistentLeastSquares.isIllConditioned && (
                          <div className="font-sans text-[11px] text-[var(--status-warn)]">
                            Warning: System is ill-conditioned (κ ≈{' '}
                            {inconsistentLeastSquares.conditionNumber.toExponential(2)}).
                          </div>
                        )}
                      </div>
                    )}
                    {onSendToLeastSquares && (
                      <button
                        type="button"
                        onClick={onSendToLeastSquares}
                        className="ag-btn ag-btn-primary"
                      >
                        Open Least Squares Curve Studio <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {solution.parametricExpression.map((line, i) => (
                      <div
                        key={i}
                        className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
                      >
                        {line}
                      </div>
                    ))}
                    {solution.residualNorm !== null && (
                      <div className="pt-1 font-mono text-[11px] text-[var(--status-ok)]">
                        Verification residual ‖Ax − b‖₂ = {solution.residualNorm.toExponential(2)}
                      </div>
                    )}
                    {solution.isIllConditioned && (
                      <div className="rounded border border-[var(--status-warn)]/35 bg-[var(--status-warn-bg)] px-2 py-1 text-[11px] text-[var(--status-warn)]">
                        System is numerically ill-conditioned (small pivot ratio). Double-check
                        sensitivity when entries use floating-point decimals.
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3.5">
                <MatrixView
                  label="Reduced Row Echelon Form [R | d]"
                  matrix={solution.rrefAugmented}
                  exactMatrix={solution.exactRrefAugmented}
                  displayMode={displayMode}
                  highlightCols={solution.pivotCols}
                />
                {solution.particularSolution && (
                  <div className="mt-2 font-mono text-[11px] text-[var(--text-muted)]">
                    xₚ = [
                    {solution.particularSolution
                      .map((v, i) =>
                        solution.exactParticular && displayMode !== 'decimal'
                          ? formatRational(solution.exactParticular[i]!)
                          : formatScalar(v, { decimals: 4 })
                      )
                      .join(', ')}
                    ]ᵀ
                  </div>
                )}
              </div>
            </div>
          </PanelCard>

          <PanelCard
            title="Step-by-Step Elimination Working"
            subtitle={`${solution.steps.length - 1} elementary row operation(s) recorded (${state.method === 'gaussian' ? 'REF forward elimination' : 'Gauss-Jordan RREF'})`}
          >
            <div className="divide-y divide-[var(--border-hairline)] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
              {solution.steps.map((step) => (
                <div
                  key={step.stepNumber}
                  className="flex flex-col gap-2.5 p-3 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[var(--brand-forest)]">
                        Step {step.stepNumber}: {step.notation}
                      </span>
                      <Badge tone="neutral">{step.type}</Badge>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)]">{step.explanation}</p>
                  </div>
                  <div className="shrink-0">
                    <MatrixView
                      matrix={step.matrix}
                      exactMatrix={step.exactMatrix}
                      displayMode={displayMode}
                      compact
                      showCopy={false}
                    />
                  </div>
                </div>
              ))}
            </div>
          </PanelCard>
        </>
      )}
    </div>
  );
};
