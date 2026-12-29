import React, { useMemo, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import type { AreaUnit, FieldParcel, NumberDisplayMode, TransformStep } from '../types/agrimatrix';
import {
  AREA_UNIT_LABELS,
  analyzePolygon,
  applyMatrixToPoints,
  composeTransforms,
  getAreaInUnit,
} from '../engine/geometry';
import { computeDeterminant } from '../engine/matrix';
import { formatRational, formatScalar, parseNumberOrFraction } from '../engine/rational';
import { copyTextToClipboard, downloadTextFile, toCSV } from '../utils/storage';
import { Badge } from '../components/ui/Badge';
import { ModuleHeader } from '../components/ui/ModuleHeader';
import { PanelCard } from '../components/ui/PanelCard';

interface LandAnalyticsModuleProps {
  field: FieldParcel;
  transforms: TransformStep[];
  preferredUnit: AreaUnit;
  displayMode: NumberDisplayMode;
}

export const LandAnalyticsModule: React.FC<LandAnalyticsModuleProps> = ({
  field,
  transforms,
  preferredUnit,
  displayMode,
}) => {
  const [scaleTestMatrix, setScaleTestMatrix] = useState<[string, string, string, string]>([
    '2',
    '0.5',
    '0',
    '1.5',
  ]);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const analysis = useMemo(
    () => analyzePolygon(field.vertices, field.coordScaleMeters, field.holes),
    [field.vertices, field.coordScaleMeters, field.holes]
  );

  const composed = useMemo(() => composeTransforms(transforms), [transforms]);

  const testMatrixParsed = useMemo(
    () => scaleTestMatrix.map((s) => parseNumberOrFraction(s)),
    [scaleTestMatrix]
  );

  const testMatrixErrors = useMemo(
    () => testMatrixParsed.map((p) => Boolean(p.error) || !Number.isFinite(p.value)),
    [testMatrixParsed]
  );
  const hasTestMatrixError = testMatrixErrors.some(Boolean);

  const numericTest2x2 = useMemo(() => {
    const vals = testMatrixParsed.map((p) => (Number.isFinite(p.value) && !p.error ? p.value : 0));
    return [
      [vals[0]!, vals[1]!],
      [vals[2]!, vals[3]!],
    ];
  }, [testMatrixParsed]);

  const testDet = useMemo(() => computeDeterminant(numericTest2x2).value, [numericTest2x2]);

  const testTransformedAnalysis = useMemo(() => {
    const m3 = [
      [numericTest2x2[0]![0]!, numericTest2x2[0]![1]!, 0],
      [numericTest2x2[1]![0]!, numericTest2x2[1]![1]!, 0],
      [0, 0, 1],
    ];
    const pts = applyMatrixToPoints(field.vertices, m3);
    const holes = field.holes?.map((ring) => applyMatrixToPoints(ring, m3));
    return analyzePolygon(pts, field.coordScaleMeters, holes);
  }, [numericTest2x2, field.vertices, field.coordScaleMeters, field.holes]);

  const syncWithStudio = () => {
    const l = composed.linear2x2;
    setScaleTestMatrix([
      formatScalar(l[0]![0]!, { decimals: 4 }),
      formatScalar(l[0]![1]!, { decimals: 4 }),
      formatScalar(l[1]![0]!, { decimals: 4 }),
      formatScalar(l[1]![1]!, { decimals: 4 }),
    ]);
  };

  const handleDownloadCSV = () => {
    const csv = toCSV(
      [
        'Edge_Index',
        'From',
        'To',
        'dx',
        'dy',
        'Length_Grid',
        'Length_Meters',
        'Bearing_Deg',
        'Cross_x1y2_minus_x2y1',
      ],
      analysis.edges.map((e, i) => [
        i + 1,
        e.fromLabel,
        e.toLabel,
        e.dx,
        e.dy,
        e.lengthGrid.toFixed(6),
        e.lengthMeters.toFixed(4),
        e.bearingDeg.toFixed(2),
        analysis.shoelaceRows[i]?.crossTerm ?? 0,
      ])
    );
    downloadTextFile(`${field.id}-analytics.csv`, csv, 'text/csv;charset=utf-8');
  };

  const handleDownloadJSON = () => {
    const payload = {
      parcel: field.name,
      scaleMetersPerUnit: field.coordScaleMeters,
      analysis: {
        isValid: analysis.isValid,
        winding: analysis.winding,
        areaGrid: analysis.areaGrid,
        outerAreaGrid: analysis.outerAreaGrid,
        holesAreaGrid: analysis.holesAreaGrid,
        holeCount: analysis.holeCount,
        conversions: analysis.conversions,
        perimeterMeters: analysis.perimeterMeters,
        holesPerimeterMeters: analysis.holesPerimeterMeters,
        totalPerimeterMeters: analysis.totalPerimeterMeters,
        centroid: analysis.centroid,
        vertexMean: analysis.vertexMean,
        edges: analysis.edges,
        holes: analysis.holes,
        interiorAnglesDeg: analysis.interiorAnglesDeg,
      },
    };
    downloadTextFile(
      `${field.id}-analytics.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
  };

  const handleCopyReport = async () => {
    const lines = [
      `AgriMatrix Land Analytics Report — ${field.name}`,
      `Scale: 1 grid unit = ${field.coordScaleMeters} m`,
      `Area: ${analysis.conversions.ha.toFixed(4)} ha | ${analysis.conversions.ac.toFixed(4)} ac | ${analysis.conversions.m2.toFixed(2)} m²`,
      ...(analysis.holeCount > 0
        ? [
            `Outer Area: ${analysis.outerConversions.m2.toFixed(2)} m² | Courtyard Holes (${analysis.holeCount}): −${analysis.holesConversions.m2.toFixed(2)} m²`,
            `Outer Perimeter: ${analysis.perimeterMeters.toFixed(2)} m | Internal Courtyard Perimeter: ${analysis.holesPerimeterMeters.toFixed(2)} m`,
          ]
        : [`Perimeter: ${analysis.perimeterMeters.toFixed(2)} m`]),
      `Centroid: ${analysis.centroid ? `(${analysis.centroid.x.toFixed(4)}, ${analysis.centroid.y.toFixed(4)})` : 'N/A'}`,
      `Winding: ${analysis.winding} | Valid: ${analysis.isValid}`,
    ];
    const ok = await copyTextToClipboard(lines.join('\n'));
    if (ok) {
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 1500);
    }
  };

  const unitInfo = AREA_UNIT_LABELS[preferredUnit];
  const angleSum = analysis.interiorAnglesDeg.reduce((a, b) => a + b, 0);
  const expectedAngleSum = analysis.vertexCount >= 3 ? (analysis.vertexCount - 2) * 180 : 0;

  return (
    <div className="space-y-4">
      <ModuleHeader
        category="LAE Module 3 · Determinants & Area"
        title={`Land Survey Analytics — ${field.name}`}
        subtitle="Exact Shoelace determinant breakdown, boundary geometry, centroid mechanics, and unit conversions."
        actions={
          <>
            <button
              type="button"
              onClick={handleCopyReport}
              className="ag-btn ag-btn-secondary"
            >
              {copiedSummary ? (
                <Check className="h-3.5 w-3.5 text-[var(--status-ok)]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedSummary ? 'Copied' : 'Copy Summary'}
            </button>
            <button type="button" onClick={handleDownloadCSV} className="ag-btn ag-btn-secondary">
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
            <button type="button" onClick={handleDownloadJSON} className="ag-btn ag-btn-primary">
              <Download className="h-3.5 w-3.5" /> JSON
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <PanelCard
          title="Multi-Unit Area Conversions"
          subtitle={`Grid scale: 1 coordinate unit = ${field.coordScaleMeters} m (1 grid² = ${field.coordScaleMeters ** 2} m²)`}
          className="lg:col-span-6"
        >
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {(Object.keys(AREA_UNIT_LABELS) as AreaUnit[]).map((u) => {
              const info = AREA_UNIT_LABELS[u];
              const val = getAreaInUnit(analysis.conversions, u);
              const isPref = u === preferredUnit;
              return (
                <div
                  key={u}
                  className={`rounded-md border p-2.5 ${
                    isPref
                      ? 'border-[var(--accent-lime)] bg-[var(--accent-lime-soft)]/50'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span className="truncate">{info.name}</span>
                    <span className="font-mono font-semibold">{info.symbol}</span>
                  </div>
                  <div className="mt-1 font-mono text-[15px] font-semibold text-[var(--text-primary)] tabular-nums">
                    {val >= 1000 ? val.toFixed(1) : val >= 1 ? val.toFixed(4) : val.toFixed(6)}
                  </div>
                </div>
              );
            })}
            <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5">
              <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                <span>Grid Area</span>
                <span className="font-mono font-semibold">u²</span>
              </div>
              <div className="mt-1 font-mono text-[15px] font-semibold text-[var(--text-primary)] tabular-nums">
                {analysis.exactAreaGrid && displayMode !== 'decimal'
                  ? formatRational(analysis.exactAreaGrid)
                  : analysis.areaGrid.toFixed(4)}
              </div>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
            <Badge tone={analysis.exactAreaGrid ? 'ok' : 'neutral'}>
              {analysis.exactAreaGrid ? 'Exact Rational Grid Area' : '≈ Numerical Area'}
            </Badge>
            <span>
              Primary ({unitInfo.symbol}):{' '}
              <strong className="font-mono text-[var(--text-primary)]">
                {getAreaInUnit(analysis.conversions, preferredUnit).toFixed(4)} {unitInfo.symbol}
              </strong>
            </span>
          </div>
          {analysis.holeCount > 0 && (
            <div className="mt-3 grid grid-cols-2 gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 p-2.5 text-xs sm:grid-cols-4">
              <div>
                <div className="text-[10.5px] text-[var(--text-muted)]">Outer Area</div>
                <div className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                  {analysis.outerConversions.m2.toFixed(2)} m²
                </div>
              </div>
              <div>
                <div className="text-[10.5px] text-[var(--text-muted)]">
                  Courtyards ({analysis.holeCount})
                </div>
                <div className="font-mono font-semibold text-[var(--status-warn)] tabular-nums">
                  −{analysis.holesConversions.m2.toFixed(2)} m²
                </div>
              </div>
              <div>
                <div className="text-[10.5px] text-[var(--text-muted)]">Outer Perim</div>
                <div className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                  {analysis.perimeterMeters.toFixed(2)} m
                </div>
              </div>
              <div>
                <div className="text-[10.5px] text-[var(--text-muted)]">Internal Perim</div>
                <div className="font-mono font-semibold text-[var(--text-secondary)] tabular-nums">
                  {analysis.holesPerimeterMeters.toFixed(2)} m
                </div>
              </div>
            </div>
          )}
        </PanelCard>

        <PanelCard
          title="Centroid vs Vertex Mean & Bounding Box"
          subtitle="C = (1 / 6A) Σ (Pᵢ + Pᵢ₊₁)(xᵢyᵢ₊₁ − xᵢ₊₁yᵢ)"
          tooltip="The polygon area centroid weights each triangle by its signed area, whereas the vertex arithmetic mean simply averages corner coordinates and shifts toward clustered vertices."
          className="lg:col-span-6"
        >
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">
                Area-Weighted Centroid
              </div>
              <div className="mt-1 font-mono text-sm font-semibold text-[var(--brand-forest)] tabular-nums">
                {analysis.centroid
                  ? `(${analysis.centroid.x.toFixed(4)}, ${analysis.centroid.y.toFixed(4)})`
                  : `Undefined (${!analysis.isSimple ? 'Self-intersecting boundary' : 'Zero area'})`}
              </div>
              {analysis.centroid && (
                <div className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                  ({(analysis.centroid.x * field.coordScaleMeters).toFixed(2)} m,{' '}
                  {(analysis.centroid.y * field.coordScaleMeters).toFixed(2)} m)
                </div>
              )}
            </div>

            <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">
                Simple Vertex Mean
              </div>
              <div className="mt-1 font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                {analysis.vertexMean
                  ? `(${analysis.vertexMean.x.toFixed(4)}, ${analysis.vertexMean.y.toFixed(4)})`
                  : '—'}
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                Differs on asymmetric or concave shapes
              </div>
            </div>

            <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">
                Bounding Span (W × H)
              </div>
              <div className="mt-1 font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                {analysis.boundingBox
                  ? `${(analysis.boundingBox.width * field.coordScaleMeters).toFixed(1)} m × ${(
                      analysis.boundingBox.height * field.coordScaleMeters
                    ).toFixed(1)} m`
                  : '—'}
              </div>
            </div>

            <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">
                Interior Angles Check
              </div>
              <div className="mt-1 font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                {analysis.interiorAnglesDeg.length > 0 ? `${angleSum.toFixed(2)}°` : 'Undefined'}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                {analysis.interiorAnglesDeg.length > 0
                  ? `Expected (n−2)·180° = ${expectedAngleSum.toFixed(0)}°`
                  : 'Requires simple non-degenerate polygon'}
              </div>
            </div>
          </div>
        </PanelCard>
      </div>

      <PanelCard
        title="Determinant-Based Area Scaling Theorem"
        subtitle="Verify Area(A · P) = |det(A)| × Area(P) directly against independent Shoelace evaluation"
        actions={
          <button type="button" onClick={syncWithStudio} className="ag-btn ag-btn-secondary ag-btn-sm">
            Sync Matrix from Transform Studio
          </button>
        }
      >
        <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-3">
          <div>
            <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">
              2×2 Linear Matrix A
            </div>
            <div className="grid w-40 grid-cols-2 gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-2">
              {scaleTestMatrix.map((val, idx) => (
                <input
                  key={idx}
                  type="text"
                  inputMode="decimal"
                  value={val}
                  onChange={(e) => {
                    const next = [...scaleTestMatrix] as [string, string, string, string];
                    next[idx] = e.target.value;
                    setScaleTestMatrix(next);
                  }}
                  aria-label={`Test matrix entry ${idx + 1}`}
                  className={`ag-input px-2 py-1 text-center font-mono text-xs tabular-nums ${
                    testMatrixErrors[idx]
                      ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]'
                      : ''
                  }`}
                />
              ))}
            </div>
            {hasTestMatrixError && (
              <div className="mt-1.5 text-[11px] text-[var(--status-err)]">
                Enter valid numbers or fractions in all 4 entries.
              </div>
            )}
          </div>

          <div className="space-y-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 text-xs">
            <div className="text-[var(--text-muted)]">Determinant Factor</div>
            <div className="font-mono text-base font-semibold text-[var(--text-primary)] tabular-nums">
              {hasTestMatrixError
                ? 'Invalid input'
                : `det(A) = ${formatScalar(testDet, { decimals: 4 })}`}
            </div>
            <div className="font-mono text-[11px] text-[var(--text-secondary)]">
              {hasTestMatrixError
                ? 'Fix 2×2 entries above'
                : `|det(A)| · Area(P) = ${(Math.abs(testDet) * analysis.areaGrid).toFixed(4)} grid²`}
            </div>
          </div>

          <div className="space-y-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 text-xs">
            <div className="text-[var(--text-muted)]">Independent Shoelace(A·P)</div>
            <div className="font-mono text-base font-semibold text-[var(--brand-forest)] tabular-nums">
              {hasTestMatrixError ? '—' : `${testTransformedAnalysis.areaGrid.toFixed(4)} grid²`}
            </div>
            <div className="font-mono text-[11px] text-[var(--status-ok)]">
              {hasTestMatrixError
                ? 'Awaiting valid 2×2 matrix'
                : `Discrepancy: ${Math.abs(
                    testTransformedAnalysis.areaGrid - Math.abs(testDet) * analysis.areaGrid
                  ).toExponential(2)}`}
            </div>
          </div>
        </div>
      </PanelCard>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <PanelCard
          title="Shoelace 2×2 Determinant Breakdown"
          subtitle="Area = ½ | Σ det([xᵢ, xᵢ₊₁; yᵢ, yᵢ₊₁]) |"
        >
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-[11px] text-[var(--text-muted)]">
                  <th className="py-1.5 pr-2 text-left">Edge</th>
                  <th className="px-2 py-1.5 text-right">(xᵢ, yᵢ)</th>
                  <th className="px-2 py-1.5 text-right">(xᵢ₊₁, yᵢ₊₁)</th>
                  <th className="py-1.5 pl-2 text-right">xᵢyᵢ₊₁ − xᵢ₊₁yᵢ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)] font-mono tabular-nums">
                {analysis.shoelaceRows.map((row) => (
                  <tr key={row.index}>
                    <td className="py-1.5 pr-2 font-semibold text-[var(--text-primary)]">
                      {row.p1Label}→{row.p2Label}
                    </td>
                    <td className="px-2 py-1.5 text-right text-[var(--text-secondary)]">
                      ({formatScalar(row.x1, { decimals: 2 })}, {formatScalar(row.y1, { decimals: 2 })})
                    </td>
                    <td className="px-2 py-1.5 text-right text-[var(--text-secondary)]">
                      ({formatScalar(row.x2, { decimals: 2 })}, {formatScalar(row.y2, { decimals: 2 })})
                    </td>
                    <td className="py-1.5 pl-2 text-right text-[var(--text-primary)]">
                      {row.exactCrossTerm && displayMode !== 'decimal'
                        ? formatRational(row.exactCrossTerm)
                        : formatScalar(row.crossTerm, { decimals: 4 })}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[var(--border-strong)] font-mono font-semibold">
                  <td colSpan={3} className="py-2 text-right text-[var(--text-secondary)]">
                    ½ × |Σ terms| =
                  </td>
                  <td className="py-2 pl-2 text-right text-[var(--brand-forest)]">
                    {analysis.exactAreaGrid && displayMode !== 'decimal'
                      ? `${formatRational(analysis.exactAreaGrid)} grid²`
                      : `${analysis.areaGrid.toFixed(4)} grid²`}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </PanelCard>

        <PanelCard
          title="Boundary Segments & Interior Angles"
          subtitle="Euclidean lengths √(Δx² + Δy²), compass bearings, and vertex corner angles"
        >
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-[11px] text-[var(--text-muted)]">
                  <th className="py-1.5 pr-2 text-left">Segment</th>
                  <th className="px-2 py-1.5 text-right">Length (m)</th>
                  <th className="px-2 py-1.5 text-right">Bearing</th>
                  <th className="py-1.5 pl-2 text-right">Vertex Angle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)] font-mono tabular-nums">
                {analysis.edges.map((e, i) => (
                  <tr key={e.index}>
                    <td className="py-1.5 pr-2 font-semibold text-[var(--text-primary)]">
                      {e.fromLabel}→{e.toLabel}
                    </td>
                    <td className="px-2 py-1.5 text-right text-[var(--text-primary)]">
                      {e.lengthMeters.toFixed(2)} m
                    </td>
                    <td className="px-2 py-1.5 text-right text-[var(--text-secondary)]">
                      {e.bearingDeg.toFixed(1)}°
                    </td>
                    <td className="py-1.5 pl-2 text-right text-[var(--text-secondary)]">
                      {analysis.interiorAnglesDeg[i] !== undefined
                        ? `${e.fromLabel}: ${analysis.interiorAnglesDeg[i]!.toFixed(1)}°`
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </PanelCard>
      </div>
    </div>
  );
};
