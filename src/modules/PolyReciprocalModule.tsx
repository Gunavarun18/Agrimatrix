import React, { useMemo } from 'react';
import type { WorkspaceProject } from '../types/agrimatrix';
import { formatComplex } from '../engine/eigen';
import {
  solvePolynomialEquation,
  solveRationalReciprocal,
  solveSymmetricReciprocal,
} from '../engine/polyReciprocal';
import { formatScalar, parseNumberOrFraction } from '../engine/rational';
import { Badge } from '../components/ui/Badge';
import { MatrixView } from '../components/ui/MatrixView';
import { ModuleHeader } from '../components/ui/ModuleHeader';
import { PanelCard } from '../components/ui/PanelCard';

interface PolyReciprocalModuleProps {
  state: WorkspaceProject['polyReciprocal'];
  onChange: (next: WorkspaceProject['polyReciprocal']) => void;
}

export const PolyReciprocalModule: React.FC<PolyReciprocalModuleProps> = ({
  state,
  onChange,
}) => {
  const polyRes = useMemo(
    () => solvePolynomialEquation(state.polyCoeffs),
    [state.polyCoeffs]
  );

  const recPolyRes = useMemo(
    () => solveSymmetricReciprocal(state.reciprocalVariant, state.reciprocalCoeffs),
    [state.reciprocalVariant, state.reciprocalCoeffs]
  );

  const ratRes = useMemo(
    () => solveRationalReciprocal(state.rationalParams),
    [state.rationalParams]
  );

  const polyCurve = useMemo(() => {
    if (state.mode !== 'polynomial' || polyRes.error) return null;
    const realRoots = polyRes.roots
      .filter((r) => Math.abs(r.value.im) < 1e-6)
      .map((r) => r.value.re);
    const center =
      realRoots.length > 0
        ? (Math.min(...realRoots) + Math.max(...realRoots)) / 2
        : 0;
    const span =
      realRoots.length > 1
        ? Math.max(4, (Math.max(...realRoots) - Math.min(...realRoots)) * 1.4)
        : 6;
    const minX = Math.min(-0.5, center - span / 2);
    const maxX = Math.max(0.5, center + span / 2);
    const samples: { x: number; y: number }[] = [];
    for (let i = 0; i <= 80; i++) {
      const x = minX + (i / 80) * (maxX - minX);
      samples.push({ x, y: polyRes.evaluateAt(x) });
    }
    const ys = samples.map((s) => s.y);
    let minY = Math.min(0, ...ys);
    let maxY = Math.max(0, ...ys);
    if (Math.abs(maxY - minY) < 1) {
      minY -= 2;
      maxY += 2;
    }
    const W = 460,
      H = 240,
      pad = 28;
    const toSvg = (x: number, y: number) => ({
      sx: pad + ((x - minX) / (maxX - minX)) * (W - 2 * pad),
      sy: H - pad - ((y - minY) / (maxY - minY)) * (H - 2 * pad),
    });
    return { W, H, pad, minX, maxX, minY, maxY, samples, realRoots, toSvg };
  }, [state.mode, polyRes]);

  const setDegree = (deg: number) => {
    const len = deg + 1;
    const next = Array.from({ length: len }, (_, i) =>
      state.polyCoeffs[i] ?? (i === 0 ? '1' : '0')
    );
    onChange({ ...state, polyCoeffs: next });
  };

  return (
    <div className="space-y-4">
      <ModuleHeader
        category="Algebraic Foundations · Dedicated Solver"
        title="Polynomial &amp; Reciprocal Equations Educational Solver"
        subtitle="Discriminant analysis, synthetic division, companion matrix link, and t = x ± 1/x reciprocal substitutions."
        actions={
          <div className="ag-tabs" role="tablist">
            {(
              [
                ['polynomial', 'Polynomials (Deg 1–5)'],
                ['reciprocal-poly', 'Symmetric Reciprocal'],
                ['reciprocal-rational', 'Rational Reciprocal'],
              ] as [typeof state.mode, string][]
            ).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={state.mode === id}
                onClick={() => onChange({ ...state, mode: id })}
                className={`ag-tab ${state.mode === id ? 'ag-tab-active' : ''}`}
              >
                {lbl}
              </button>
            ))}
          </div>
        }
      />

      {state.mode === 'polynomial' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <PanelCard
            title="Polynomial Coefficients P(x) = 0"
            subtitle="Enter coefficients from highest degree down to constant term"
            actions={
              <select
                aria-label="Polynomial degree"
                value={state.polyCoeffs.length - 1}
                onChange={(e) => setDegree(Number(e.target.value))}
                className="ag-input h-[26px] px-2 text-xs"
              >
                <option value={1}>Degree 1 (Linear)</option>
                <option value={2}>Degree 2 (Quadratic)</option>
                <option value={3}>Degree 3 (Cubic)</option>
                <option value={4}>Degree 4 (Quartic)</option>
                <option value={5}>Degree 5 (Quintic)</option>
              </select>
            }
            className="lg:col-span-6"
          >
            <div className="mb-3 flex flex-wrap items-center gap-2">
              {state.polyCoeffs.map((c, idx) => {
                const power = state.polyCoeffs.length - 1 - idx;
                const p = parseNumberOrFraction(c);
                const bad = Boolean(p.error) || !Number.isFinite(p.value);
                return (
                  <label key={idx} className="flex flex-col items-center gap-1 text-[11px]">
                    <span className="font-mono text-[var(--text-muted)]">
                      {power === 0 ? 'const' : power === 1 ? 'x' : `x^${power}`}
                    </span>
                    <input
                      type="text"
                      value={c}
                      onChange={(e) => {
                        const next = state.polyCoeffs.map((v, i) =>
                          i === idx ? e.target.value : v
                        );
                        onChange({ ...state, polyCoeffs: next });
                      }}
                      aria-label={`Coefficient ${power === 0 ? 'constant' : `x^${power}`}`}
                      className={`ag-input w-16 px-1.5 py-1 text-center font-mono text-xs ${
                        bad ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]' : ''
                      }`}
                    />
                  </label>
                );
              })}
            </div>

            <div className="mb-3 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onChange({ ...state, polyCoeffs: ['1', '-5', '6'] })}
                className="ag-btn ag-btn-secondary ag-btn-sm font-mono"
              >
                x² − 5x + 6
              </button>
              <button
                type="button"
                onClick={() => onChange({ ...state, polyCoeffs: ['1', '-6', '11', '-6'] })}
                className="ag-btn ag-btn-secondary ag-btn-sm font-mono"
              >
                (x−1)(x−2)(x−3)
              </button>
              <button
                type="button"
                onClick={() => onChange({ ...state, polyCoeffs: ['1', '0', '4'] })}
                className="ag-btn ag-btn-secondary ag-btn-sm font-mono"
              >
                Complex: x² + 4
              </button>
            </div>

            {polyRes.error ? (
              <div className="rounded-md border border-[var(--status-err)]/40 bg-[var(--status-err-bg)] p-3 text-xs text-[var(--status-err)]">
                {polyRes.error}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 font-mono text-xs font-semibold text-[var(--brand-forest)]">
                  {polyRes.equationText}
                </div>
                <div className="space-y-1.5">
                  {polyRes.roots.map((r, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-1.5 font-mono text-xs"
                    >
                      <span>
                        x{i + 1} = <strong>{r.isRationalExact ?? formatComplex(r.value, 5)}</strong>
                        {r.multiplicity > 1 && ` (mult. ${r.multiplicity})`}
                      </span>
                      <span className="text-[11px] text-[var(--status-ok)]">
                        |P(x)| = {r.residual.toExponential(1)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </PanelCard>

          <PanelCard
            title="Step-by-Step Derivation, Curve Plot &amp; Companion Matrix"
            className="lg:col-span-6"
          >
            <div className="space-y-3">
              {polyRes.steps.map((st, idx) => (
                <div
                  key={idx}
                  className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5 text-xs"
                >
                  <div className="font-semibold text-[var(--brand-forest)]">{st.title}</div>
                  <div className="mt-0.5 text-[var(--text-secondary)]">{st.detail}</div>
                </div>
              ))}

              {polyCurve && (
                <div className="overflow-hidden rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
                  <svg viewBox={`0 0 ${polyCurve.W} ${polyCurve.H}`} className="h-auto w-full">
                    {/* Axes x=0 and y=0 */}
                    <line
                      x1={polyCurve.pad}
                      y1={polyCurve.toSvg(0, 0).sy}
                      x2={polyCurve.W - polyCurve.pad}
                      y2={polyCurve.toSvg(0, 0).sy}
                      stroke="var(--grid-axis)"
                      strokeWidth={1.1}
                    />
                    <line
                      x1={polyCurve.toSvg(0, 0).sx}
                      y1={polyCurve.pad}
                      x2={polyCurve.toSvg(0, 0).sx}
                      y2={polyCurve.H - polyCurve.pad}
                      stroke="var(--grid-line)"
                      strokeWidth={1.1}
                    />
                    <polyline
                      points={polyCurve.samples
                        .map((s) => {
                          const p = polyCurve.toSvg(s.x, s.y);
                          return `${p.sx},${p.sy}`;
                        })
                        .join(' ')}
                      fill="none"
                      stroke="var(--brand-forest)"
                      strokeWidth={2.1}
                    />
                    {polyCurve.realRoots.map((xr, idx) => {
                      const p = polyCurve.toSvg(xr, 0);
                      return (
                        <g key={idx}>
                          <circle
                            cx={p.sx}
                            cy={p.sy}
                            r={4.5}
                            fill="var(--accent-lime-bright)"
                            stroke="var(--brand-forest)"
                            strokeWidth={1.5}
                          />
                          <text
                            x={p.sx}
                            y={p.sy - 8}
                            textAnchor="middle"
                            fontSize="9.5"
                            fontFamily="IBM Plex Mono, monospace"
                            fill="var(--text-primary)"
                            stroke="var(--bg-elevated)"
                            strokeWidth={3}
                            paintOrder="stroke"
                          >
                            ({formatScalar(xr, { decimals: 2 })}, 0)
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              )}

              {polyRes.companionMatrix && (
                <MatrixView
                  label="LAE Connection — Companion Matrix (Eigenvalues = Roots)"
                  matrix={polyRes.companionMatrix}
                  compact
                />
              )}
            </div>
          </PanelCard>
        </div>
      )}

      {state.mode === 'reciprocal-poly' && (
        <PanelCard
          title="Symmetric &amp; Skew-Symmetric Reciprocal Polynomials"
          subtitle="Solved by dividing by x² and substituting t = x + 1/x or t = x − 1/x"
        >
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <select
              aria-label="Reciprocal polynomial variant"
              value={state.reciprocalVariant}
              onChange={(e) =>
                onChange({
                  ...state,
                  reciprocalVariant: e.target
                    .value as WorkspaceProject['polyReciprocal']['reciprocalVariant'],
                })
              }
              className="ag-input px-2.5 py-1.5 text-xs"
            >
              <option value="even-plus">Type I (Deg 4): ax⁴ + bx³ + cx² + bx + a = 0</option>
              <option value="even-minus">Type II (Deg 4): ax⁴ + bx³ + cx² − bx + a = 0</option>
              <option value="odd-plus">Type I (Deg 5): ax⁵ + bx⁴ + cx³ + cx² + bx + a = 0</option>
            </select>

            {['a', 'b', 'c'].map((lbl, i) => {
              const rawVal = state.reciprocalCoeffs[i] ?? '1';
              const p = parseNumberOrFraction(rawVal);
              const bad = Boolean(p.error) || !Number.isFinite(p.value);
              return (
                <label key={lbl} className="inline-flex items-center gap-1.5 text-xs">
                  <span className="font-mono font-semibold">{lbl} =</span>
                  <input
                    type="text"
                    value={rawVal}
                    onChange={(e) => {
                      const next = [0, 1, 2].map((idx) =>
                        idx === i ? e.target.value : state.reciprocalCoeffs[idx] ?? '0'
                      );
                      onChange({ ...state, reciprocalCoeffs: next });
                    }}
                    className={`ag-input w-16 px-2 py-1 text-center font-mono text-xs ${
                      bad ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]' : ''
                    }`}
                  />
                </label>
              );
            })}
          </div>

          {recPolyRes.error ? (
            <div className="rounded-md border border-[var(--status-err)]/40 bg-[var(--status-err-bg)] p-3 text-xs text-[var(--status-err)]">
              {recPolyRes.error}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 font-mono text-xs font-semibold text-[var(--brand-forest)]">
                  {recPolyRes.equationText}
                </div>
                {recPolyRes.steps.map((s, idx) => (
                  <div
                    key={idx}
                    className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5 text-xs"
                  >
                    <div className="font-semibold text-[var(--text-primary)]">{s.title}</div>
                    <div className="mt-0.5 text-[var(--text-secondary)]">{s.detail}</div>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Reciprocal Root Pairs (if r is a root, so is ±1/r)
                </div>
                {recPolyRes.roots.map((r, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2 font-mono text-xs"
                  >
                    <span>
                      x{i + 1} = <strong>{formatComplex(r.value, 5)}</strong>
                    </span>
                    <Badge tone="ok">|P(x)| = {r.residual.toExponential(1)}</Badge>
                  </div>
                ))}
              </div>
            </div>
          )}
        </PanelCard>
      )}

      {state.mode === 'reciprocal-rational' && (
        <PanelCard
          title="Rational Reciprocal Equation Solver: a/(x − h₁) + b/(x − h₂) = c"
          subtitle="Tracks domain exclusions, clears least common denominator, and filters extraneous roots"
        >
          <div className="mb-4 flex flex-wrap items-center gap-3">
            {(
              [
                ['a', 'a'],
                ['h1', 'h₁'],
                ['b', 'b'],
                ['h2', 'h₂'],
                ['c', 'c'],
              ] as const
            ).map(([key, label]) => {
              const rawVal = state.rationalParams[key];
              const p = parseNumberOrFraction(rawVal);
              const bad = Boolean(p.error) || !Number.isFinite(p.value);
              return (
                <label key={key} className="inline-flex items-center gap-1.5 text-xs">
                  <span className="font-mono font-semibold">{label} =</span>
                  <input
                    type="text"
                    value={rawVal}
                    onChange={(e) =>
                      onChange({
                        ...state,
                        rationalParams: { ...state.rationalParams, [key]: e.target.value },
                      })
                    }
                    className={`ag-input w-16 px-2 py-1 text-center font-mono text-xs ${
                      bad ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]' : ''
                    }`}
                  />
                </label>
              );
            })}
          </div>

          {ratRes.error ? (
            <div className="rounded-md border border-[var(--status-warn)]/40 bg-[var(--status-warn-bg)] p-3 text-xs text-[var(--status-warn)]">
              {ratRes.error}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 font-mono text-xs font-semibold text-[var(--brand-forest)]">
                  {ratRes.equationText}
                </div>
                {ratRes.steps.map((s, idx) => (
                  <div
                    key={idx}
                    className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5 text-xs"
                  >
                    <div className="font-semibold text-[var(--text-primary)]">{s.title}</div>
                    <div className="mt-0.5 text-[var(--text-secondary)]">{s.detail}</div>
                  </div>
                ))}
              </div>
              <div className="space-y-2 text-xs">
                <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3">
                  <div className="text-[var(--text-muted)]">Excluded Domain Values</div>
                  <div className="mt-1 font-mono font-semibold text-[var(--status-warn)]">
                    x ≠ {ratRes.excludedValues.map((v) => formatScalar(v)).join(', ')}
                  </div>
                </div>
                <div className="space-y-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3">
                  <div className="font-semibold text-[var(--text-primary)]">Valid Solutions</div>
                  {ratRes.validRoots.length === 0 ? (
                    <div className="text-[var(--status-err)]">No valid roots in domain.</div>
                  ) : (
                    ratRes.validRoots.map((r, i) => (
                      <div
                        key={i}
                        className="font-mono text-sm font-semibold text-[var(--brand-forest)]"
                      >
                        x{i + 1} = {formatComplex(r, 5)}
                      </div>
                    ))
                  )}
                  {ratRes.extraneousRoots.length > 0 && (
                    <div className="border-t border-[var(--border-hairline)] pt-2 text-[var(--status-warn)]">
                      Discarded extraneous root(s):{' '}
                      <span className="font-mono font-semibold">
                        {ratRes.extraneousRoots.map((v) => formatScalar(v)).join(', ')}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </PanelCard>
      )}
    </div>
  );
};
