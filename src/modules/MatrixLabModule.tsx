import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, CheckCircle2, Download } from 'lucide-react';
import type { NumberDisplayMode, Rational, WorkspaceProject } from '../types/agrimatrix';
import { MATRIX_PRESETS } from '../data/presets';
import {
  addMatrices,
  analyzeSubspaces,
  computeDeterminant,
  computeInverse,
  multiplyMatrices,
  parseStringMatrix,
  rowReduce,
  scaleMatrix,
  subtractMatrices,
  traceMatrix,
  transposeMatrix,
} from '../engine/matrix';
import { formatRational, formatScalar, parseNumberOrFraction } from '../engine/rational';
import { solveLinearSystem } from '../engine/solver';
import { downloadTextFile } from '../utils/storage';
import { Badge } from '../components/ui/Badge';
import { MatrixGridInput } from '../components/ui/MatrixGridInput';
import { MatrixView } from '../components/ui/MatrixView';
import { ModuleHeader } from '../components/ui/ModuleHeader';
import { PanelCard } from '../components/ui/PanelCard';
import { TelemetryStrip } from '../components/ui/TelemetryStrip';

interface MatrixLabModuleProps {
  state: WorkspaceProject['matrixLab'];
  displayMode: NumberDisplayMode;
  onChange: (next: WorkspaceProject['matrixLab']) => void;
}

type MatrixOpTab = 'binary' | 'rref' | 'inverse' | 'subspaces';

export const MatrixLabModule: React.FC<MatrixLabModuleProps> = ({
  state,
  displayMode,
  onChange,
}) => {
  const [activeTab, setActiveTab] = useState<MatrixOpTab>('binary');
  const [binaryOp, setBinaryOp] = useState<'A+B' | 'A-B' | 'AB' | 'BA' | 'cA' | 'AT'>('AB');

  const parsedA = useMemo(() => parseStringMatrix(state.matrixA), [state.matrixA]);
  const parsedB = useMemo(() => parseStringMatrix(state.matrixB), [state.matrixB]);
  const parsedScalar = useMemo(() => parseNumberOrFraction(state.scalar), [state.scalar]);

  const hasAErr = parsedA.errors.length > 0;
  const hasBErr = parsedB.errors.length > 0;
  const hasScalarErr = Boolean(parsedScalar.error);
  const hasParseErrors = hasAErr || hasBErr || hasScalarErr;

  const detA = useMemo(() => computeDeterminant(parsedA.numeric, parsedA.exact), [parsedA]);
  const trA = useMemo(() => traceMatrix(parsedA.numeric, parsedA.exact), [parsedA]);
  const rrA = useMemo(() => rowReduce(parsedA.numeric, { exactA: parsedA.exact }), [parsedA]);
  const invA = useMemo(() => computeInverse(parsedA.numeric, parsedA.exact), [parsedA]);
  const subA = useMemo(() => analyzeSubspaces(parsedA.numeric, parsedA.exact), [parsedA]);

  const binaryResult = useMemo((): {
    numeric: number[][];
    exact: Rational[][] | null;
    error?: string;
  } => {
    switch (binaryOp) {
      case 'A+B':
        return addMatrices(parsedA.numeric, parsedB.numeric, parsedA.exact, parsedB.exact);
      case 'A-B':
        return subtractMatrices(parsedA.numeric, parsedB.numeric, parsedA.exact, parsedB.exact);
      case 'AB':
        return multiplyMatrices(parsedA.numeric, parsedB.numeric, parsedA.exact, parsedB.exact);
      case 'BA':
        return multiplyMatrices(parsedB.numeric, parsedA.numeric, parsedB.exact, parsedA.exact);
      case 'cA':
        return scaleMatrix(
          parsedA.numeric,
          Number.isFinite(parsedScalar.value) ? parsedScalar.value : 1,
          parsedA.exact,
          parsedScalar.rational
        );
      case 'AT':
        return transposeMatrix(parsedA.numeric, parsedA.exact);
    }
  }, [binaryOp, parsedA, parsedB, parsedScalar]);

  const spanCheck = useMemo(() => {
    const rowsA = parsedA.numeric.length;
    const vecNums: number[] = [];
    let valid = true;
    for (let i = 0; i < rowsA; i++) {
      const p = parseNumberOrFraction(state.vectorV[i] ?? '0');
      if (p.error) valid = false;
      vecNums.push(Number.isFinite(p.value) ? p.value : 0);
    }
    if (!valid || rowsA === 0) return null;
    return solveLinearSystem(parsedA.numeric, vecNums);
  }, [parsedA.numeric, state.vectorV]);

  const handleSwapAB = () => {
    onChange({
      ...state,
      matrixA: state.matrixB.map((r) => [...r]),
      matrixB: state.matrixA.map((r) => [...r]),
    });
  };

  const handleLoadPreset = (idx: number) => {
    const p = MATRIX_PRESETS[idx];
    if (!p) return;
    onChange({
      ...state,
      matrixA: p.A.map((r) => [...r]),
      matrixB: p.B.map((r) => [...r]),
      scalar: p.scalar,
    });
  };

  const handleExportJSON = () => {
    downloadTextFile(
      'agrimatrix-matrix-lab.json',
      JSON.stringify(
        {
          matrixA: parsedA.numeric,
          matrixB: parsedB.numeric,
          determinantA: detA.value,
          traceA: trA.numeric,
          rankA: subA.rank,
          nullityA: subA.nullity,
          rrefA: rrA.rref,
          inverseA: invA.inverse,
        },
        null,
        2
      ),
      'application/json'
    );
  };

  return (
    <div className="space-y-4">
      <ModuleHeader
        category="LAE Modules 1, 3, 4 · Matrix Algebra & Subspaces"
        title="Matrix Laboratory (Exact Rational + IEEE-754 Engine)"
        subtitle="Enter integers, decimals, or fractions like 1/3. Exact mode preserves rational arithmetic automatically."
        actions={
          <>
            <select
              aria-label="Load matrix preset"
              value=""
              onChange={(e) => e.target.value !== '' && handleLoadPreset(Number(e.target.value))}
              className="ag-input h-[30px] px-2.5 text-xs"
            >
              <option value="" disabled>
                Load Matrix Preset...
              </option>
              {MATRIX_PRESETS.map((p, idx) => (
                <option key={p.name} value={idx}>
                  {p.name}
                </option>
              ))}
            </select>
            <button type="button" onClick={handleSwapAB} className="ag-btn ag-btn-secondary">
              <ArrowLeftRight className="h-3.5 w-3.5" /> Swap A ↔ B
            </button>
            <button
              type="button"
              onClick={handleExportJSON}
              disabled={hasAErr || hasBErr}
              className="ag-btn ag-btn-primary"
            >
              <Download className="h-3.5 w-3.5" /> Export JSON
            </button>
          </>
        }
      />

      {/* Input Matrices A and B */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <PanelCard
          title="Matrix A (Primary)"
          subtitle="Used for unary invariants (det, inverse, RREF, rank, subspaces) and A ⊕ B"
          className="lg:col-span-6"
        >
          <MatrixGridInput
            title="A"
            matrix={state.matrixA}
            onChange={(next) => onChange({ ...state, matrixA: next })}
            errorCells={parsedA.errors}
          />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
              <span>Scalar c =</span>
              <input
                type="text"
                value={state.scalar}
                onChange={(e) => onChange({ ...state, scalar: e.target.value })}
                className={`ag-input w-20 px-2 py-1 text-center font-mono text-xs ${
                  parsedScalar.error ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]' : ''
                }`}
              />
            </label>
            {parsedA.isExact ? (
              <Badge tone="ok">Exact Rational Inputs</Badge>
            ) : (
              <Badge tone="neutral">Numerical Float Inputs</Badge>
            )}
          </div>
        </PanelCard>

        <PanelCard
          title="Matrix B (Secondary)"
          subtitle="Used for binary operations A+B, A−B, A×B, and B×A"
          className="lg:col-span-6"
        >
          <MatrixGridInput
            title="B"
            matrix={state.matrixB}
            onChange={(next) => onChange({ ...state, matrixB: next })}
            errorCells={parsedB.errors}
          />
        </PanelCard>
      </div>

      {/* Unified Invariants Telemetry Strip */}
      <TelemetryStrip
        cols={5}
        metrics={[
          {
            label: 'Determinant det(A)',
            value: hasAErr
              ? 'Invalid'
              : detA.error
                ? 'N/A'
                : detA.exact && displayMode !== 'decimal'
                  ? formatRational(detA.exact)
                  : formatScalar(detA.value, { decimals: 4 }),
            detail: hasAErr
              ? 'Fix invalid cell(s) in A'
              : detA.error
                ? 'Requires square n×n'
                : detA.value === 0
                  ? 'Singular'
                  : 'Invertible',
          },
          {
            label: 'Trace tr(A)',
            value: hasAErr
              ? 'Invalid'
              : trA.error
                ? 'N/A'
                : trA.exact && displayMode !== 'decimal'
                  ? formatRational(trA.exact)
                  : formatScalar(trA.numeric, { decimals: 4 }),
            detail: hasAErr ? 'Fix invalid cell(s) in A' : 'Sum of main diagonal',
          },
          {
            label: 'Rank(A)',
            value: hasAErr ? 'Invalid' : subA.rank,
            accent: 'forest',
            detail: 'Pivot columns',
          },
          {
            label: 'Nullity(A)',
            value: hasAErr ? 'Invalid' : subA.nullity,
            detail: hasAErr
              ? 'Fix invalid cell(s) in A'
              : `Rank + Nullity = ${subA.rank + subA.nullity} = cols`,
          },
          {
            label: 'Invertibility',
            value: hasAErr ? (
              <Badge tone="err">Invalid Input</Badge>
            ) : invA.isSingular ? (
              <Badge tone="warn">No Inverse</Badge>
            ) : invA.isIllConditioned ? (
              <Badge tone="warn">Ill-Conditioned A⁻¹</Badge>
            ) : (
              <Badge tone="ok">
                <CheckCircle2 className="h-3 w-3" /> A⁻¹ Exists
              </Badge>
            ),
            detail: hasAErr
              ? 'Fix invalid cell(s) in A'
              : invA.maxResidualError !== null
                ? `‖AA⁻¹−I‖ = ${invA.maxResidualError.toExponential(1)}`
                : 'Non-square or det = 0',
          },
        ]}
      />

      {hasParseErrors && (
        <div
          role="alert"
          className="rounded-lg border border-[var(--status-err)]/40 bg-[var(--status-err-bg)] px-4 py-2.5 text-xs text-[var(--status-err)]"
        >
          Invalid cell entry detected (highlighted in red). Enter a finite decimal or integer fraction like{' '}
          <code className="font-mono">-3/4</code>.
        </div>
      )}

      <PanelCard
        title="Matrix Operations & Decomposition Inspector"
        actions={
          <div className="ag-tabs" role="tablist">
            {(
              [
                ['binary', 'Algebra (A±B, AB, cA, Aᵀ)'],
                ['rref', 'REF / RREF & Row Steps'],
                ['inverse', 'Matrix Inverse A⁻¹'],
                ['subspaces', 'Vector Spaces & Span'],
              ] as [MatrixOpTab, string][]
            ).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeTab === id}
                onClick={() => setActiveTab(id)}
                className={`ag-tab ${activeTab === id ? 'ag-tab-active' : ''}`}
              >
                {lbl}
              </button>
            ))}
          </div>
        }
      >
        {activeTab === 'binary' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['A+B', 'A + B'],
                  ['A-B', 'A − B'],
                  ['AB', 'A × B'],
                  ['BA', 'B × A'],
                  ['cA', 'c · A'],
                  ['AT', 'Aᵀ (Transpose)'],
                ] as [typeof binaryOp, string][]
              ).map(([op, label]) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => setBinaryOp(op)}
                  className={`ag-btn font-mono font-semibold ${
                    binaryOp === op
                      ? '!border-[var(--accent-lime)] !bg-[var(--accent-lime-soft)] !text-[var(--accent-lime)]'
                      : 'ag-btn-secondary'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {hasAErr ||
            (binaryOp !== 'AT' && binaryOp !== 'cA' && hasBErr) ||
            (binaryOp === 'cA' && hasScalarErr) ? (
              <div className="rounded-md border border-[var(--status-err)]/40 bg-[var(--status-err-bg)] p-3 text-xs text-[var(--status-err)]">
                Cannot compute <code className="font-mono">{binaryOp}</code> while an operand
                contains invalid entries.
              </div>
            ) : binaryResult.error ? (
              <div className="rounded-md border border-[var(--status-warn)]/40 bg-[var(--status-warn-bg)] p-3 text-xs text-[var(--status-warn)]">
                {binaryResult.error}
              </div>
            ) : (
              <MatrixView
                label={`Result: ${binaryOp}`}
                matrix={binaryResult.numeric}
                exactMatrix={binaryResult.exact}
                displayMode={displayMode}
              />
            )}
          </div>
        )}

        {activeTab === 'rref' &&
          (hasAErr ? (
            <div className="rounded-md border border-[var(--status-err)]/40 bg-[var(--status-err-bg)] p-3 text-xs text-[var(--status-err)]">
              Fix invalid entries in Matrix A to compute REF / RREF and elimination steps.
            </div>
          ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-6">
              <MatrixView
                label="Row Echelon Form (REF)"
                matrix={rrA.ref}
                exactMatrix={rrA.exactRef}
                displayMode={displayMode}
              />
              <MatrixView
                label="Reduced Row Echelon Form (RREF)"
                matrix={rrA.rref}
                exactMatrix={rrA.exactRref}
                displayMode={displayMode}
                highlightCols={rrA.pivotCols}
              />
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-3">
              <h3 className="mb-2.5 text-xs font-semibold text-[var(--text-primary)]">
                Elementary Row Operations ({rrA.steps.length - 1} steps)
              </h3>
              <div className="divide-y divide-[var(--border-hairline)] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
                {rrA.steps.map((st) => (
                  <div
                    key={st.stepNumber}
                    className="flex flex-col gap-2.5 p-3 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[var(--brand-forest)]">
                          Step {st.stepNumber}: {st.notation}
                        </span>
                        <Badge tone="neutral">{st.type}</Badge>
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)]">{st.explanation}</p>
                    </div>
                    <div className="shrink-0">
                      <MatrixView
                        matrix={st.matrix}
                        exactMatrix={st.exactMatrix}
                        displayMode={displayMode}
                        compact
                        showCopy={false}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          ))}

        {activeTab === 'inverse' && (
          <div className="space-y-4">
            {hasAErr ? (
              <div className="rounded-md border border-[var(--status-err)]/40 bg-[var(--status-err-bg)] p-3 text-xs text-[var(--status-err)]">
                Fix invalid entries in Matrix A to compute A⁻¹.
              </div>
            ) : invA.error || !invA.inverse ? (
              <div className="rounded-md border border-[var(--status-err)]/40 bg-[var(--status-err-bg)] p-3 text-xs text-[var(--status-err)]">
                {invA.error ?? 'Matrix is not invertible.'}
              </div>
            ) : (
              <div className="flex flex-wrap items-start gap-6">
                <MatrixView
                  label="Inverse A⁻¹"
                  matrix={invA.inverse}
                  exactMatrix={invA.exactInverse}
                  displayMode={displayMode}
                />
                <div className="space-y-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 text-xs">
                  <div className="font-semibold text-[var(--text-primary)]">
                    Gauss-Jordan Verification
                  </div>
                  <div className="text-[var(--text-secondary)]">
                    Computed by reducing <code className="font-mono">[A | I] → [I | A⁻¹]</code>.
                  </div>
                  <div className="font-mono text-[11px] text-[var(--status-ok)]">
                    max |A·A⁻¹ − I| = {invA.maxResidualError?.toExponential(3)}
                  </div>
                  {invA.isIllConditioned && (
                    <div className="pt-1 text-[11px] text-[var(--status-warn)]">
                      Warning: Matrix A is numerically ill-conditioned (small pivot ratio{' '}
                      {rrA.pivotRatioMin !== null ? rrA.pivotRatioMin.toExponential(1) : 'tiny'}).
                      Rounding noise amplifies strongly.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'subspaces' &&
          (hasAErr ? (
            <div className="rounded-md border border-[var(--status-err)]/40 bg-[var(--status-err-bg)] p-3 text-xs text-[var(--status-err)]">
              Fix invalid entries in Matrix A to compute fundamental subspaces.
            </div>
          ) : (
          <div className="space-y-4">
            <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 text-xs">
              <strong>Rank–Nullity Theorem:</strong>{' '}
              <span className="font-mono">
                rank(A) + nullity(A) = {subA.rank} + {subA.nullity} = {subA.cols} columns
              </span>
              . Pivot columns (1-indexed):{' '}
              <span className="font-mono">
                {subA.pivotCols.length > 0 ? subA.pivotCols.map((c) => c + 1).join(', ') : 'None'}
              </span>
              .
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="space-y-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3">
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Column Space Col(A) · dim = {subA.rank}
                </div>
                {subA.colSpaceBasis.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">{'{ 0 } (Zero subspace)'}</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {subA.colSpaceBasis.map((vec, i) => (
                      <MatrixView
                        key={i}
                        label={`c${i + 1}`}
                        matrix={vec.map((v) => [v])}
                        displayMode={displayMode}
                        compact
                        showCopy={false}
                      />
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3">
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Row Space Row(A) · dim = {subA.rank}
                </div>
                {subA.rowSpaceBasis.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">{'{ 0 }'}</p>
                ) : (
                  <div className="space-y-1.5">
                    {subA.rowSpaceBasis.map((row, i) => (
                      <div key={i} className="font-mono text-xs text-[var(--text-secondary)]">
                        r{i + 1} = [{row.map((v) => formatScalar(v, { decimals: 3 })).join(', ')}]
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3">
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Null Space Null(A) · dim = {subA.nullity}
                </div>
                {subA.nullSpaceBasis.length === 0 ? (
                  <p className="text-xs text-[var(--status-ok)]">
                    {'{ 0 } — Columns of A are linearly independent!'}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {subA.nullSpaceBasis.map((vec, i) => (
                      <MatrixView
                        key={i}
                        label={`n${i + 1}`}
                        matrix={vec.map((v) => [v])}
                        exactMatrix={
                          subA.exactNullSpaceBasis
                            ? subA.exactNullSpaceBasis[i]!.map((v) => [v])
                            : null
                        }
                        displayMode={displayMode}
                        compact
                        showCopy={false}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3">
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Span Membership Test: Is target vector v in Col(A) = span(columns of A)?
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-[var(--text-secondary)]">v = [</span>
                {Array.from({ length: parsedA.numeric.length }, (_, i) => {
                  const valStr = state.vectorV[i] ?? '0';
                  const vParsed = parseNumberOrFraction(valStr);
                  const vBad = Boolean(vParsed.error) || !Number.isFinite(vParsed.value);
                  return (
                    <input
                      key={i}
                      type="text"
                      value={valStr}
                      onChange={(e) => {
                        const nextV = Array.from(
                          { length: parsedA.numeric.length },
                          (__, idx) => (idx === i ? e.target.value : state.vectorV[idx] ?? '0')
                        );
                        onChange({ ...state, vectorV: nextV });
                      }}
                      aria-label={`Target vector component ${i + 1}`}
                      className={`ag-input w-14 px-1.5 py-1 text-center font-mono text-xs ${
                        vBad ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]' : ''
                      }`}
                    />
                  );
                })}
                <span className="font-mono text-xs text-[var(--text-secondary)]">]ᵀ</span>
                {spanCheck ? (
                  <Badge tone={spanCheck.status === 'inconsistent' ? 'err' : 'ok'}>
                    {spanCheck.status === 'inconsistent'
                      ? 'v ∉ Col(A) (Not in Span)'
                      : 'v ∈ Col(A) (In Span!)'}
                  </Badge>
                ) : (
                  <Badge tone="err">Fix invalid entry in v</Badge>
                )}
              </div>
            </div>
          </div>
          ))}
      </PanelCard>
    </div>
  );
};
