import React, { useMemo, useState } from 'react';
import { Download, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { NumberDisplayMode, WorkspaceProject } from '../types/agrimatrix';
import { REGRESSION_PRESETS } from '../data/presets';
import {
  angleDegrees,
  dotProduct,
  fitPolynomialLeastSquares,
  projectOntoSubspace,
  runGramSchmidt,
} from '../engine/orthogonality';
import { l2Norm } from '../engine/matrix';
import { formatScalar, parseNumberOrFraction } from '../engine/rational';
import { downloadTextFile, toCSV } from '../utils/storage';
import { Badge } from '../components/ui/Badge';
import { MatrixView } from '../components/ui/MatrixView';
import { ModuleHeader } from '../components/ui/ModuleHeader';
import { PanelCard } from '../components/ui/PanelCard';

interface OrthogonalityModuleProps {
  state: WorkspaceProject['orthogonality'];
  displayMode: NumberDisplayMode;
  onChange: (next: WorkspaceProject['orthogonality']) => void;
  initialSubTab?: 'gs' | 'proj' | 'ls';
}

export const OrthogonalityLeastSquaresModule: React.FC<OrthogonalityModuleProps> = ({
  state,
  displayMode,
  onChange,
  initialSubTab = 'ls',
}) => {
  const [subTab, setSubTab] = useState<'gs' | 'proj' | 'ls'>(initialSubTab);
  const [predictX, setPredictX] = useState('7');
  const [pointDrafts, setPointDrafts] = useState<Record<string, string>>({});

  const invalidPointKeys = useMemo(() => {
    const bad = new Set<string>();
    for (const pt of state.regressionPoints) {
      const rx = pointDrafts[`${pt.id}-x`] ?? String(pt.x);
      const px = parseNumberOrFraction(rx);
      if (px.error || !Number.isFinite(px.value)) bad.add(`${pt.id}-x`);
      const ry = pointDrafts[`${pt.id}-y`] ?? String(pt.y);
      const py = parseNumberOrFraction(ry);
      if (py.error || !Number.isFinite(py.value)) bad.add(`${pt.id}-y`);
    }
    return bad;
  }, [state.regressionPoints, pointDrafts]);

  const hasRegInputErrors = invalidPointKeys.size > 0;

  const parsedVectors = useMemo(() => {
    const errors: string[] = [];
    const invalidVecKeys = new Set<string>();
    const vecs = state.vectors.map((v, vi) =>
      v.map((cell, ci) => {
        const p = parseNumberOrFraction(cell);
        if (p.error || !Number.isFinite(p.value)) {
          errors.push(`a${vi + 1}[${ci + 1}]: ${p.error ?? 'Invalid number'}`);
          invalidVecKeys.add(`v-${vi}-${ci}`);
          return 0;
        }
        return p.value;
      })
    );
    const targetB = state.projTargetB.map((cell, ci) => {
      const p = parseNumberOrFraction(cell);
      if (p.error || !Number.isFinite(p.value)) {
        errors.push(`b[${ci + 1}]: ${p.error ?? 'Invalid number'}`);
        invalidVecKeys.add(`b-${ci}`);
        return 0;
      }
      return p.value;
    });
    return { vecs, targetB, errors, invalidVecKeys };
  }, [state.vectors, state.projTargetB]);

  const hasVecErrors = parsedVectors.errors.length > 0;
  const gsResult = useMemo(
    () => (hasVecErrors ? null : runGramSchmidt(parsedVectors.vecs)),
    [hasVecErrors, parsedVectors.vecs]
  );
  const projResult = useMemo(
    () => (hasVecErrors ? null : projectOntoSubspace(parsedVectors.vecs, parsedVectors.targetB)),
    [hasVecErrors, parsedVectors.vecs, parsedVectors.targetB]
  );

  const lsResult = useMemo(
    () => fitPolynomialLeastSquares(state.regressionPoints, state.regressionDegree),
    [state.regressionPoints, state.regressionDegree]
  );

  const vecDim = state.vectors[0]?.length ?? 2;

  const resizeVectorDim = (newDim: number) => {
    const d = Math.max(2, Math.min(5, newDim));
    const nextVecs = state.vectors.map((v) =>
      Array.from({ length: d }, (_, i) => v[i] ?? '0')
    );
    const nextB = Array.from({ length: d }, (_, i) => state.projTargetB[i] ?? '0');
    onChange({ ...state, vectors: nextVecs, projTargetB: nextB });
  };

  const addVector = () => {
    if (state.vectors.length >= 4) return;
    const newVec = Array.from({ length: vecDim }, (_, i) => (i === state.vectors.length ? '1' : '0'));
    onChange({ ...state, vectors: [...state.vectors, newVec] });
  };

  const removeVector = (idx: number) => {
    if (state.vectors.length <= 1) return;
    onChange({ ...state, vectors: state.vectors.filter((_, i) => i !== idx) });
  };

  const loadRegPreset = (idx: number) => {
    const p = REGRESSION_PRESETS[idx];
    if (!p) return;
    setPointDrafts({});
    onChange({
      ...state,
      regressionPoints: p.points.map((pt) => ({ ...pt })),
      regressionDegree: p.degree,
      regressionPresetName: p.name,
    });
  };

  const exportRegressionCSV = () => {
    const csv = toCSV(
      ['Label', 'X', 'Actual_Y', 'Predicted_Y', 'Residual'],
      state.regressionPoints.map((pt, i) => [
        pt.label,
        pt.x,
        pt.y,
        lsResult.predictedY[i]?.toFixed(6) ?? '',
        lsResult.residuals[i]?.toFixed(6) ?? '',
      ])
    );
    downloadTextFile('agrimatrix-least-squares.csv', csv, 'text/csv;charset=utf-8');
  };

  const show2DProj =
    !hasVecErrors && vecDim === 2 && parsedVectors.vecs.length >= 1 && projResult !== null && !projResult.error;
  const proj2DGeometry = useMemo(() => {
    if (!show2DProj || !projResult) return null;
    const u = parsedVectors.vecs[0]!;
    const b = parsedVectors.targetB;
    const p = projResult.projection;
    const maxVal =
      Math.max(
        3,
        Math.abs(u[0]!),
        Math.abs(u[1]!),
        Math.abs(b[0]!),
        Math.abs(b[1]!),
        Math.abs(p[0] ?? 0),
        Math.abs(p[1] ?? 0)
      ) * 1.25;
    const size = 320;
    const toSvg = (wx: number, wy: number) => ({
      sx: size / 2 + (wx / maxVal) * (size * 0.42),
      sy: size / 2 - (wy / maxVal) * (size * 0.42),
    });
    return { u, b, p, maxVal, size, toSvg };
  }, [show2DProj, parsedVectors, projResult]);

  const regChart = useMemo(() => {
    const pts = state.regressionPoints;
    if (pts.length === 0) return null;
    let minX = Math.min(...pts.map((p) => p.x));
    let maxX = Math.max(...pts.map((p) => p.x));
    let minY = Math.min(...pts.map((p) => p.y));
    let maxY = Math.max(...pts.map((p) => p.y));
    if (Math.abs(maxX - minX) < 1e-6) {
      minX -= 1;
      maxX += 1;
    }
    if (Math.abs(maxY - minY) < 1e-6) {
      minY -= 1;
      maxY += 1;
    }
    const padX = (maxX - minX) * 0.14;
    const padY = (maxY - minY) * 0.18;
    minX -= padX;
    maxX += padX;
    minY -= padY;
    maxY += padY;

    const W = 540,
      H = 310,
      ml = 52,
      mr = 20,
      mt = 18,
      mb = 38;
    const toSvg = (x: number, y: number) => ({
      sx: ml + ((x - minX) / (maxX - minX)) * (W - ml - mr),
      sy: H - mb - ((y - minY) / (maxY - minY)) * (H - mt - mb),
    });

    const xTicks = Array.from({ length: 5 }, (_, i) => minX + (i / 4) * (maxX - minX));
    const yTicks = Array.from({ length: 5 }, (_, i) => minY + (i / 4) * (maxY - minY));

    const curvePts: string[] = [];
    if (!hasRegInputErrors && lsResult.isFullRank && lsResult.coefficients.length > 0) {
      for (let i = 0; i <= 60; i++) {
        const x = minX + (i / 60) * (maxX - minX);
        const y = lsResult.coefficients.reduce((s, c, k) => s + c * Math.pow(x, k), 0);
        const mapped = toSvg(x, y);
        curvePts.push(`${mapped.sx},${mapped.sy}`);
      }
    }

    return { W, H, ml, mr, mt, mb, minX, maxX, minY, maxY, xTicks, yTicks, toSvg, curvePts };
  }, [state.regressionPoints, lsResult, hasRegInputErrors]);

  const parsedPredictX = useMemo(() => parseNumberOrFraction(predictX), [predictX]);
  const predXValid = !parsedPredictX.error && Number.isFinite(parsedPredictX.value);
  const predYVal =
    !hasRegInputErrors && lsResult.isFullRank && predXValid
      ? lsResult.coefficients.reduce((s, c, k) => s + c * Math.pow(parsedPredictX.value, k), 0)
      : null;

  return (
    <div className="space-y-4">
      <ModuleHeader
        category="LAE Modules 7–9 · Orthogonality, Projections & Regression"
        title="Orthogonality, Projections &amp; Least Squares Studio"
        subtitle="Dot products, Modified Gram-Schmidt QR decomposition, subspace projections, and agricultural trial curve fitting."
        actions={
          <div className="ag-tabs" role="tablist">
            {(
              [
                ['ls', 'Least Squares Regression'],
                ['gs', 'Gram-Schmidt (A = QR)'],
                ['proj', 'Orthogonal Projections'],
              ] as [typeof subTab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={subTab === id}
                onClick={() => setSubTab(id)}
                className={`ag-tab ${subTab === id ? 'ag-tab-active' : ''}`}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />

      {subTab === 'ls' && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="min-w-0 space-y-4 xl:col-span-7">
            <PanelCard
              title="Scatter Plot, Fitted Regression Curve & Residual Errors"
              subtitle={lsResult.equationText || state.regressionPresetName}
              actions={
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Polynomial degree"
                    value={state.regressionDegree}
                    onChange={(e) =>
                      onChange({ ...state, regressionDegree: Number(e.target.value) })
                    }
                    className="ag-input h-[26px] px-2 text-xs"
                  >
                    <option value={1}>Linear (Degree 1)</option>
                    <option value={2}>Quadratic (Degree 2)</option>
                    <option value={3}>Cubic (Degree 3)</option>
                  </select>
                  <button
                    type="button"
                    onClick={exportRegressionCSV}
                    disabled={hasRegInputErrors || state.regressionPoints.length === 0}
                    className="ag-btn ag-btn-secondary ag-btn-sm"
                  >
                    <Download className="h-3.5 w-3.5" /> CSV
                  </button>
                </div>
              }
            >
              {hasRegInputErrors ? (
                <div
                  role="alert"
                  className="mb-3 rounded-md border border-[var(--status-err)]/40 bg-[var(--status-err-bg)] p-2.5 text-xs text-[var(--status-err)]"
                >
                  Invalid X or Y observation detected (highlighted in red). Enter valid decimals or
                  integer fractions before inspecting regression fit.
                </div>
              ) : (
                <>
                  {lsResult.error && (
                    <div className="mb-3 rounded-md border border-[var(--status-warn)]/40 bg-[var(--status-warn-bg)] p-2.5 text-xs text-[var(--status-warn)]">
                      {lsResult.error}
                    </div>
                  )}
                  {lsResult.isFullRank && lsResult.isIllConditioned && (
                    <div className="mb-3 rounded-md border border-[var(--status-warn)]/40 bg-[var(--status-warn-bg)] p-2.5 text-xs text-[var(--status-warn)]">
                      Design matrix is ill-conditioned (
                      <code className="font-mono">
                        κ ≈ {lsResult.conditionNumber?.toExponential(2)}
                      </code>
                      ); fitted polynomial coefficients may be sensitive to small data noise.
                    </div>
                  )}
                </>
              )}

              {regChart ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block h-2.5 w-2.5 rounded-full border border-[var(--brand-forest)] bg-[var(--accent-lime-bright)]" />
                      Observed Plot
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block h-0.5 w-4 bg-[var(--brand-forest)]" />
                      Fitted ŷ(x)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block h-0.5 w-3 border-t-2 border-dashed border-[var(--status-warn)]" />
                      Residual eᵢ
                    </span>
                  </div>
                  <div className="overflow-hidden rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
                    <svg viewBox={`0 0 ${regChart.W} ${regChart.H}`} className="h-auto w-full">
                      {/* Gridlines & Ticks */}
                      {regChart.xTicks.map((tx, idx) => {
                        const sx = regChart.toSvg(tx, regChart.minY).sx;
                        return (
                          <g key={`rx-${idx}`}>
                            <line
                              x1={sx}
                              y1={regChart.mt}
                              x2={sx}
                              y2={regChart.H - regChart.mb}
                              stroke="var(--grid-line)"
                              strokeWidth={0.9}
                            />
                            <text
                              x={sx}
                              y={regChart.H - regChart.mb + 13}
                              textAnchor="middle"
                              fontSize="9.5"
                              fontFamily="IBM Plex Mono, monospace"
                              fill="var(--text-muted)"
                            >
                              {tx.toFixed(1)}
                            </text>
                          </g>
                        );
                      })}
                      {regChart.yTicks.map((ty, idx) => {
                        const sy = regChart.toSvg(regChart.minX, ty).sy;
                        return (
                          <g key={`ry-${idx}`}>
                            <line
                              x1={regChart.ml}
                              y1={sy}
                              x2={regChart.W - regChart.mr}
                              y2={sy}
                              stroke="var(--grid-line)"
                              strokeWidth={0.9}
                            />
                            <text
                              x={regChart.ml - 6}
                              y={sy + 3}
                              textAnchor="end"
                              fontSize="9.5"
                              fontFamily="IBM Plex Mono, monospace"
                              fill="var(--text-muted)"
                            >
                              {ty.toFixed(1)}
                            </text>
                          </g>
                        );
                      })}

                      <rect
                        x={regChart.ml}
                        y={regChart.mt}
                        width={regChart.W - regChart.ml - regChart.mr}
                        height={regChart.H - regChart.mt - regChart.mb}
                        fill="none"
                        stroke="var(--border-strong)"
                        strokeWidth={1}
                      />

                      {lsResult.isFullRank &&
                        state.regressionPoints.map((pt, i) => {
                          const actual = regChart.toSvg(pt.x, pt.y);
                          const pred = regChart.toSvg(pt.x, lsResult.predictedY[i]!);
                          return (
                            <line
                              key={`res-${pt.id}`}
                              x1={actual.sx}
                              y1={actual.sy}
                              x2={pred.sx}
                              y2={pred.sy}
                              stroke="var(--status-warn)"
                              strokeWidth={1.5}
                              strokeDasharray="3 3"
                            />
                          );
                        })}

                      {regChart.curvePts.length > 1 && (
                        <polyline
                          points={regChart.curvePts.join(' ')}
                          fill="none"
                          stroke="var(--brand-forest)"
                          strokeWidth={2.3}
                        />
                      )}

                      {state.regressionPoints.map((pt) => {
                        const p = regChart.toSvg(pt.x, pt.y);
                        return (
                          <g key={pt.id}>
                            <circle
                              cx={p.sx}
                              cy={p.sy}
                              r={4.6}
                              fill="var(--accent-lime-bright)"
                              stroke="var(--brand-forest)"
                              strokeWidth={1.6}
                            />
                            <text
                              x={p.sx + 7}
                              y={p.sy - 6}
                              fontSize="9.5"
                              fontFamily="IBM Plex Mono, monospace"
                              fill="var(--text-secondary)"
                              stroke="var(--bg-elevated)"
                              strokeWidth={3}
                              paintOrder="stroke"
                            >
                              {pt.label}
                            </text>
                          </g>
                        );
                      })}

                      <text
                        x={(regChart.ml + regChart.W - regChart.mr) / 2}
                        y={regChart.H - 6}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="600"
                        fill="var(--text-secondary)"
                      >
                        Input Variable (x)
                      </text>
                    </svg>
                  </div>
                </div>
              ) : (
                <div className="rounded-md border border-dashed border-[var(--border-strong)] p-6 text-center text-xs text-[var(--text-muted)] space-y-2">
                  <div>No trial observations in dataset.</div>
                  <button
                    type="button"
                    onClick={() => loadRegPreset(0)}
                    className="ag-btn ag-btn-secondary ag-btn-sm"
                  >
                    <RotateCcw className="h-3 w-3" /> Load Trial Dataset
                  </button>
                </div>
              )}

              {!hasRegInputErrors && lsResult.isFullRank && (
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-4 text-xs">
                  <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5">
                    <div className="text-[10px] text-[var(--text-muted)]">Goodness of Fit R²</div>
                    <div className="font-mono text-sm font-semibold text-[var(--brand-forest)]">
                      {lsResult.rSquared !== null ? lsResult.rSquared.toFixed(5) : '—'}
                    </div>
                  </div>
                  <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5">
                    <div className="text-[10px] text-[var(--text-muted)]">RMSE</div>
                    <div className="font-mono text-sm font-semibold text-[var(--text-primary)]">
                      {lsResult.rmse.toFixed(5)}
                    </div>
                  </div>
                  <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5">
                    <div className="text-[10px] text-[var(--text-muted)]">Orthogonality ‖Aᵀr‖</div>
                    <div className="font-mono text-sm font-semibold text-[var(--status-ok)]">
                      {lsResult.orthogonalityCheck.toExponential(2)}
                    </div>
                  </div>
                  <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5">
                    <div className="text-[10px] text-[var(--text-muted)]">Predict at x =</div>
                    <div className="mt-0.5 flex items-center gap-1">
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label="Predict y at x value"
                        value={predictX}
                        onChange={(e) => setPredictX(e.target.value)}
                        className={`ag-input w-12 px-1 py-0.5 font-mono text-[11px] ${
                          !predXValid
                            ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]'
                            : ''
                        }`}
                      />
                      <span className="font-mono text-xs font-semibold text-[var(--brand-forest)]">
                        → {predYVal !== null ? predYVal.toFixed(3) : '—'}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </PanelCard>

            {!hasRegInputErrors && lsResult.isFullRank && (
              <PanelCard
                title="Normal Equations Inspection (AᵀA β̂ = Aᵀb)"
                subtitle="Solved numerically via QR factorization for stability; normal matrices displayed below"
              >
                <div className="flex flex-wrap gap-5">
                  <MatrixView
                    label="Design Matrix A"
                    matrix={lsResult.designMatrixA}
                    displayMode={displayMode}
                    compact
                  />
                  <MatrixView
                    label="Normal Matrix AᵀA"
                    matrix={lsResult.normalMatrixAtA}
                    displayMode={displayMode}
                    compact
                  />
                  <MatrixView
                    label="Fitted β̂"
                    matrix={lsResult.coefficients.map((c) => [c])}
                    displayMode={displayMode}
                    compact
                  />
                </div>
              </PanelCard>
            )}
          </div>

          <div className="min-w-0 xl:col-span-5">
            <PanelCard
              title="Agronomy Field Trial Observations"
              actions={
                <select
                  aria-label="Load regression dataset"
                  value=""
                  onChange={(e) => e.target.value !== '' && loadRegPreset(Number(e.target.value))}
                  className="ag-input h-[26px] px-2 text-xs"
                >
                  <option value="" disabled>
                    Load Trial Dataset...
                  </option>
                  {REGRESSION_PRESETS.map((p, idx) => (
                    <option key={p.name} value={idx}>
                      {p.name}
                    </option>
                  ))}
                </select>
              }
            >
              <div className="max-h-[420px] overflow-x-auto overflow-y-auto rounded-md border border-[var(--border-hairline)]">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 bg-[var(--bg-subtle)] text-[11px] text-[var(--text-secondary)]">
                    <tr>
                      <th className="px-2 py-1.5 text-left">Plot</th>
                      <th className="px-2 py-1.5 text-left">X</th>
                      <th className="px-2 py-1.5 text-left">Y</th>
                      <th className="px-2 py-1.5 text-right">Residual</th>
                      <th className="px-2 py-1.5 text-right">Del</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {state.regressionPoints.map((pt, idx) => (
                      <tr key={pt.id}>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            aria-label={`Observation label row ${idx + 1}`}
                            value={pt.label}
                            onChange={(e) => {
                              const next = state.regressionPoints.map((p) =>
                                p.id === pt.id ? { ...p, label: e.target.value } : p
                              );
                              onChange({ ...state, regressionPoints: next });
                            }}
                            className="ag-input w-16 px-1.5 py-1 text-xs"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={pointDrafts[`${pt.id}-x`] ?? String(pt.x)}
                            aria-label={`X coordinate for ${pt.label}`}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const key = `${pt.id}-x`;
                              setPointDrafts((prev) => ({ ...prev, [key]: raw }));
                              const parsed = parseNumberOrFraction(raw);
                              if (!parsed.error && Number.isFinite(parsed.value)) {
                                const next = state.regressionPoints.map((p) =>
                                  p.id === pt.id ? { ...p, x: parsed.value } : p
                                );
                                onChange({ ...state, regressionPoints: next });
                              }
                            }}
                            onBlur={() => {
                              const key = `${pt.id}-x`;
                              const raw = pointDrafts[key];
                              if (raw === undefined) return;
                              const parsed = parseNumberOrFraction(raw);
                              if (!parsed.error && Number.isFinite(parsed.value)) {
                                setPointDrafts((prev) => {
                                  const next = { ...prev };
                                  delete next[key];
                                  return next;
                                });
                              }
                            }}
                            className={`ag-input w-16 px-1.5 py-1 font-mono text-xs ${
                              invalidPointKeys.has(`${pt.id}-x`)
                                ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]'
                                : ''
                            }`}
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={pointDrafts[`${pt.id}-y`] ?? String(pt.y)}
                            aria-label={`Y coordinate for ${pt.label}`}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const key = `${pt.id}-y`;
                              setPointDrafts((prev) => ({ ...prev, [key]: raw }));
                              const parsed = parseNumberOrFraction(raw);
                              if (!parsed.error && Number.isFinite(parsed.value)) {
                                const next = state.regressionPoints.map((p) =>
                                  p.id === pt.id ? { ...p, y: parsed.value } : p
                                );
                                onChange({ ...state, regressionPoints: next });
                              }
                            }}
                            onBlur={() => {
                              const key = `${pt.id}-y`;
                              const raw = pointDrafts[key];
                              if (raw === undefined) return;
                              const parsed = parseNumberOrFraction(raw);
                              if (!parsed.error && Number.isFinite(parsed.value)) {
                                setPointDrafts((prev) => {
                                  const next = { ...prev };
                                  delete next[key];
                                  return next;
                                });
                              }
                            }}
                            className={`ag-input w-16 px-1.5 py-1 font-mono text-xs ${
                              invalidPointKeys.has(`${pt.id}-y`)
                                ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]'
                                : ''
                            }`}
                          />
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono text-[11px] text-[var(--text-muted)]">
                          {!hasRegInputErrors && lsResult.residuals[idx] !== undefined
                            ? lsResult.residuals[idx]!.toFixed(3)
                            : '—'}
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setPointDrafts((prev) => {
                                const next = { ...prev };
                                delete next[`${pt.id}-x`];
                                delete next[`${pt.id}-y`];
                                return next;
                              });
                              onChange({
                                ...state,
                                regressionPoints: state.regressionPoints.filter(
                                  (p) => p.id !== pt.id
                                ),
                              });
                            }}
                            aria-label={`Remove ${pt.label}`}
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--status-err-bg)] hover:text-[var(--status-err)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                type="button"
                onClick={() => {
                  const last = state.regressionPoints[state.regressionPoints.length - 1];
                  const nextPt = {
                    id: `rp-${Date.now()}`,
                    label: `Plot ${state.regressionPoints.length + 1}`,
                    x: last ? last.x + 2 : 1,
                    y: last ? last.y : 2,
                  };
                  onChange({ ...state, regressionPoints: [...state.regressionPoints, nextPt] });
                }}
                className="ag-btn ag-btn-primary mt-3"
              >
                <Plus className="h-3.5 w-3.5" /> Add Data Point
              </button>
            </PanelCard>
          </div>
        </div>
      )}

      {(subTab === 'gs' || subTab === 'proj') && (
        <div className="space-y-4">
          <PanelCard
            title="Subspace Basis Vectors & Target Vector b"
            actions={
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                  <span>Dimension ℝⁿ</span>
                  <select
                    value={vecDim}
                    onChange={(e) => resizeVectorDim(Number(e.target.value))}
                    className="ag-input h-[26px] px-2 font-mono text-xs"
                  >
                    <option value={2}>ℝ²</option>
                    <option value={3}>ℝ³</option>
                    <option value={4}>ℝ⁴</option>
                  </select>
                </label>
                <button
                  type="button"
                  onClick={addVector}
                  disabled={state.vectors.length >= 4}
                  className="ag-btn ag-btn-secondary ag-btn-sm"
                >
                  <Plus className="h-3 w-3" /> Add Vector
                </button>
              </div>
            }
          >
            <div className="flex flex-wrap gap-3.5">
              {state.vectors.map((vec, vi) => (
                <div
                  key={vi}
                  className="space-y-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                      a{vi + 1}
                    </span>
                    {state.vectors.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeVector(vi)}
                        className="text-[var(--text-muted)] hover:text-[var(--status-err)]"
                        aria-label={`Remove vector a${vi + 1}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <div className="flex flex-col gap-1">
                    {vec.map((val, ci) => (
                      <input
                        key={ci}
                        type="text"
                        aria-label={`Vector a${vi + 1} component ${ci + 1}`}
                        value={val}
                        onChange={(e) => {
                          const next = state.vectors.map((v, i) =>
                            i === vi ? v.map((c, j) => (j === ci ? e.target.value : c)) : [...v]
                          );
                          onChange({ ...state, vectors: next });
                        }}
                        className={`ag-input w-16 px-1.5 py-1 text-center font-mono text-xs ${
                          parsedVectors.invalidVecKeys.has(`v-${vi}-${ci}`)
                            ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]'
                            : ''
                        }`}
                      />
                    ))}
                  </div>
                </div>
              ))}

              {subTab === 'proj' && (
                <div className="space-y-1.5 rounded-md border border-[var(--accent-lime)] bg-[var(--accent-lime-soft)]/40 p-2.5">
                  <div className="font-mono text-xs font-semibold text-[var(--brand-forest)]">
                    Target b
                  </div>
                  <div className="flex flex-col gap-1">
                    {state.projTargetB.map((val, ci) => (
                      <input
                        key={ci}
                        type="text"
                        aria-label={`Target b component ${ci + 1}`}
                        value={val}
                        onChange={(e) => {
                          const nextB = state.projTargetB.map((c, j) =>
                            j === ci ? e.target.value : c
                          );
                          onChange({ ...state, projTargetB: nextB });
                        }}
                        className={`ag-input w-16 px-1.5 py-1 text-center font-mono text-xs ${
                          parsedVectors.invalidVecKeys.has(`b-${ci}`)
                            ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]'
                            : ''
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
            {hasVecErrors && (
              <div
                role="alert"
                className="mt-3 rounded-md border border-[var(--status-err)]/40 bg-[var(--status-err-bg)] p-2.5 text-xs text-[var(--status-err)]"
              >
                Invalid vector entry: {parsedVectors.errors.join(' · ')}. Enter valid finite
                decimals or fractions.
              </div>
            )}
          </PanelCard>

          {subTab === 'gs' &&
            (hasVecErrors || !gsResult ? (
              <div
                role="alert"
                className="rounded-md border border-[var(--status-err)]/40 bg-[var(--status-err-bg)] p-3 text-xs text-[var(--status-err)]"
              >
                Fix invalid vector entries above to compute Gram-Schmidt orthonormalization and QR
                factors.
              </div>
            ) : (
            <PanelCard
              title="Gram-Schmidt Orthonormalization & QR Factorization (A = Q R)"
              actions={
                <Badge tone={gsResult.isIndependent ? 'ok' : 'warn'}>
                  {gsResult.isIndependent
                    ? `Linearly Independent (Rank ${gsResult.rank})`
                    : `Dependent Vectors Detected (Rank ${gsResult.rank}/${gsResult.numVectors})`}
                </Badge>
              }
            >
              {parsedVectors.vecs.length >= 2 && (
                <div className="mb-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2 font-mono text-xs text-[var(--text-secondary)]">
                  a₁ · a₂ = {formatScalar(dotProduct(parsedVectors.vecs[0]!, parsedVectors.vecs[1]!))}{' '}
                  · ‖a₁‖ = {l2Norm(parsedVectors.vecs[0]!).toFixed(4)} · Angle(a₁, a₂) ={' '}
                  {angleDegrees(parsedVectors.vecs[0]!, parsedVectors.vecs[1]!)?.toFixed(2) ?? '—'}°
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {gsResult.steps.map((st) => (
                  <div
                    key={st.index}
                    className="space-y-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-[var(--brand-forest)]">
                        Vector a{st.index + 1} → e{st.index + 1}
                      </span>
                      {st.isDependent ? (
                        <Badge tone="warn">Linearly Dependent (u = 0)</Badge>
                      ) : (
                        <Badge tone="ok">‖u‖ = {st.normU.toFixed(4)}</Badge>
                      )}
                    </div>
                    <div className="font-mono text-[11px] text-[var(--text-secondary)]">
                      u{st.index + 1} = [
                      {st.orthogonalU.map((v) => formatScalar(v, { decimals: 4 })).join(', ')}]ᵀ
                    </div>
                    {st.orthonormalE && (
                      <div className="font-mono text-[11px] font-medium text-[var(--text-primary)]">
                        e{st.index + 1} = [
                        {st.orthonormalE.map((v) => formatScalar(v, { decimals: 4 })).join(', ')}]ᵀ
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {gsResult.Q.length > 0 && (
                <div className="mt-4 flex flex-wrap items-start gap-6">
                  <MatrixView label="Orthonormal Q" matrix={gsResult.Q} displayMode={displayMode} />
                  <MatrixView label="Upper Triangular R" matrix={gsResult.R} displayMode={displayMode} />
                  <div className="space-y-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 font-mono text-[11px]">
                    <div className="text-[var(--status-ok)]">
                      ‖QᵀQ − I‖_∞ = {gsResult.orthogonalityError.toExponential(2)}
                    </div>
                    <div className="text-[var(--status-ok)]">
                      ‖A − QR‖_∞ = {gsResult.reconstructionError.toExponential(2)}
                    </div>
                  </div>
                </div>
              )}
            </PanelCard>
            ))}

          {subTab === 'proj' &&
            (hasVecErrors || !projResult ? (
              <div
                role="alert"
                className="rounded-md border border-[var(--status-err)]/40 bg-[var(--status-err-bg)] p-3 text-xs text-[var(--status-err)]"
              >
                Fix invalid vector entries above to compute orthogonal subspace projections.
              </div>
            ) : (
            <PanelCard
              title="Orthogonal Subspace Projection (p = P b, e = b − p)"
              subtitle="Shortest Euclidean distance from target point b to span{a₁, ...}"
            >
              {projResult.error ? (
                <div className="text-xs text-[var(--status-err)]">{projResult.error}</div>
              ) : (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div className="min-w-0 space-y-3 lg:col-span-7">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 font-mono text-xs">
                      <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3">
                        <div className="font-sans text-[11px] text-[var(--text-muted)]">
                          Projection p = proj_W(b)
                        </div>
                        <div className="mt-1 font-semibold text-[var(--brand-forest)]">
                          [{projResult.projection.map((v) => formatScalar(v, { decimals: 4 })).join(', ')}]ᵀ
                        </div>
                      </div>
                      <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3">
                        <div className="font-sans text-[11px] text-[var(--text-muted)]">
                          Orthogonal Residual e = b − p
                        </div>
                        <div className="mt-1 font-semibold text-[var(--text-primary)]">
                          [{projResult.residual.map((v) => formatScalar(v, { decimals: 4 })).join(', ')}]ᵀ
                        </div>
                      </div>
                      <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3">
                        <div className="font-sans text-[11px] text-[var(--text-muted)]">
                          Minimum Distance ‖e‖₂
                        </div>
                        <div className="mt-1 font-semibold text-[var(--text-primary)]">
                          {projResult.distance.toFixed(5)}
                        </div>
                      </div>
                      <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3">
                        <div className="font-sans text-[11px] text-[var(--text-muted)]">
                          Orthogonality Check Aᵀe
                        </div>
                        <div className="mt-1 font-semibold text-[var(--status-ok)]">
                          max |aᵢᵀe| = {projResult.orthogonalityResidual.toExponential(2)}
                        </div>
                      </div>
                    </div>
                    <MatrixView
                      label="Projection Matrix P = Q Qᵀ (P² = P, Pᵀ = P)"
                      matrix={projResult.projectionMatrixP}
                      displayMode={displayMode}
                    />
                  </div>

                  {proj2DGeometry && (
                    <div className="min-w-0 lg:col-span-5">
                      <div className="overflow-hidden rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
                        <svg
                          viewBox={`0 0 ${proj2DGeometry.size} ${proj2DGeometry.size}`}
                          className="mx-auto block w-full max-w-[320px]"
                        >
                          <line
                            x1={0}
                            y1={proj2DGeometry.size / 2}
                            x2={proj2DGeometry.size}
                            y2={proj2DGeometry.size / 2}
                            stroke="var(--grid-line)"
                          />
                          <line
                            x1={proj2DGeometry.size / 2}
                            y1={0}
                            x2={proj2DGeometry.size / 2}
                            y2={proj2DGeometry.size}
                            stroke="var(--grid-line)"
                          />
                          {(() => {
                            const o = proj2DGeometry.toSvg(0, 0);
                            const su = proj2DGeometry.toSvg(proj2DGeometry.u[0]!, proj2DGeometry.u[1]!);
                            const sb = proj2DGeometry.toSvg(proj2DGeometry.b[0]!, proj2DGeometry.b[1]!);
                            const sp = proj2DGeometry.toSvg(proj2DGeometry.p[0]!, proj2DGeometry.p[1]!);
                            const l1 = proj2DGeometry.toSvg(
                              -proj2DGeometry.u[0]! * 10,
                              -proj2DGeometry.u[1]! * 10
                            );
                            const l2 = proj2DGeometry.toSvg(
                              proj2DGeometry.u[0]! * 10,
                              proj2DGeometry.u[1]! * 10
                            );
                            // Right angle corner glyph at projection sp
                            const uNorm = Math.hypot(sp.sx - o.sx, sp.sy - o.sy) || 1;
                            const eNorm = Math.hypot(sb.sx - sp.sx, sb.sy - sp.sy) || 1;
                            const ux = ((o.sx - sp.sx) / uNorm) * 9;
                            const uy = ((o.sy - sp.sy) / uNorm) * 9;
                            const ex = ((sb.sx - sp.sx) / eNorm) * 9;
                            const ey = ((sb.sy - sp.sy) / eNorm) * 9;
                            return (
                              <>
                                <line
                                  x1={l1.sx}
                                  y1={l1.sy}
                                  x2={l2.sx}
                                  y2={l2.sy}
                                  stroke="var(--border-strong)"
                                  strokeDasharray="4 4"
                                />
                                {eNorm > 6 && (
                                  <polyline
                                    points={`${sp.sx + ux},${sp.sy + uy} ${sp.sx + ux + ex},${sp.sy + uy + ey} ${sp.sx + ex},${sp.sy + ey}`}
                                    fill="none"
                                    stroke="var(--text-muted)"
                                    strokeWidth={1.1}
                                  />
                                )}
                                <line
                                  x1={sp.sx}
                                  y1={sp.sy}
                                  x2={sb.sx}
                                  y2={sb.sy}
                                  stroke="var(--status-warn)"
                                  strokeWidth={1.8}
                                  strokeDasharray="3 3"
                                />
                                <line
                                  x1={o.sx}
                                  y1={o.sy}
                                  x2={su.sx}
                                  y2={su.sy}
                                  stroke="var(--brand-sage)"
                                  strokeWidth={2.2}
                                />
                                <line
                                  x1={o.sx}
                                  y1={o.sy}
                                  x2={sb.sx}
                                  y2={sb.sy}
                                  stroke="var(--text-primary)"
                                  strokeWidth={2.2}
                                />
                                <line
                                  x1={o.sx}
                                  y1={o.sy}
                                  x2={sp.sx}
                                  y2={sp.sy}
                                  stroke="var(--accent-lime)"
                                  strokeWidth={2.6}
                                />
                                <circle cx={sb.sx} cy={sb.sy} r={4} fill="var(--text-primary)" />
                                <circle cx={sp.sx} cy={sp.sy} r={4.5} fill="var(--accent-lime)" />
                                <text
                                  x={su.sx + 5}
                                  y={su.sy + 12}
                                  fontSize="10.5"
                                  fontFamily="IBM Plex Mono, monospace"
                                  fill="var(--brand-sage)"
                                  stroke="var(--bg-elevated)"
                                  strokeWidth={3}
                                  paintOrder="stroke"
                                >
                                  a₁
                                </text>
                                <text
                                  x={sb.sx + 6}
                                  y={sb.sy - 4}
                                  fontSize="11"
                                  fontFamily="IBM Plex Mono, monospace"
                                  fill="var(--text-primary)"
                                  stroke="var(--bg-elevated)"
                                  strokeWidth={3}
                                  paintOrder="stroke"
                                >
                                  b
                                </text>
                                <text
                                  x={sp.sx + 6}
                                  y={sp.sy + 12}
                                  fontSize="10.5"
                                  fontFamily="IBM Plex Mono, monospace"
                                  fill="var(--accent-lime)"
                                  stroke="var(--bg-elevated)"
                                  strokeWidth={3}
                                  paintOrder="stroke"
                                >
                                  proj(b)
                                </text>
                                <text
                                  x={(sp.sx + sb.sx) / 2 + 5}
                                  y={(sp.sy + sb.sy) / 2}
                                  fontSize="10"
                                  fontFamily="IBM Plex Mono, monospace"
                                  fill="var(--status-warn)"
                                  stroke="var(--bg-elevated)"
                                  strokeWidth={3}
                                  paintOrder="stroke"
                                >
                                  e
                                </text>
                              </>
                            );
                          })()}
                        </svg>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </PanelCard>
            ))}
        </div>
      )}
    </div>
  );
};
