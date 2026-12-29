import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LocateFixed, Maximize2, PlusCircle, ZoomIn, ZoomOut } from 'lucide-react';
import type { Point2D } from '../../types/agrimatrix';
import type { PolygonAnalysis } from '../../engine/geometry';
import { formatScalar } from '../../engine/rational';

interface BasisDisplay {
  origE1?: [number, number];
  origE2?: [number, number];
  e1: [number, number];
  e2: [number, number];
}

interface FieldCanvasProps {
  vertices: Point2D[];
  holes?: Point2D[][];
  analysis: PolygonAnalysis;
  coordScaleMeters: number;
  selectedVertexId?: string | null;
  activeRingIndex?: number;
  onSelectVertex?: (id: string | null, ringIndex?: number) => void;
  onMoveVertex?: (id: string, x: number, y: number, ringIndex?: number) => void;
  onAddVertexAt?: (x: number, y: number) => void;
  editable?: boolean;
  comparisonVertices?: Point2D[];
  comparisonHoles?: Point2D[][];
  comparisonLabel?: string;
  primaryLabel?: string;
  basisVectors?: BasisDisplay;
  showEdgeLabels?: boolean;
  showCentroid?: boolean;
  showBoundingBox?: boolean;
  heightClass?: string;
  fitKey?: string;
}

interface ViewState {
  centerX: number;
  centerY: number;
  pixelsPerUnit: number;
}

const SVG_W = 720;
const SVG_H = 460;

function chooseNiceStep(pixelsPerUnit: number): number {
  const targetPx = 56;
  const raw = targetPx / pixelsPerUnit;
  const pow10 = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / pow10;
  if (norm < 1.5) return 1 * pow10;
  if (norm < 3.5) return 2 * pow10;
  if (norm < 7.5) return 5 * pow10;
  return 10 * pow10;
}

export const FieldCanvas: React.FC<FieldCanvasProps> = ({
  vertices,
  holes,
  analysis,
  coordScaleMeters,
  selectedVertexId = null,
  activeRingIndex = -1,
  onSelectVertex,
  onMoveVertex,
  onAddVertexAt,
  editable = true,
  comparisonVertices,
  comparisonHoles,
  comparisonLabel = 'Original',
  primaryLabel = 'Transformed',
  basisVectors,
  showEdgeLabels = true,
  showCentroid = true,
  showBoundingBox = false,
  heightClass = 'h-[300px] sm:h-[360px] lg:h-[365px]',
  fitKey,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [addMode, setAddMode] = useState(false);
  const [snapStep, setSnapStep] = useState<number>(0.5);
  const [hoverWorld, setHoverWorld] = useState<{ x: number; y: number } | null>(null);
  const [dragState, setDragState] = useState<
    | { kind: 'vertex'; id: string; ringIndex: number }
    | {
        kind: 'pan';
        startClientX: number;
        startClientY: number;
        startCenterX: number;
        startCenterY: number;
      }
    | null
  >(null);

  const computeFitView = useCallback((): ViewState => {
    const allPts = [
      ...vertices,
      ...(holes ? holes.flat() : []),
      ...(comparisonVertices ?? []),
      ...(comparisonHoles ? comparisonHoles.flat() : []),
    ];
    if (basisVectors) {
      allPts.push(
        { id: 'b0', label: '', x: 0, y: 0 },
        { id: 'b1', label: '', x: basisVectors.e1[0], y: basisVectors.e1[1] },
        { id: 'b2', label: '', x: basisVectors.e2[0], y: basisVectors.e2[1] }
      );
    }
    if (allPts.length === 0) {
      return { centerX: 8, centerY: 6, pixelsPerUnit: 30 };
    }
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (const p of allPts) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    if (!Number.isFinite(minX)) return { centerX: 8, centerY: 6, pixelsPerUnit: 30 };
    const spanX = Math.max(4, maxX - minX);
    const spanY = Math.max(4, maxY - minY);
    const pxPerUnit = Math.min((SVG_W * 0.72) / spanX, (SVG_H * 0.72) / spanY);
    return {
      centerX: (minX + maxX) / 2,
      centerY: (minY + maxY) / 2,
      pixelsPerUnit: Math.max(4, Math.min(120, pxPerUnit)),
    };
  }, [vertices, holes, comparisonVertices, comparisonHoles, basisVectors]);

  const [view, setView] = useState<ViewState>(() => computeFitView());
  const prevLenRef = useRef<number>(vertices.length);
  const prevFitKeyRef = useRef<string | undefined>(fitKey);

  useEffect(() => {
    if (
      (prevLenRef.current === 0 && vertices.length > 0) ||
      (fitKey !== undefined && fitKey !== prevFitKeyRef.current)
    ) {
      setView(computeFitView());
    }
    prevLenRef.current = vertices.length;
    prevFitKeyRef.current = fitKey;
  }, [vertices.length, fitKey, computeFitView]);

  const worldToSvg = useCallback(
    (wx: number, wy: number) => ({
      sx: SVG_W / 2 + (wx - view.centerX) * view.pixelsPerUnit,
      sy: SVG_H / 2 - (wy - view.centerY) * view.pixelsPerUnit,
    }),
    [view]
  );

  const clientToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const svg = svgRef.current;
      if (!svg) return { x: 0, y: 0 };
      const ctm = typeof svg.getScreenCTM === 'function' ? svg.getScreenCTM() : null;
      let svgX: number;
      let svgY: number;
      if (ctm) {
        const inv = ctm.inverse();
        svgX = inv.a * clientX + inv.c * clientY + inv.e;
        svgY = inv.b * clientX + inv.d * clientY + inv.f;
      } else {
        const rect = svg.getBoundingClientRect();
        svgX = ((clientX - rect.left) / rect.width) * SVG_W;
        svgY = ((clientY - rect.top) / rect.height) * SVG_H;
      }
      return {
        x: view.centerX + (svgX - SVG_W / 2) / view.pixelsPerUnit,
        y: view.centerY - (svgY - SVG_H / 2) / view.pixelsPerUnit,
      };
    },
    [view]
  );

  const snapCoord = useCallback(
    (val: number) => {
      if (snapStep <= 0) return Number(val.toFixed(2));
      return Number((Math.round(val / snapStep) * snapStep).toFixed(4));
    },
    [snapStep]
  );

  const gridLines = useMemo(() => {
    const step = chooseNiceStep(view.pixelsPerUnit);
    const halfW = SVG_W / (2 * view.pixelsPerUnit);
    const halfH = SVG_H / (2 * view.pixelsPerUnit);
    const minX = view.centerX - halfW;
    const maxX = view.centerX + halfW;
    const minY = view.centerY - halfH;
    const maxY = view.centerY + halfH;

    const xTicks: number[] = [];
    const startX = Math.floor(minX / step) * step;
    for (let x = startX; x <= maxX + step * 0.1; x += step) {
      xTicks.push(Number(x.toFixed(6)));
    }

    const yTicks: number[] = [];
    const startY = Math.floor(minY / step) * step;
    for (let y = startY; y <= maxY + step * 0.1; y += step) {
      yTicks.push(Number(y.toFixed(6)));
    }
    return { step, xTicks, yTicks };
  }, [view]);

  const handlePointerDownBg = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    if (editable && addMode && onAddVertexAt) {
      const w = clientToWorld(e.clientX, e.clientY);
      onAddVertexAt(snapCoord(w.x), snapCoord(w.y));
      return;
    }
    svgRef.current?.setPointerCapture?.(e.pointerId);
    setDragState({
      kind: 'pan',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCenterX: view.centerX,
      startCenterY: view.centerY,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const w = clientToWorld(e.clientX, e.clientY);
    setHoverWorld(w);

    if (!dragState) return;
    if (dragState.kind === 'vertex' && onMoveVertex) {
      onMoveVertex(dragState.id, snapCoord(w.x), snapCoord(w.y), dragState.ringIndex);
    } else if (dragState.kind === 'pan') {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const dxSvg = ((e.clientX - dragState.startClientX) / rect.width) * SVG_W;
      const dySvg = ((e.clientY - dragState.startClientY) / rect.height) * SVG_H;
      setView((prev) => ({
        ...prev,
        centerX: dragState.startCenterX - dxSvg / prev.pixelsPerUnit,
        centerY: dragState.startCenterY + dySvg / prev.pixelsPerUnit,
      }));
    }
  };

  const handlePointerUp = (e?: React.PointerEvent<SVGSVGElement>) => {
    if (e && svgRef.current?.hasPointerCapture?.(e.pointerId)) {
      svgRef.current.releasePointerCapture(e.pointerId);
    }
    setDragState(null);
  };

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.14 : 0.88;
      const wBefore = clientToWorld(e.clientX, e.clientY);
      setView((prev) => {
        const nextPpu = Math.max(3, Math.min(220, prev.pixelsPerUnit * factor));
        const ratio = prev.pixelsPerUnit / nextPpu;
        return {
          pixelsPerUnit: nextPpu,
          centerX: wBefore.x + (prev.centerX - wBefore.x) * ratio,
          centerY: wBefore.y + (prev.centerY - wBefore.y) * ratio,
        };
      });
    };
    svg.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onNativeWheel);
  }, [clientToWorld]);

  const handleCanvasKeyDown = (e: React.KeyboardEvent<SVGSVGElement>) => {
    if (!editable || !selectedVertexId || !onMoveVertex) return;
    let foundRingIdx = activeRingIndex;
    let v =
      activeRingIndex >= 0
        ? holes?.[activeRingIndex]?.find((pt) => pt.id === selectedVertexId)
        : vertices.find((pt) => pt.id === selectedVertexId);

    if (!v) {
      const outerMatch = vertices.find((pt) => pt.id === selectedVertexId);
      if (outerMatch) {
        v = outerMatch;
        foundRingIdx = -1;
      } else if (holes) {
        for (let hi = 0; hi < holes.length; hi++) {
          const match = holes[hi]!.find((pt) => pt.id === selectedVertexId);
          if (match) {
            v = match;
            foundRingIdx = hi;
            break;
          }
        }
      }
    }
    if (!v) return;
    const delta = e.shiftKey ? 1 : snapStep > 0 ? snapStep : 0.25;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      onMoveVertex(v.id, Number((v.x + delta).toFixed(4)), v.y, foundRingIdx);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onMoveVertex(v.id, Number((v.x - delta).toFixed(4)), v.y, foundRingIdx);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      onMoveVertex(v.id, v.x, Number((v.y + delta).toFixed(4)), foundRingIdx);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      onMoveVertex(v.id, v.x, Number((v.y - delta).toFixed(4)), foundRingIdx);
    }
  };

  const ringToSvgPoints = (pts: Point2D[]) =>
    pts
      .map((p) => {
        const { sx, sy } = worldToSvg(p.x, p.y);
        return `${sx},${sy}`;
      })
      .join(' ');

  const ringToSvgPath = (pts: Point2D[]) => {
    if (pts.length < 3) return '';
    return (
      pts
        .map((p, idx) => {
          const { sx, sy } = worldToSvg(p.x, p.y);
          return `${idx === 0 ? 'M' : 'L'} ${sx} ${sy}`;
        })
        .join(' ') + ' Z'
    );
  };

  const primaryPointsAttr = ringToSvgPoints(vertices);
  const validHoles = (holes ?? []).filter((h) => h.length >= 3);
  const hasHoleCutouts = validHoles.length > 0;
  const primaryCompoundPath = [
    ringToSvgPath(vertices),
    ...validHoles.map((h) => ringToSvgPath(h)),
  ]
    .filter(Boolean)
    .join(' ');

  const comparisonPointsAttr = ringToSvgPoints(comparisonVertices ?? []);
  const validCompHoles = (comparisonHoles ?? []).filter((h) => h.length >= 3);
  const comparisonCompoundPath = [
    ringToSvgPath(comparisonVertices ?? []),
    ...validCompHoles.map((h) => ringToSvgPath(h)),
  ]
    .filter(Boolean)
    .join(' ');

  const originSvg = worldToSvg(0, 0);
  const scaleBarPx = Math.max(28, Math.min(130, gridLines.step * view.pixelsPerUnit));
  const scaleBarMeters = (scaleBarPx / view.pixelsPerUnit) * coordScaleMeters;

  return (
    <div className="flex flex-col gap-2.5">
      {/* Map Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          {editable && onAddVertexAt && (
            <button
              type="button"
              onClick={() => setAddMode((m) => !m)}
              className={`ag-btn ag-btn-sm ${
                addMode
                  ? '!border-[var(--accent-lime)] !bg-[var(--accent-lime-soft)] !text-[var(--accent-lime)] shadow-xs'
                  : 'ag-btn-secondary'
              }`}
              title="Click on the grid to append a new boundary vertex"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              {addMode ? 'Click Grid to Add (Active)' : 'Add Vertex Mode'}
            </button>
          )}
          {editable && (
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
              <span>Snap</span>
              <select
                aria-label="Grid snap increment"
                value={snapStep}
                onChange={(e) => setSnapStep(Number(e.target.value))}
                className="ag-input h-[27px] px-2 font-mono text-[11px]"
              >
                <option value={0}>Off</option>
                <option value={0.25}>0.25</option>
                <option value={0.5}>0.5</option>
                <option value={1}>1.0</option>
                <option value={2}>2.0</option>
              </select>
            </label>
          )}
          {comparisonVertices && comparisonVertices.length > 0 && (
            <div className="flex items-center gap-3 text-[11px] text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-4 rounded-xs border border-dashed border-[var(--brand-sage)] bg-[var(--poly-fill-comparison)]" />
                {comparisonLabel}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-4 rounded-xs border border-[var(--brand-forest)] bg-[var(--poly-fill)]" />
                {primaryLabel}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {hoverWorld && (
            <span className="mr-1 hidden rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)] sm:inline tabular-nums">
              X {hoverWorld.x.toFixed(2)} · Y {hoverWorld.y.toFixed(2)}
            </span>
          )}
          <button
            type="button"
            onClick={() =>
              setView((v) => ({ ...v, pixelsPerUnit: Math.min(220, v.pixelsPerUnit * 1.25) }))
            }
            aria-label="Zoom in"
            title="Zoom in"
            className="ag-btn ag-btn-secondary ag-btn-sm !px-1.5"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              setView((v) => ({ ...v, pixelsPerUnit: Math.max(3, v.pixelsPerUnit * 0.8) }))
            }
            aria-label="Zoom out"
            title="Zoom out"
            className="ag-btn ag-btn-secondary ag-btn-sm !px-1.5"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setView(computeFitView())}
            aria-label="Fit parcel to view"
            title="Fit parcel to view"
            className="ag-btn ag-btn-secondary ag-btn-sm"
          >
            <Maximize2 className="h-3 w-3" />
            Fit
          </button>
          <button
            type="button"
            onClick={() => setView((v) => ({ ...v, centerX: 0, centerY: 0 }))}
            aria-label="Center on origin (0,0)"
            title="Center on origin (0, 0)"
            className="ag-btn ag-btn-secondary ag-btn-sm !px-1.5"
          >
            <LocateFixed className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* SVG Geospatial Plot */}
      <div className="relative overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-plot)] shadow-[inset_0_1px_4px_rgba(13,42,26,0.04)]">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          tabIndex={0}
          role="img"
          aria-label="Interactive agricultural coordinate parcel map"
          onPointerDown={handlePointerDownBg}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onKeyDown={handleCanvasKeyDown}
          className={`w-full ${heightClass} touch-none outline-none ${
            addMode
              ? 'cursor-crosshair'
              : dragState?.kind === 'pan'
                ? 'cursor-grabbing'
                : 'cursor-grab'
          }`}
        >
          <defs>
            <linearGradient id="ag-poly-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--brand-emerald)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--accent-lime-bright)" stopOpacity="0.11" />
            </linearGradient>
            <pattern
              id="ag-crop-hatch"
              width="12"
              height="12"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(35)"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="12"
                stroke="var(--brand-forest)"
                strokeWidth="0.7"
                strokeOpacity="0.14"
              />
            </pattern>
            <marker
              id="ag-arrow-lime"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--accent-lime)" />
            </marker>
            <marker
              id="ag-arrow-forest"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--brand-forest)" />
            </marker>
          </defs>

          {/* Grid lines */}
          {gridLines.xTicks.map((x, idx) => {
            const { sx } = worldToSvg(x, 0);
            const isAxis = Math.abs(x) < 1e-9;
            const isMajor = idx % 2 === 0;
            return (
              <g key={`gx-${x}`}>
                <line
                  x1={sx}
                  y1={0}
                  x2={sx}
                  y2={SVG_H}
                  stroke={
                    isAxis
                      ? 'var(--grid-axis)'
                      : isMajor
                        ? 'var(--grid-major)'
                        : 'var(--grid-line)'
                  }
                  strokeWidth={isAxis ? 1.5 : isMajor ? 1.0 : 0.75}
                />
                {sx < SVG_W - 68 && (
                  <text
                    x={sx + 4}
                    y={Math.min(SVG_H - 8, Math.max(13, originSvg.sy - 5))}
                    fontSize="9.5"
                    fontFamily="IBM Plex Mono, monospace"
                    fill="var(--text-muted)"
                    stroke="var(--bg-plot)"
                    strokeWidth={3}
                    paintOrder="stroke"
                  >
                    {formatScalar(x, { decimals: 2 })}
                  </text>
                )}
              </g>
            );
          })}

          {gridLines.yTicks.map((y, idx) => {
            const { sy } = worldToSvg(0, y);
            const isAxis = Math.abs(y) < 1e-9;
            const isMajor = idx % 2 === 0;
            return (
              <g key={`gy-${y}`}>
                <line
                  x1={0}
                  y1={sy}
                  x2={SVG_W}
                  y2={sy}
                  stroke={
                    isAxis
                      ? 'var(--grid-axis)'
                      : isMajor
                        ? 'var(--grid-major)'
                        : 'var(--grid-line)'
                  }
                  strokeWidth={isAxis ? 1.5 : isMajor ? 1.0 : 0.75}
                />
                {!isAxis && sy > 26 && (
                  <text
                    x={Math.min(SVG_W - 32, Math.max(6, originSvg.sx + 6))}
                    y={sy - 3}
                    fontSize="9.5"
                    fontFamily="IBM Plex Mono, monospace"
                    fill="var(--text-muted)"
                    stroke="var(--bg-plot)"
                    strokeWidth={3}
                    paintOrder="stroke"
                  >
                    {formatScalar(y, { decimals: 2 })}
                  </text>
                )}
              </g>
            );
          })}

          {/* Origin Marker */}
          <circle
            cx={originSvg.sx}
            cy={originSvg.sy}
            r={3}
            fill="var(--bg-surface)"
            stroke="var(--grid-axis)"
            strokeWidth={1.3}
            pointerEvents="none"
          />

          {/* Axis Labels */}
          <text
            x={SVG_W - 50}
            y={Math.min(SVG_H - 20, Math.max(15, originSvg.sy - 8))}
            fontSize="10"
            fontWeight="600"
            fill="var(--text-secondary)"
            stroke="var(--bg-plot)"
            strokeWidth={3}
            paintOrder="stroke"
          >
            X ({coordScaleMeters}m)
          </text>
          <text
            x={Math.min(SVG_W - 60, Math.max(8, originSvg.sx + 9))}
            y={16}
            fontSize="10"
            fontWeight="600"
            fill="var(--text-secondary)"
            stroke="var(--bg-plot)"
            strokeWidth={3}
            paintOrder="stroke"
          >
            Y ({coordScaleMeters}m)
          </text>

          {/* Empty State Overlay inside Canvas */}
          {vertices.length === 0 && (
            <text
              x={SVG_W / 2}
              y={SVG_H / 2}
              textAnchor="middle"
              fontSize="12"
              fill="var(--text-muted)"
            >
              No boundary vertices — enable Add Vertex Mode or click Add Vertex
            </text>
          )}

          {/* Optional Bounding Box */}
          {showBoundingBox &&
            analysis.boundingBox &&
            (() => {
              const p1 = worldToSvg(analysis.boundingBox.minX, analysis.boundingBox.maxY);
              const p2 = worldToSvg(analysis.boundingBox.maxX, analysis.boundingBox.minY);
              return (
                <rect
                  x={p1.sx}
                  y={p1.sy}
                  width={Math.max(0, p2.sx - p1.sx)}
                  height={Math.max(0, p2.sy - p1.sy)}
                  fill="none"
                  stroke="var(--brand-sage)"
                  strokeWidth={1}
                  strokeDasharray="4 4"
                />
              );
            })()}

          {/* Optional Comparison (Before) Polygon */}
          {comparisonVertices &&
            comparisonVertices.length >= 2 &&
            (validCompHoles.length > 0 && comparisonVertices.length >= 3 ? (
              <g>
                <path
                  d={comparisonCompoundPath}
                  fill="var(--poly-fill-comparison)"
                  fillRule="evenodd"
                  stroke="var(--brand-sage)"
                  strokeWidth={1.7}
                  strokeDasharray="5 4"
                />
              </g>
            ) : (
              <polygon
                points={comparisonPointsAttr}
                fill="var(--poly-fill-comparison)"
                stroke="var(--brand-sage)"
                strokeWidth={1.7}
                strokeDasharray="5 4"
              />
            ))}

          {/* Primary Field Polygon (with true even-odd courtyard hole cutouts when present) */}
          {vertices.length >= 3 ? (
            <g>
              {analysis.isSimple && analysis.isValid && (
                <polygon
                  points={primaryPointsAttr}
                  fill="none"
                  stroke="var(--brand-emerald)"
                  strokeWidth={6}
                  strokeOpacity={0.14}
                  strokeLinejoin="round"
                />
              )}
              {hasHoleCutouts ? (
                <>
                  <path
                    d={primaryCompoundPath}
                    fillRule="evenodd"
                    fill={
                      !analysis.isSimple || !analysis.isValid
                        ? 'var(--poly-fill-err)'
                        : 'url(#ag-poly-grad)'
                    }
                    stroke="none"
                  />
                  {analysis.isSimple && analysis.isValid && (
                    <path
                      d={primaryCompoundPath}
                      fillRule="evenodd"
                      fill="url(#ag-crop-hatch)"
                      stroke="none"
                      pointerEvents="none"
                    />
                  )}
                  <polygon
                    points={primaryPointsAttr}
                    fill="none"
                    stroke={!analysis.isSimple ? 'var(--status-err)' : 'var(--brand-forest)'}
                    strokeWidth={2.4}
                    strokeLinejoin="round"
                  />
                </>
              ) : (
                <>
                  <polygon
                    points={primaryPointsAttr}
                    fill={!analysis.isSimple ? 'var(--poly-fill-err)' : 'url(#ag-poly-grad)'}
                    stroke={!analysis.isSimple ? 'var(--status-err)' : 'var(--brand-forest)'}
                    strokeWidth={2.4}
                    strokeLinejoin="round"
                  />
                  {analysis.isSimple && (
                    <polygon
                      points={primaryPointsAttr}
                      fill="url(#ag-crop-hatch)"
                      pointerEvents="none"
                    />
                  )}
                </>
              )}
              {(holes ?? []).map((holePts, hIdx) => {
                const holeStat = analysis.holes[hIdx];
                const holeBad = holeStat ? holeStat.issues.length > 0 : false;
                const isHoleActive = hIdx === activeRingIndex;
                if (holePts.length === 2) {
                  return (
                    <polyline
                      key={`hole-ring-${hIdx}`}
                      points={ringToSvgPoints(holePts)}
                      fill="none"
                      stroke={holeBad ? 'var(--status-err)' : 'var(--brand-sage)'}
                      strokeWidth={isHoleActive ? 2.1 : 1.5}
                      strokeDasharray="4 3"
                    />
                  );
                }
                if (holePts.length < 3) return null;
                return (
                  <g key={`hole-ring-${hIdx}`}>
                    <polygon
                      points={ringToSvgPoints(holePts)}
                      fill="none"
                      stroke={
                        holeBad
                          ? 'var(--status-err)'
                          : isHoleActive
                            ? 'var(--brand-forest)'
                            : 'var(--brand-sage)'
                      }
                      strokeWidth={isHoleActive ? 2.2 : 1.6}
                      strokeDasharray="4 3"
                      strokeLinejoin="round"
                    />
                    {holeStat?.centroid &&
                      (() => {
                        const hc = worldToSvg(holeStat.centroid.x, holeStat.centroid.y);
                        return (
                          <g pointerEvents="none">
                            <rect
                              x={hc.sx - 11}
                              y={hc.sy - 8}
                              width={22}
                              height={15}
                              rx={4}
                              fill="var(--bg-surface)"
                              fillOpacity={0.9}
                              stroke={holeBad ? 'var(--status-err)' : 'var(--border-strong)'}
                              strokeWidth={0.85}
                            />
                            <text
                              x={hc.sx}
                              y={hc.sy + 2.5}
                              textAnchor="middle"
                              fontSize="8.8"
                              fontWeight="600"
                              fontFamily="IBM Plex Mono, monospace"
                              fill={holeBad ? 'var(--status-err)' : 'var(--text-secondary)'}
                            >
                              C{hIdx + 1}
                            </text>
                          </g>
                        );
                      })()}
                  </g>
                );
              })}
            </g>
          ) : (
            vertices.length === 2 && (
              <polyline
                points={primaryPointsAttr}
                fill="none"
                stroke="var(--brand-forest)"
                strokeWidth={2.4}
              />
            )
          )}

          {/* Basis Vector Arrows (Transformation Studio) */}
          {basisVectors && (
            <g>
              {basisVectors.origE1 && (
                <line
                  x1={originSvg.sx}
                  y1={originSvg.sy}
                  x2={worldToSvg(basisVectors.origE1[0], basisVectors.origE1[1]).sx}
                  y2={worldToSvg(basisVectors.origE1[0], basisVectors.origE1[1]).sy}
                  stroke="var(--brand-sage)"
                  strokeWidth={1.35}
                  strokeDasharray="3 3"
                />
              )}
              {basisVectors.origE2 && (
                <line
                  x1={originSvg.sx}
                  y1={originSvg.sy}
                  x2={worldToSvg(basisVectors.origE2[0], basisVectors.origE2[1]).sx}
                  y2={worldToSvg(basisVectors.origE2[0], basisVectors.origE2[1]).sy}
                  stroke="var(--brand-sage)"
                  strokeWidth={1.35}
                  strokeDasharray="3 3"
                />
              )}
              <line
                x1={originSvg.sx}
                y1={originSvg.sy}
                x2={worldToSvg(basisVectors.e1[0], basisVectors.e1[1]).sx}
                y2={worldToSvg(basisVectors.e1[0], basisVectors.e1[1]).sy}
                stroke="var(--accent-lime)"
                strokeWidth={2.2}
                markerEnd="url(#ag-arrow-lime)"
              />
              <line
                x1={originSvg.sx}
                y1={originSvg.sy}
                x2={worldToSvg(basisVectors.e2[0], basisVectors.e2[1]).sx}
                y2={worldToSvg(basisVectors.e2[0], basisVectors.e2[1]).sy}
                stroke="var(--brand-forest)"
                strokeWidth={2.2}
                markerEnd="url(#ag-arrow-forest)"
              />
            </g>
          )}

          {/* Edge length labels */}
          {showEdgeLabels &&
            vertices.length >= 2 &&
            analysis.edges.map((edge, idx) => {
              const p1 = vertices[idx]!;
              const p2 = vertices[(idx + 1) % vertices.length]!;
              const mid = worldToSvg((p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
              const labelText = `${edge.lengthMeters.toFixed(1)}m`;
              const pillW = Math.max(44, labelText.length * 6.4 + 10);
              return (
                <g key={`edge-lbl-${idx}`} pointerEvents="none">
                  <rect
                    x={mid.sx - pillW / 2}
                    y={mid.sy - 9.5}
                    width={pillW}
                    height={17}
                    rx={4.5}
                    fill="var(--bg-surface)"
                    fillOpacity={0.95}
                    stroke="var(--border-strong)"
                    strokeWidth={0.85}
                  />
                  <text
                    x={mid.sx}
                    y={mid.sy + 2.2}
                    textAnchor="middle"
                    fontSize="9.2"
                    fontWeight="500"
                    fontFamily="IBM Plex Mono, monospace"
                    fill="var(--text-primary)"
                  >
                    {labelText}
                  </text>
                </g>
              );
            })}

          {/* Self-intersection and hole crossing warning markers */}
          {[...analysis.intersections, ...analysis.holeIntersections].map((hit, idx) => {
            const p = worldToSvg(hit.x, hit.y);
            return (
              <g key={`hit-${idx}`} pointerEvents="none">
                <circle
                  cx={p.sx}
                  cy={p.sy}
                  r={7.5}
                  fill="var(--status-err-bg)"
                  stroke="var(--status-err)"
                  strokeWidth={2}
                />
                <path
                  d={`M ${p.sx - 3} ${p.sy - 3} L ${p.sx + 3} ${p.sy + 3} M ${p.sx + 3} ${p.sy - 3} L ${p.sx - 3} ${p.sy + 3}`}
                  stroke="var(--status-err)"
                  strokeWidth={1.7}
                />
              </g>
            );
          })}

          {/* Area Centroid Marker */}
          {showCentroid &&
            analysis.centroid &&
            (() => {
              const cSvg = worldToSvg(analysis.centroid.x, analysis.centroid.y);
              return (
                <g pointerEvents="none">
                  <circle
                    cx={cSvg.sx}
                    cy={cSvg.sy}
                    r={10.5}
                    fill="var(--brand-emerald)"
                    fillOpacity={0.14}
                  />
                  <circle
                    cx={cSvg.sx}
                    cy={cSvg.sy}
                    r={6}
                    fill="var(--bg-surface)"
                    stroke="var(--brand-forest)"
                    strokeWidth={2}
                  />
                  <line
                    x1={cSvg.sx - 4}
                    y1={cSvg.sy}
                    x2={cSvg.sx + 4}
                    y2={cSvg.sy}
                    stroke="var(--brand-forest)"
                    strokeWidth={1.5}
                  />
                  <line
                    x1={cSvg.sx}
                    y1={cSvg.sy - 4}
                    x2={cSvg.sx}
                    y2={cSvg.sy + 4}
                    stroke="var(--brand-forest)"
                    strokeWidth={1.5}
                  />
                  <rect
                    x={cSvg.sx + 9}
                    y={cSvg.sy - 8.5}
                    width={18}
                    height={15}
                    rx={4}
                    fill="#14532d"
                  />
                  <text
                    x={cSvg.sx + 18}
                    y={cSvg.sy + 2}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="600"
                    fontFamily="IBM Plex Mono, monospace"
                    fill="#ffffff"
                  >
                    C
                  </text>
                </g>
              );
            })()}

          {/* Draggable Vertices */}
          {vertices.map((p, idx) => {
            const { sx, sy } = worldToSvg(p.x, p.y);
            const isSelected = p.id === selectedVertexId;
            const vLbl = p.label || `P${idx + 1}`;
            const lblW = Math.max(22, vLbl.length * 6.5 + 8);
            return (
              <g
                key={p.id}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelectVertex?.(p.id);
                  if (editable) {
                    svgRef.current?.setPointerCapture?.(e.pointerId);
                    setDragState({ kind: 'vertex', id: p.id, ringIndex: -1 });
                  }
                }}
                className={editable ? 'cursor-move' : 'cursor-pointer'}
              >
                <circle
                  cx={sx}
                  cy={sy}
                  r={12}
                  fill="transparent"
                />
                {isSelected && (
                  <circle
                    cx={sx}
                    cy={sy}
                    r={12}
                    fill="var(--poly-vertex-halo)"
                    stroke="var(--accent-lime-bright)"
                    strokeWidth={1.6}
                  />
                )}
                <circle
                  cx={sx}
                  cy={sy}
                  r={5.8}
                  fill={isSelected ? 'var(--accent-lime-bright)' : 'var(--bg-surface)'}
                  stroke={!analysis.isSimple ? 'var(--status-err)' : 'var(--brand-forest)'}
                  strokeWidth={2.2}
                />
                <circle
                  cx={sx}
                  cy={sy}
                  r={1.8}
                  fill={isSelected ? 'var(--brand-forest)' : 'var(--brand-emerald)'}
                />
                <rect
                  x={sx + 7}
                  y={sy - 18}
                  width={lblW}
                  height={16}
                  rx={4}
                  fill={isSelected ? '#14532d' : 'var(--bg-surface)'}
                  fillOpacity={0.95}
                  stroke={isSelected ? '#14532d' : 'var(--border-strong)'}
                  strokeWidth={0.85}
                />
                <text
                  x={sx + 11}
                  y={sy - 6.8}
                  textAnchor="start"
                  fontSize="9.5"
                  fontWeight="600"
                  fontFamily="IBM Plex Mono, monospace"
                  fill={isSelected ? '#ffffff' : 'var(--text-primary)'}
                >
                  {vLbl}
                </text>
              </g>
            );
          })}

          {/* Internal Courtyard Hole Vertices */}
          {(holes ?? []).map((holePts, hIdx) => {
            const isRingActive = hIdx === activeRingIndex;
            const holeBad = (analysis.holes[hIdx]?.issues.length ?? 0) > 0;
            return holePts.map((p, idx) => {
              const { sx, sy } = worldToSvg(p.x, p.y);
              const isSelected = p.id === selectedVertexId;
              const vLbl = p.label || `H${hIdx + 1}.${idx + 1}`;
              const lblW = Math.max(24, vLbl.length * 6.2 + 8);
              return (
                <g
                  key={p.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSelectVertex?.(p.id, hIdx);
                    if (editable) {
                      svgRef.current?.setPointerCapture?.(e.pointerId);
                      setDragState({ kind: 'vertex', id: p.id, ringIndex: hIdx });
                    }
                  }}
                  className={editable ? 'cursor-move' : 'cursor-pointer'}
                >
                  <circle cx={sx} cy={sy} r={10} fill="transparent" />
                  {isSelected && (
                    <circle
                      cx={sx}
                      cy={sy}
                      r={10}
                      fill="var(--poly-vertex-halo)"
                      stroke="var(--accent-lime-bright)"
                      strokeWidth={1.5}
                    />
                  )}
                  <circle
                    cx={sx}
                    cy={sy}
                    r={isRingActive || isSelected ? 4.8 : 3.6}
                    fill={isSelected ? 'var(--accent-lime-bright)' : 'var(--bg-surface)'}
                    stroke={holeBad ? 'var(--status-err)' : 'var(--brand-sage)'}
                    strokeWidth={1.8}
                  />
                  {(isRingActive || isSelected) && (
                    <>
                      <rect
                        x={sx + 6}
                        y={sy - 17}
                        width={lblW}
                        height={15}
                        rx={3.5}
                        fill={isSelected ? '#14532d' : 'var(--bg-surface)'}
                        fillOpacity={0.95}
                        stroke={isSelected ? '#14532d' : 'var(--border-strong)'}
                        strokeWidth={0.85}
                      />
                      <text
                        x={sx + 10}
                        y={sy - 6.5}
                        textAnchor="start"
                        fontSize="8.8"
                        fontWeight="600"
                        fontFamily="IBM Plex Mono, monospace"
                        fill={isSelected ? '#ffffff' : 'var(--text-primary)'}
                      >
                        {vLbl}
                      </text>
                    </>
                  )}
                </g>
              );
            });
          })}

          {/* Geospatial Scale Bar (Top-Right corner, clear of origin axes) */}
          <g pointerEvents="none" transform={`translate(${SVG_W - scaleBarPx - 22}, 22)`}>
            <rect
              x={-5}
              y={-13}
              width={scaleBarPx + 16}
              height={24}
              rx={5}
              fill="var(--bg-surface)"
              fillOpacity={0.9}
              stroke="var(--border-strong)"
              strokeWidth={0.85}
            />
            <path
              d={`M 3 1 V 5.5 H ${3 + scaleBarPx} V 1`}
              fill="none"
              stroke="var(--brand-forest)"
              strokeWidth={1.6}
            />
            <text
              x={3 + scaleBarPx / 2}
              y={-3}
              textAnchor="middle"
              fontSize="9"
              fontWeight="600"
              fontFamily="IBM Plex Mono, monospace"
              fill="var(--text-primary)"
            >
              {formatScalar(scaleBarMeters, { decimals: 1 })} m
            </text>
          </g>
        </svg>

        {/* Bottom HUD legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-[11px] text-[var(--text-muted)]">
          <span>
            {editable
              ? 'Drag vertices · Drag grid to pan · Scroll to zoom · Arrow keys nudge selected'
              : 'Read-only overlay · Drag grid to pan · Scroll to zoom'}
          </span>
          <span className="rounded bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--text-secondary)] tabular-nums border border-[var(--border-hairline)]">
            1 unit = {coordScaleMeters} m · Step {formatScalar(gridLines.step)}
          </span>
        </div>
      </div>
    </div>
  );
};
