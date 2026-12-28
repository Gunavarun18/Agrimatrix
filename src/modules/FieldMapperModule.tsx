import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  Compass,
  Copy,
  Crosshair,
  Download,
  Maximize2,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { AreaUnit, FieldParcel, NumberDisplayMode, Point2D } from '../types/agrimatrix';
import { SAMPLE_FIELDS } from '../data/presets';
import { AREA_UNIT_LABELS, analyzePolygon, getAreaInUnit } from '../engine/geometry';
import { formatRational, formatScalar } from '../engine/rational';
import { copyTextToClipboard, downloadTextFile, toCSV } from '../utils/storage';
import { FieldCanvas } from '../components/canvas/FieldCanvas';
import { Badge } from '../components/ui/Badge';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { ModuleHeader } from '../components/ui/ModuleHeader';
import { PanelCard } from '../components/ui/PanelCard';
import { TelemetryStrip } from '../components/ui/TelemetryStrip';

interface FieldMapperModuleProps {
  field: FieldParcel;
  preferredUnit: AreaUnit;
  displayMode: NumberDisplayMode;
  onChangeField: (next: FieldParcel) => void;
}

export const FieldMapperModule: React.FC<FieldMapperModuleProps> = ({
  field,
  preferredUnit,
  displayMode,
  onChangeField,
}) => {
  const [selectedVertexId, setSelectedVertexId] = useState<string | null>(
    field.vertices[0]?.id ?? null
  );
  const [showEdgeLabels, setShowEdgeLabels] = useState(true);
  const [showCentroid, setShowCentroid] = useState(true);
  const [showBoundingBox, setShowBoundingBox] = useState(false);
  const [draftCoord, setDraftCoord] = useState<Record<string, { x?: string; y?: string }>>({});
  const [scaleDraft, setScaleDraft] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [fitVersion, setFitVersion] = useState(0);

  const analysis = useMemo(
    () => analyzePolygon(field.vertices, field.coordScaleMeters),
    [field.vertices, field.coordScaleMeters]
  );

  const updateVertex = (id: string, x: number, y: number) => {
    setDraftCoord((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    onChangeField({
      ...field,
      vertices: field.vertices.map((v) => (v.id === id ? { ...v, x, y } : v)),
    });
  };

  const handleCoordInput = (id: string, axis: 'x' | 'y', raw: string) => {
    setDraftCoord((prev) => ({
      ...prev,
      [id]: { ...prev[id], [axis]: raw },
    }));
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed === '-' || trimmed === '.' || trimmed === '-.') return;
    const num = Number(trimmed);
    if (!Number.isFinite(num)) return;
    onChangeField({
      ...field,
      vertices: field.vertices.map((v) => (v.id === id ? { ...v, [axis]: num } : v)),
    });
  };

  const handleLabelChange = (id: string, label: string) => {
    onChangeField({
      ...field,
      vertices: field.vertices.map((v) => (v.id === id ? { ...v, label } : v)),
    });
  };

  const handleAddVertexAt = (x: number, y: number) => {
    const nextIdx = field.vertices.length + 1;
    const newV: Point2D = {
      id: `v-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: `P${nextIdx}`,
      x,
      y,
    };
    onChangeField({
      ...field,
      vertices: [...field.vertices, newV],
    });
    setSelectedVertexId(newV.id);
  };

  const handleAppendOffsetVertex = () => {
    const last = field.vertices[field.vertices.length - 1];
    const x = last ? Number((last.x + 2).toFixed(2)) : 4;
    const y = last ? Number((last.y + 1).toFixed(2)) : 4;
    handleAddVertexAt(x, y);
  };

  const handleDeleteVertex = (id: string) => {
    setDraftCoord((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    const remaining = field.vertices.filter((v) => v.id !== id);
    onChangeField({ ...field, vertices: remaining });
    if (selectedVertexId === id) {
      setSelectedVertexId(remaining[0]?.id ?? null);
    }
  };

  const handleMoveOrder = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= field.vertices.length) return;
    const next = [...field.vertices];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item!);
    onChangeField({ ...field, vertices: next });
  };

  const handleReverseWinding = () => {
    if (field.vertices.length < 3) return;
    const [first, ...rest] = field.vertices;
    onChangeField({
      ...field,
      vertices: [first!, ...rest.reverse()],
    });
  };

  const handleLoadSample = (sampleId: string) => {
    const found = SAMPLE_FIELDS.find((s) => s.id === sampleId);
    if (!found) return;
    setDraftCoord({});
    setScaleDraft(null);
    onChangeField(structuredClone(found));
    setSelectedVertexId(found.vertices[0]?.id ?? null);
    setFitVersion((v) => v + 1);
  };

  const handleResetField = () => {
    const fallback = structuredClone(SAMPLE_FIELDS[0]!);
    setDraftCoord({});
    setScaleDraft(null);
    onChangeField(fallback);
    setSelectedVertexId(fallback.vertices[0]?.id ?? null);
    setFitVersion((v) => v + 1);
    setConfirmResetOpen(false);
  };

  const handleExportCSV = () => {
    const csv = toCSV(
      ['Index', 'Label', 'X_Grid', 'Y_Grid', 'X_Meters', 'Y_Meters'],
      field.vertices.map((v, i) => [
        i + 1,
        v.label,
        v.x,
        v.y,
        v.x * field.coordScaleMeters,
        v.y * field.coordScaleMeters,
      ])
    );
    downloadTextFile(`${field.id || 'field'}-vertices.csv`, csv, 'text/csv;charset=utf-8');
  };

  const handleCopyCoords = async () => {
    const text = field.vertices.map((v) => `${v.label}: (${v.x}, ${v.y})`).join('\n');
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 1500);
    }
  };

  const areaInPref = getAreaInUnit(analysis.conversions, preferredUnit);
  const unitInfo = AREA_UNIT_LABELS[preferredUnit];

  return (
    <div className="space-y-3.5">
      <ModuleHeader
        category="Spatial Survey"
        title="Field Parcel Mapper"
        subtitle="Plot, drag, and validate agricultural boundary vertices on a scaled Cartesian coordinate grid."
        actions={
          <>
            <select
              aria-label="Load sample agricultural parcel"
              value={SAMPLE_FIELDS.some((s) => s.id === field.id) ? field.id : ''}
              onChange={(e) => e.target.value && handleLoadSample(e.target.value)}
              className="ag-input h-[32px] max-w-full min-w-0 px-3 text-xs font-medium"
            >
              <option value="" disabled>
                Load Sample Parcel...
              </option>
              {SAMPLE_FIELDS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="ag-btn ag-btn-secondary"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Field
            </button>
          </>
        }
      />

      {/* Unified Telemetry Strip */}
      <TelemetryStrip
        cols={4}
        metrics={[
          {
            label: `Shoelace Area (${unitInfo.symbol})`,
            value: areaInPref.toFixed(4),
            unit: unitInfo.symbol,
            icon: <Maximize2 className="h-3.5 w-3.5" />,
            accent: 'forest',
            detail:
              analysis.exactAreaGrid && displayMode !== 'decimal'
                ? `Exact ${formatRational(analysis.exactAreaGrid)} grid² (${analysis.conversions.m2.toFixed(0)} m²)`
                : `${analysis.conversions.m2.toFixed(2)} m²`,
          },
          {
            label: 'Boundary Perimeter',
            value: analysis.perimeterMeters.toFixed(2),
            unit: 'm',
            icon: <Compass className="h-3.5 w-3.5" />,
            detail: `${analysis.perimeterGrid.toFixed(3)} grid units · ${field.vertices.length} vertices`,
          },
          {
            label: 'Area Centroid',
            value: analysis.centroid
              ? `(${formatScalar(analysis.centroid.x, { decimals: 2 })}, ${formatScalar(analysis.centroid.y, { decimals: 2 })})`
              : '—',
            icon: <Crosshair className="h-3.5 w-3.5" />,
            detail: `Winding: ${analysis.winding}`,
          },
          {
            label: 'Topology Status',
            icon: <ShieldCheck className="h-3.5 w-3.5" />,
            value: analysis.isValid ? (
              <Badge tone="ok">
                <CheckCircle2 className="h-3 w-3" /> Valid Simple Polygon
              </Badge>
            ) : (
              <Badge tone="err">
                <AlertCircle className="h-3 w-3" />{' '}
                {analysis.isSimple ? 'Degenerate' : 'Self-Intersecting'}
              </Badge>
            ),
            detail: analysis.isValid
              ? 'Ready for Transformation & Analytics'
              : `${analysis.issues.length} validation warning(s)`,
          },
        ]}
      />

      {/* Validation Banner */}
      {!analysis.isValid && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-[color-mix(in_srgb,var(--status-err)_40%,transparent)] bg-[var(--status-err-bg)] px-4 py-2.5 text-xs text-[var(--status-err)]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="space-y-1">
            <div className="font-semibold">Polygon Boundary Validation Alert</div>
            <ul className="list-disc space-y-0.5 pl-4">
              {analysis.issues.map((issue, idx) => (
                <li key={idx}>{issue}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Main Split: Interactive Map + Metadata & Vertex Coordinates */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-7">
          <PanelCard
            title="Interactive Field Parcel Mapper"
            subtitle={`${field.name} · ${field.cropType}`}
            tooltip="Drag vertex handles to edit coordinates live, or enable Add Vertex Mode to click points directly on the Cartesian survey grid."
            actions={
              <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={showEdgeLabels}
                    onChange={(e) => setShowEdgeLabels(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[var(--brand-forest)]"
                  />
                  Edges
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={showCentroid}
                    onChange={(e) => setShowCentroid(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[var(--brand-forest)]"
                  />
                  Centroid
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={showBoundingBox}
                    onChange={(e) => setShowBoundingBox(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[var(--brand-forest)]"
                  />
                  BBox
                </label>
              </div>
            }
          >
            <FieldCanvas
              vertices={field.vertices}
              analysis={analysis}
              coordScaleMeters={field.coordScaleMeters}
              selectedVertexId={selectedVertexId}
              onSelectVertex={setSelectedVertexId}
              onMoveVertex={updateVertex}
              onAddVertexAt={handleAddVertexAt}
              showEdgeLabels={showEdgeLabels}
              showCentroid={showCentroid}
              showBoundingBox={showBoundingBox}
              fitKey={`${field.id}-${fitVersion}`}
            />
          </PanelCard>
        </div>

        <div className="min-w-0 space-y-4 xl:col-span-5">
          {/* Parcel Metadata */}
          <PanelCard title="Parcel Survey Parameters">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="field-parcel-name"
                  className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  Parcel Name
                </label>
                <input
                  id="field-parcel-name"
                  type="text"
                  value={field.name}
                  onChange={(e) => onChangeField({ ...field, name: e.target.value })}
                  className="ag-input w-full px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label
                  htmlFor="field-grid-scale"
                  className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  Grid Scale (m / unit)
                </label>
                {(() => {
                  const scaleVal = scaleDraft ?? String(field.coordScaleMeters);
                  const numScale = Number(scaleVal.trim());
                  const scaleBad =
                    scaleVal.trim() === '' || !Number.isFinite(numScale) || numScale <= 0;
                  return (
                    <>
                      <input
                        id="field-grid-scale"
                        type="text"
                        inputMode="decimal"
                        value={scaleVal}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setScaleDraft(raw);
                          const n = Number(raw.trim());
                          if (raw.trim() !== '' && Number.isFinite(n) && n > 0) {
                            onChangeField({ ...field, coordScaleMeters: n });
                          }
                        }}
                        onBlur={() => {
                          const raw = scaleDraft;
                          if (raw === null) return;
                          const n = Number(raw.trim());
                          if (raw.trim() !== '' && Number.isFinite(n) && n > 0) {
                            setScaleDraft(null);
                          }
                        }}
                        className={`ag-input w-full px-2.5 py-1.5 font-mono text-xs tabular-nums ${
                          scaleBad ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]' : ''
                        }`}
                      />
                      {scaleBad && (
                        <div className="mt-1 text-[10.5px] text-[var(--status-err)]">
                          Must be &gt; 0
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="field-crop-note"
                  className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  Crop / Agronomy Note
                </label>
                <input
                  id="field-crop-note"
                  type="text"
                  value={field.cropType}
                  onChange={(e) => onChangeField({ ...field, cropType: e.target.value })}
                  className="ag-input w-full px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
          </PanelCard>

          {/* Editable Coordinate Vertices Table */}
          <PanelCard
            title="Coordinate Vertices"
            subtitle="Edit X/Y directly, reorder sequence, or export CSV"
            actions={
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={handleReverseWinding}
                  disabled={field.vertices.length < 3}
                  title="Reverse polygon winding order (CCW ↔ CW)"
                  className="ag-btn ag-btn-secondary ag-btn-sm"
                >
                  <ArrowUpDown className="h-3 w-3" /> Flip
                </button>
                <button
                  type="button"
                  onClick={handleCopyCoords}
                  disabled={field.vertices.length === 0}
                  className="ag-btn ag-btn-secondary ag-btn-sm"
                >
                  <Copy className="h-3 w-3" /> {copiedMsg ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={handleExportCSV}
                  disabled={field.vertices.length === 0}
                  className="ag-btn ag-btn-secondary ag-btn-sm"
                >
                  <Download className="h-3 w-3" /> CSV
                </button>
              </div>
            }
          >
            {field.vertices.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--border-strong)] p-6 text-center text-xs text-[var(--text-muted)] space-y-2">
                <div>
                  No vertices in parcel. Enable <strong>Add Vertex Mode</strong> or click below.
                </div>
                <button
                  type="button"
                  onClick={handleResetField}
                  className="ag-btn ag-btn-secondary ag-btn-sm"
                >
                  <RotateCcw className="h-3 w-3" /> Restore Sample Parcel
                </button>
              </div>
            ) : (
              <div className="max-h-[320px] overflow-x-auto overflow-y-auto rounded-lg border border-[var(--border-hairline)]">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-[var(--bg-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                    <tr>
                      <th className="px-2.5 py-2 text-left font-semibold">ID</th>
                      <th className="px-2.5 py-2 text-left font-semibold">X</th>
                      <th className="px-2.5 py-2 text-left font-semibold">Y</th>
                      <th className="px-2.5 py-2 text-right font-semibold">Order / Del</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {field.vertices.map((v, idx) => {
                      const draft = draftCoord[v.id];
                      const xStr = draft?.x ?? String(v.x);
                      const yStr = draft?.y ?? String(v.y);
                      const xBad = Number.isNaN(Number(xStr.trim())) || xStr.trim() === '';
                      const yBad = Number.isNaN(Number(yStr.trim())) || yStr.trim() === '';
                      const isSel = v.id === selectedVertexId;

                      return (
                        <tr
                          key={v.id}
                          onClick={() => setSelectedVertexId(v.id)}
                          className={`transition-colors ${
                            isSel
                              ? 'bg-[var(--accent-lime-soft)]/60'
                              : 'hover:bg-[var(--bg-subtle)]/45'
                          }`}
                        >
                          <td className="px-2.5 py-2">
                            <input
                              type="text"
                              value={v.label}
                              onChange={(e) => handleLabelChange(v.id, e.target.value)}
                              aria-label={`Label for vertex ${idx + 1}`}
                              className="ag-input w-11 px-1.5 py-1 font-mono text-xs font-semibold"
                            />
                          </td>
                          <td className="px-2.5 py-2">
                            <input
                              type="text"
                              value={xStr}
                              onChange={(e) => handleCoordInput(v.id, 'x', e.target.value)}
                              onBlur={() =>
                                setDraftCoord((p) => {
                                  const n = { ...p };
                                  if (n[v.id]) delete n[v.id]!.x;
                                  return n;
                                })
                              }
                              aria-label={`X coordinate for ${v.label}`}
                              className={`ag-input w-[4.5rem] px-2 py-1 font-mono text-xs tabular-nums ${
                                xBad ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]' : ''
                              }`}
                            />
                          </td>
                          <td className="px-2.5 py-2">
                            <input
                              type="text"
                              value={yStr}
                              onChange={(e) => handleCoordInput(v.id, 'y', e.target.value)}
                              onBlur={() =>
                                setDraftCoord((p) => {
                                  const n = { ...p };
                                  if (n[v.id]) delete n[v.id]!.y;
                                  return n;
                                })
                              }
                              aria-label={`Y coordinate for ${v.label}`}
                              className={`ag-input w-[4.5rem] px-2 py-1 font-mono text-xs tabular-nums ${
                                yBad ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]' : ''
                              }`}
                            />
                          </td>
                          <td className="px-2.5 py-2 text-right">
                            <div className="inline-flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMoveOrder(idx, -1);
                                }}
                                disabled={idx === 0}
                                aria-label={`Move ${v.label} up`}
                                className="rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-30"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMoveOrder(idx, 1);
                                }}
                                disabled={idx === field.vertices.length - 1}
                                aria-label={`Move ${v.label} down`}
                                className="rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-30"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteVertex(v.id);
                                }}
                                aria-label={`Delete vertex ${v.label}`}
                                className="rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--status-err-bg)] hover:text-[var(--status-err)]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleAppendOffsetVertex}
                className="ag-btn ag-btn-primary"
              >
                <Plus className="h-3.5 w-3.5" /> Add Vertex
              </button>
              <span className="text-[11px] text-[var(--text-muted)]">
                Tip: select a row, then nudge with Arrow keys
              </span>
            </div>
          </PanelCard>
        </div>
      </div>

      <ConfirmModal
        open={confirmResetOpen}
        title="Reset Active Field Parcel"
        message="Restore the field parcel vertices and scale to the North Pivot Loam default survey? Unsaved edits to the current parcel vertices will be replaced."
        confirmLabel="Reset Parcel"
        onConfirm={handleResetField}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
};
