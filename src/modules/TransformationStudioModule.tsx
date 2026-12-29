import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Download,
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type {
  AreaUnit,
  FieldParcel,
  NumberDisplayMode,
  ReflectionAxis,
  TransformOpType,
  TransformStep,
} from '../types/agrimatrix';
import { createDefaultTransformStep } from '../data/presets';
import {
  AREA_UNIT_LABELS,
  analyzePolygon,
  applyMatrixToPoints,
  composeTransforms,
  getAreaInUnit,
} from '../engine/geometry';
import { formatScalar, parseNumberOrFraction } from '../engine/rational';
import { downloadTextFile, toCSV } from '../utils/storage';
import { FieldCanvas } from '../components/canvas/FieldCanvas';
import { Badge } from '../components/ui/Badge';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { MatrixView } from '../components/ui/MatrixView';
import { ModuleHeader } from '../components/ui/ModuleHeader';
import { PanelCard } from '../components/ui/PanelCard';
import { TelemetryStrip } from '../components/ui/TelemetryStrip';

interface TransformationStudioModuleProps {
  field: FieldParcel;
  transforms: TransformStep[];
  preferredUnit: AreaUnit;
  displayMode: NumberDisplayMode;
  onChangeTransforms: (next: TransformStep[]) => void;
  onCommitTransformedField: (
    nextVertices: FieldParcel['vertices'],
    nextHoles?: FieldParcel['holes']
  ) => void;
}

export const TransformationStudioModule: React.FC<TransformationStudioModuleProps> = ({
  field,
  transforms,
  preferredUnit,
  displayMode,
  onChangeTransforms,
  onCommitTransformedField,
}) => {
  const [showInversePreview, setShowInversePreview] = useState(false);
  const [commitFeedback, setCommitFeedback] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [paramDrafts, setParamDrafts] = useState<Record<string, string>>({});

  const originalAnalysis = useMemo(
    () => analyzePolygon(field.vertices, field.coordScaleMeters, field.holes),
    [field.vertices, field.coordScaleMeters, field.holes]
  );

  const composed = useMemo(() => composeTransforms(transforms), [transforms]);

  const transformedVertices = useMemo(
    () => applyMatrixToPoints(field.vertices, composed.composite),
    [field.vertices, composed.composite]
  );

  const transformedHoles = useMemo(
    () =>
      field.holes && field.holes.length > 0
        ? field.holes.map((ring) => applyMatrixToPoints(ring, composed.composite))
        : undefined,
    [field.holes, composed.composite]
  );

  const hasProjectiveSingularity = useMemo(
    () =>
      transformedVertices.some((v) => !Number.isFinite(v.x) || !Number.isFinite(v.y)) ||
      (transformedHoles ?? []).some((ring) =>
        ring.some((v) => !Number.isFinite(v.x) || !Number.isFinite(v.y))
      ),
    [transformedVertices, transformedHoles]
  );

  const transformedAnalysis = useMemo(
    () => analyzePolygon(transformedVertices, field.coordScaleMeters, transformedHoles),
    [transformedVertices, field.coordScaleMeters, transformedHoles]
  );

  const safeCanvasVertices = useMemo(
    () =>
      hasProjectiveSingularity
        ? transformedVertices.filter((v) => Number.isFinite(v.x) && Number.isFinite(v.y))
        : transformedVertices,
    [hasProjectiveSingularity, transformedVertices]
  );

  const safeCanvasHoles = useMemo(
    () =>
      transformedHoles?.map((ring) =>
        hasProjectiveSingularity
          ? ring.filter((v) => Number.isFinite(v.x) && Number.isFinite(v.y))
          : ring
      ),
    [hasProjectiveSingularity, transformedHoles]
  );

  const inverseRestoredVertices = useMemo(() => {
    if (!showInversePreview || composed.isSingular || !composed.inverse) return null;
    return applyMatrixToPoints(transformedVertices, composed.inverse);
  }, [showInversePreview, composed.isSingular, composed.inverse, transformedVertices]);

  const inverseRestoredHoles = useMemo(() => {
    if (!showInversePreview || composed.isSingular || !composed.inverse || !transformedHoles) {
      return null;
    }
    return transformedHoles.map((ring) => applyMatrixToPoints(ring, composed.inverse!));
  }, [showInversePreview, composed.isSingular, composed.inverse, transformedHoles]);

  const handleDraftParam = (
    key: string,
    raw: string,
    onValid: (num: number) => void
  ) => {
    setParamDrafts((prev) => ({ ...prev, [key]: raw }));
    const parsed = parseNumberOrFraction(raw);
    if (!parsed.error && Number.isFinite(parsed.value)) {
      onValid(parsed.value);
    }
  };

  const handleBlurParam = (key: string) => {
    const raw = paramDrafts[key];
    if (raw === undefined) return;
    const parsed = parseNumberOrFraction(raw);
    if (!parsed.error && Number.isFinite(parsed.value)) {
      setParamDrafts((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const isParamBad = (key: string, fallback: number): boolean => {
    const raw = paramDrafts[key] ?? String(fallback);
    const p = parseNumberOrFraction(raw);
    return Boolean(p.error) || !Number.isFinite(p.value);
  };

  const basisVectors = useMemo(
    () => ({
      origE1: [1, 0] as [number, number],
      origE2: [0, 1] as [number, number],
      e1: [composed.linear2x2[0]![0]!, composed.linear2x2[1]![0]!] as [number, number],
      e2: [composed.linear2x2[0]![1]!, composed.linear2x2[1]![1]!] as [number, number],
    }),
    [composed.linear2x2]
  );

  const addStep = (type: TransformOpType) => {
    onChangeTransforms([...transforms, createDefaultTransformStep(type)]);
  };

  const updateStep = (id: string, patch: Partial<TransformStep>) => {
    onChangeTransforms(transforms.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const removeStep = (id: string) => {
    onChangeTransforms(transforms.filter((s) => s.id !== id));
  };

  const moveStep = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= transforms.length) return;
    const next = [...transforms];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item!);
    onChangeTransforms(next);
  };

  const reverseOrder = () => {
    onChangeTransforms([...transforms].reverse());
  };

  const handleCommit = () => {
    onCommitTransformedField(transformedVertices, transformedHoles);
    setCommitFeedback('Transformed coordinates written to Field Mapper.');
    setTimeout(() => setCommitFeedback(null), 2500);
  };

  const handleExportCSV = () => {
    const holeRows = (field.holes ?? []).flatMap((ring, hIdx) =>
      ring.map((v, vIdx) => {
        const tv = transformedHoles?.[hIdx]?.[vIdx];
        return [`Hole_${hIdx + 1}:${v.label}`, v.x, v.y, tv?.x ?? NaN, tv?.y ?? NaN];
      })
    );
    const csv = toCSV(
      ['Label', 'Orig_X', 'Orig_Y', 'Transformed_X', 'Transformed_Y'],
      [
        ...field.vertices.map((v, i) => [
          v.label,
          v.x,
          v.y,
          transformedVertices[i]!.x,
          transformedVertices[i]!.y,
        ]),
        ...holeRows,
      ]
    );
    downloadTextFile(`${field.id}-transformed.csv`, csv, 'text/csv;charset=utf-8');
  };

  const predictedAreaGrid = originalAnalysis.areaGrid * Math.abs(composed.determinant2x2);
  const unitLabel = AREA_UNIT_LABELS[preferredUnit].symbol;

  return (
    <div className="space-y-4">
      <ModuleHeader
        category="LAE Module 5 · Linear & Affine Maps"
        title="Transformation Studio"
        subtitle="Compose 3×3 homogeneous rotations, scalings, reflections, shears, and translations with live inverse verification."
        actions={
          <>
            {!composed.isSingular && (
              <button
                type="button"
                onClick={() => setShowInversePreview((v) => !v)}
                className={`ag-btn ${
                  showInversePreview
                    ? '!border-[var(--accent-lime)] !bg-[var(--accent-lime-soft)] !text-[var(--accent-lime)]'
                    : 'ag-btn-secondary'
                }`}
              >
                {showInversePreview ? 'Showing M⁻¹·(M·P)' : 'Verify M⁻¹ Restore'}
              </button>
            )}
            <button type="button" onClick={handleExportCSV} className="ag-btn ag-btn-secondary">
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
            <button type="button" onClick={handleCommit} className="ag-btn ag-btn-primary">
              <Check className="h-3.5 w-3.5" /> Apply to Field
            </button>
          </>
        }
      />

      <TelemetryStrip
        cols={4}
        metrics={[
          {
            label: 'Composite det(M₂ₓ₂)',
            value: formatScalar(composed.determinant2x2, { decimals: 4 }),
            detail: composed.isSingular ? (
              <Badge tone="err">Singular (det = 0)</Badge>
            ) : composed.preservesOrientation ? (
              <Badge tone="ok">Orientation Preserved</Badge>
            ) : (
              <Badge tone="warn">Reflected (det &lt; 0)</Badge>
            ),
          },
          {
            label: `Original Area (${unitLabel})`,
            value: getAreaInUnit(originalAnalysis.conversions, preferredUnit).toFixed(4),
            unit: unitLabel,
            detail: `${originalAnalysis.areaGrid.toFixed(3)} grid²`,
          },
          {
            label: `Transformed Area (${unitLabel})`,
            value: getAreaInUnit(transformedAnalysis.conversions, preferredUnit).toFixed(4),
            unit: unitLabel,
            accent: 'forest',
            detail: `Shoelace ${transformedAnalysis.areaGrid.toFixed(2)} · |det|·A ${predictedAreaGrid.toFixed(2)}`,
          },
          {
            label: 'Invertibility',
            value: composed.isSingular ? (
              <Badge tone="err">Non-invertible</Badge>
            ) : (
              <Badge tone="lime">M⁻¹ Exists</Badge>
            ),
            detail: composed.isSingular
              ? 'Zero scale or collapse destroys inverse.'
              : 'M⁻¹ · M = I restores original parcel.',
          },
        ]}
      />

      {composed.isSingular && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-[color-mix(in_srgb,var(--status-warn)_40%,transparent)] bg-[var(--status-warn-bg)] px-4 py-2.5 text-xs text-[var(--status-warn)]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            The composite transformation matrix is singular. The field collapses onto a lower-dimensional
            subspace with zero area, and no inverse matrix M⁻¹ exists.
          </span>
        </div>
      )}

      {!composed.isAffine && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-[color-mix(in_srgb,var(--status-warn)_40%,transparent)] bg-[var(--status-warn-bg)] px-4 py-2.5 text-xs text-[var(--status-warn)]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Non-affine projective matrix detected (homogeneous row 3 ≠ [0, 0, 1]). Uniform area
            scaling <code className="font-mono">|det(A₂ₓ₂)|</code> no longer holds across the plane.
          </span>
        </div>
      )}

      {hasProjectiveSingularity && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-[var(--status-err)]/40 bg-[var(--status-err-bg)] px-4 py-2.5 text-xs text-[var(--status-err)]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Projective division by zero (<code className="font-mono">w ≈ 0</code>): one or more field
            vertices mapped to infinity and are excluded from area/canvas metrics.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="min-w-0 space-y-4 xl:col-span-7">
          <PanelCard
            title="Before / After Spatial Overlay & Basis Mapping"
            subtitle="Dashed sage = original field · Solid forest/lime = M · P · Arrows = transformed î, ĵ"
          >
            {commitFeedback && (
              <div className="mb-2.5 rounded-md border border-[var(--status-ok)]/35 bg-[var(--status-ok-bg)] px-3 py-1.5 text-xs text-[var(--status-ok)]">
                {commitFeedback}
              </div>
            )}
            <FieldCanvas
              vertices={inverseRestoredVertices ?? safeCanvasVertices}
              holes={inverseRestoredHoles ?? safeCanvasHoles}
              analysis={inverseRestoredVertices ? originalAnalysis : transformedAnalysis}
              coordScaleMeters={field.coordScaleMeters}
              editable={false}
              comparisonVertices={field.vertices}
              comparisonHoles={field.holes}
              comparisonLabel="Original Field"
              primaryLabel={inverseRestoredVertices ? 'Restored M⁻¹(MP)' : 'Transformed M·P'}
              basisVectors={basisVectors}
              showEdgeLabels={false}
              fitKey={`tr-${field.id}`}
            />
          </PanelCard>

          <PanelCard
            title="Homogeneous 3×3 Transformation Matrices"
            subtitle="Steps compose left-to-right in execution order: M = Tₖ · ... · T₂ · T₁"
            tooltip="Using 3×3 homogeneous coordinates (x, y, 1)ᵀ lets translation act as matrix multiplication alongside rotation, scaling, reflection, and shear."
          >
            <div className="flex flex-wrap items-start gap-5">
              <MatrixView
                label="Composite M (3×3)"
                matrix={composed.composite}
                displayMode={displayMode}
                decimals={4}
              />
              <MatrixView
                label="Linear Core M₂ₓ₂"
                matrix={composed.linear2x2}
                displayMode={displayMode}
                decimals={4}
              />
              {composed.inverse ? (
                <MatrixView
                  label="Inverse M⁻¹"
                  matrix={composed.inverse}
                  displayMode={displayMode}
                  decimals={4}
                />
              ) : (
                <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3 text-xs text-[var(--status-err)]">
                  M⁻¹ unavailable (det = 0)
                </div>
              )}
            </div>
          </PanelCard>
        </div>

        <div className="min-w-0 space-y-4 xl:col-span-5">
          <PanelCard
            title="Transformation Pipeline Builder"
            subtitle="Add, reorder, or toggle operations to inspect non-commutativity"
            actions={
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={reverseOrder}
                  disabled={transforms.length < 2}
                  title="Reverse composition order to observe AB ≠ BA"
                  className="ag-btn ag-btn-secondary ag-btn-sm"
                >
                  <ArrowUpDown className="h-3 w-3" /> Reverse Order
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearOpen(true)}
                  disabled={transforms.length === 0}
                  className="ag-btn ag-btn-secondary ag-btn-sm"
                >
                  <RotateCcw className="h-3 w-3" /> Clear
                </button>
              </div>
            }
          >
            <div className="mb-3 flex flex-wrap gap-1.5">
              {(
                [
                  ['rotation', 'Rotation'],
                  ['scale', 'Scaling'],
                  ['reflection', 'Reflection'],
                  ['shear', 'Shear'],
                  ['translation', 'Translation'],
                  ['custom', 'Custom 3×3'],
                ] as [TransformOpType, string][]
              ).map(([op, label]) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => addStep(op)}
                  className="ag-btn ag-btn-secondary ag-btn-sm"
                >
                  <Plus className="h-3 w-3 text-[var(--accent-lime)]" />
                  {label}
                </button>
              ))}
            </div>

            {transforms.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--border-strong)] p-6 text-center text-xs text-[var(--text-muted)]">
                No transformations in pipeline (Identity matrix I₃ active). Add a step above.
              </div>
            ) : (
              <div className="space-y-2.5">
                {transforms.map((step, idx) => {
                  const stepMat = composed.stepMatrices[idx]?.matrix ?? [];
                  return (
                    <div
                      key={step.id}
                      className={`rounded-lg border p-3 transition-opacity ${
                        step.enabled
                          ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] opacity-60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[var(--brand-forest)] font-mono text-[10px] font-semibold text-white">
                            {idx + 1}
                          </span>
                          <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                            {step.name}
                          </span>
                          <Badge tone="neutral">{step.type}</Badge>
                        </div>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => updateStep(step.id, { enabled: !step.enabled })}
                            aria-label={step.enabled ? 'Disable step' : 'Enable step'}
                            title={step.enabled ? 'Disable step' : 'Enable step'}
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                          >
                            {step.enabled ? (
                              <Eye className="h-3.5 w-3.5" />
                            ) : (
                              <EyeOff className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => moveStep(idx, -1)}
                            disabled={idx === 0}
                            aria-label="Move step earlier"
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveStep(idx, 1)}
                            disabled={idx === transforms.length - 1}
                            aria-label="Move step later"
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeStep(step.id)}
                            aria-label="Remove step"
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--status-err-bg)] hover:text-[var(--status-err)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-2.5 grid gap-2 text-xs">
                        {step.type === 'rotation' && (
                          <div className="flex items-center gap-2">
                            <span className="w-16 text-[11px] text-[var(--text-secondary)]">
                              Angle θ (°)
                            </span>
                            <input
                              type="range"
                              min={-180}
                              max={180}
                              step={1}
                              value={Math.max(-180, Math.min(180, step.angleDeg))}
                              aria-label="Rotation angle slider"
                              onChange={(e) => {
                                const key = `${step.id}-angle`;
                                setParamDrafts((prev) => {
                                  const next = { ...prev };
                                  delete next[key];
                                  return next;
                                });
                                updateStep(step.id, { angleDeg: Number(e.target.value) });
                              }}
                              className="flex-1 accent-[var(--brand-forest)]"
                            />
                            <input
                              type="text"
                              inputMode="decimal"
                              value={paramDrafts[`${step.id}-angle`] ?? String(step.angleDeg)}
                              onChange={(e) =>
                                handleDraftParam(`${step.id}-angle`, e.target.value, (v) =>
                                  updateStep(step.id, { angleDeg: v })
                                )
                              }
                              onBlur={() => handleBlurParam(`${step.id}-angle`)}
                              aria-label="Rotation angle degrees"
                              className={`ag-input w-16 px-1.5 py-1 font-mono text-xs tabular-nums ${
                                isParamBad(`${step.id}-angle`, step.angleDeg)
                                  ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]'
                                  : ''
                              }`}
                            />
                          </div>
                        )}

                        {step.type === 'scale' && (
                          <div className="grid grid-cols-2 gap-2">
                            <label className="flex items-center gap-1.5">
                              <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                                sx
                              </span>
                              <input
                                type="text"
                                inputMode="decimal"
                                value={paramDrafts[`${step.id}-sx`] ?? String(step.sx)}
                                onChange={(e) =>
                                  handleDraftParam(`${step.id}-sx`, e.target.value, (v) =>
                                    updateStep(step.id, { sx: v })
                                  )
                                }
                                onBlur={() => handleBlurParam(`${step.id}-sx`)}
                                className={`ag-input w-full px-2 py-1 font-mono text-xs tabular-nums ${
                                  isParamBad(`${step.id}-sx`, step.sx)
                                    ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]'
                                    : ''
                                }`}
                              />
                            </label>
                            <label className="flex items-center gap-1.5">
                              <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                                sy
                              </span>
                              <input
                                type="text"
                                inputMode="decimal"
                                value={paramDrafts[`${step.id}-sy`] ?? String(step.sy)}
                                onChange={(e) =>
                                  handleDraftParam(`${step.id}-sy`, e.target.value, (v) =>
                                    updateStep(step.id, { sy: v })
                                  )
                                }
                                onBlur={() => handleBlurParam(`${step.id}-sy`)}
                                className={`ag-input w-full px-2 py-1 font-mono text-xs tabular-nums ${
                                  isParamBad(`${step.id}-sy`, step.sy)
                                    ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]'
                                    : ''
                                }`}
                              />
                            </label>
                          </div>
                        )}

                        {step.type === 'reflection' && (
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              aria-label="Reflection axis"
                              value={step.reflectionAxis}
                              onChange={(e) =>
                                updateStep(step.id, {
                                  reflectionAxis: e.target.value as ReflectionAxis,
                                })
                              }
                              className="ag-input flex-1 px-2 py-1 text-xs"
                            >
                              <option value="x">Across X-axis (y → −y)</option>
                              <option value="y">Across Y-axis (x → −x)</option>
                              <option value="y_eq_x">Across line y = x</option>
                              <option value="y_eq_neg_x">Across line y = −x</option>
                              <option value="angle">Line at angle α°</option>
                            </select>
                            {step.reflectionAxis === 'angle' && (
                              <input
                                type="text"
                                inputMode="decimal"
                                value={
                                  paramDrafts[`${step.id}-refAngle`] ??
                                  String(step.reflectionAngleDeg)
                                }
                                onChange={(e) =>
                                  handleDraftParam(`${step.id}-refAngle`, e.target.value, (v) =>
                                    updateStep(step.id, { reflectionAngleDeg: v })
                                  )
                                }
                                onBlur={() => handleBlurParam(`${step.id}-refAngle`)}
                                aria-label="Reflection line angle"
                                className={`ag-input w-16 px-1.5 py-1 font-mono text-xs ${
                                  isParamBad(`${step.id}-refAngle`, step.reflectionAngleDeg)
                                    ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]'
                                    : ''
                                }`}
                              />
                            )}
                          </div>
                        )}

                        {step.type === 'shear' && (
                          <div className="grid grid-cols-2 gap-2">
                            <label className="flex items-center gap-1.5">
                              <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                                kx
                              </span>
                              <input
                                type="text"
                                inputMode="decimal"
                                value={paramDrafts[`${step.id}-kx`] ?? String(step.kx)}
                                onChange={(e) =>
                                  handleDraftParam(`${step.id}-kx`, e.target.value, (v) =>
                                    updateStep(step.id, { kx: v })
                                  )
                                }
                                onBlur={() => handleBlurParam(`${step.id}-kx`)}
                                className={`ag-input w-full px-2 py-1 font-mono text-xs tabular-nums ${
                                  isParamBad(`${step.id}-kx`, step.kx)
                                    ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]'
                                    : ''
                                }`}
                              />
                            </label>
                            <label className="flex items-center gap-1.5">
                              <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                                ky
                              </span>
                              <input
                                type="text"
                                inputMode="decimal"
                                value={paramDrafts[`${step.id}-ky`] ?? String(step.ky)}
                                onChange={(e) =>
                                  handleDraftParam(`${step.id}-ky`, e.target.value, (v) =>
                                    updateStep(step.id, { ky: v })
                                  )
                                }
                                onBlur={() => handleBlurParam(`${step.id}-ky`)}
                                className={`ag-input w-full px-2 py-1 font-mono text-xs tabular-nums ${
                                  isParamBad(`${step.id}-ky`, step.ky)
                                    ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]'
                                    : ''
                                }`}
                              />
                            </label>
                          </div>
                        )}

                        {step.type === 'translation' && (
                          <div className="grid grid-cols-2 gap-2">
                            <label className="flex items-center gap-1.5">
                              <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                                tx
                              </span>
                              <input
                                type="text"
                                inputMode="decimal"
                                value={paramDrafts[`${step.id}-tx`] ?? String(step.tx)}
                                onChange={(e) =>
                                  handleDraftParam(`${step.id}-tx`, e.target.value, (v) =>
                                    updateStep(step.id, { tx: v })
                                  )
                                }
                                onBlur={() => handleBlurParam(`${step.id}-tx`)}
                                className={`ag-input w-full px-2 py-1 font-mono text-xs tabular-nums ${
                                  isParamBad(`${step.id}-tx`, step.tx)
                                    ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]'
                                    : ''
                                }`}
                              />
                            </label>
                            <label className="flex items-center gap-1.5">
                              <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                                ty
                              </span>
                              <input
                                type="text"
                                inputMode="decimal"
                                value={paramDrafts[`${step.id}-ty`] ?? String(step.ty)}
                                onChange={(e) =>
                                  handleDraftParam(`${step.id}-ty`, e.target.value, (v) =>
                                    updateStep(step.id, { ty: v })
                                  )
                                }
                                onBlur={() => handleBlurParam(`${step.id}-ty`)}
                                className={`ag-input w-full px-2 py-1 font-mono text-xs tabular-nums ${
                                  isParamBad(`${step.id}-ty`, step.ty)
                                    ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]'
                                    : ''
                                }`}
                              />
                            </label>
                          </div>
                        )}

                        {step.type === 'custom' && (
                          <div className="grid grid-cols-3 gap-1">
                            {step.customMatrix.map((row, r) =>
                              row.map((val, c) => {
                                const cKey = `${step.id}-cm-${r}-${c}`;
                                return (
                                  <input
                                    key={`${r}-${c}`}
                                    type="text"
                                    inputMode="decimal"
                                    value={paramDrafts[cKey] ?? String(val)}
                                    onChange={(e) =>
                                      handleDraftParam(cKey, e.target.value, (v) => {
                                        const nextM = step.customMatrix.map((rw, ri) =>
                                          ri === r
                                            ? rw.map((cl, ci) => (ci === c ? v : cl))
                                            : [...rw]
                                        );
                                        updateStep(step.id, { customMatrix: nextM });
                                      })
                                    }
                                    onBlur={() => handleBlurParam(cKey)}
                                    aria-label={`Custom matrix entry (${r + 1}, ${c + 1})`}
                                    className={`ag-input px-1.5 py-1 text-center font-mono text-xs ${
                                      isParamBad(cKey, val)
                                        ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]'
                                        : ''
                                    }`}
                                  />
                                );
                              })
                            )}
                          </div>
                        )}

                        <div className="mt-0.5">
                          <MatrixView
                            matrix={stepMat}
                            displayMode={displayMode}
                            decimals={3}
                            compact
                            showCopy={false}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </PanelCard>
        </div>
      </div>

      <ConfirmModal
        open={confirmClearOpen}
        title="Clear Transformation Pipeline"
        message="Remove all transformation steps from this project pipeline?"
        confirmLabel="Clear Pipeline"
        onConfirm={() => {
          setParamDrafts({});
          setShowInversePreview(false);
          onChangeTransforms([]);
          setConfirmClearOpen(false);
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
};
