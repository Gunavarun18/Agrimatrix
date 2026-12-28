import type { AreaUnit, Point2D, Rational, TransformStep } from '../types/agrimatrix';
import {
  computeDeterminant,
  computeInverse,
  matrixMaxAbs,
  multiplyMatrices,
} from './matrix';
import { R_ONE, R_ZERO, absR, addR, divR, mulR, numberToExactRational, subR } from './rational';

export interface EdgeMetric {
  index: number;
  fromLabel: string;
  toLabel: string;
  dx: number;
  dy: number;
  lengthGrid: number;
  lengthMeters: number;
  bearingDeg: number;
}

export interface ShoelaceRow {
  index: number;
  p1Label: string;
  p2Label: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  crossTerm: number;
  exactCrossTerm: Rational | null;
}

export interface IntersectionPoint {
  edgeA: number;
  edgeB: number;
  x: number;
  y: number;
}

export interface AreaConversions {
  m2: number;
  ha: number;
  ac: number;
  km2: number;
  ft2: number;
}

export interface PolygonAnalysis {
  isValid: boolean;
  isSimple: boolean;
  isDegenerate: boolean;
  issues: string[];
  vertexCount: number;
  signedAreaGrid: number;
  areaGrid: number;
  exactAreaGrid: Rational | null;
  winding: 'CCW' | 'CW' | 'degenerate';
  perimeterGrid: number;
  perimeterMeters: number;
  centroid: { x: number; y: number } | null;
  vertexMean: { x: number; y: number } | null;
  boundingBox: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    width: number;
    height: number;
  } | null;
  edges: EdgeMetric[];
  interiorAnglesDeg: number[];
  shoelaceRows: ShoelaceRow[];
  intersections: IntersectionPoint[];
  conversions: AreaConversions;
}

export const AREA_UNIT_LABELS: Record<AreaUnit, { symbol: string; name: string }> = {
  m2: { symbol: 'm²', name: 'Square Meters' },
  ha: { symbol: 'ha', name: 'Hectares' },
  ac: { symbol: 'ac', name: 'Acres' },
  km2: { symbol: 'km²', name: 'Square Kilometers' },
  ft2: { symbol: 'ft²', name: 'Square Feet' },
};

const SQ_METERS_PER_HECTARE = 10_000;
const SQ_METERS_PER_ACRE = 4_046.8564224;
const SQ_METERS_PER_KM2 = 1_000_000;
const SQ_METERS_PER_FT2 = 0.09290304;

export function convertAreaFromSquareMeters(m2: number): AreaConversions {
  return {
    m2,
    ha: m2 / SQ_METERS_PER_HECTARE,
    ac: m2 / SQ_METERS_PER_ACRE,
    km2: m2 / SQ_METERS_PER_KM2,
    ft2: m2 / SQ_METERS_PER_FT2,
  };
}

export function getAreaInUnit(conversions: AreaConversions, unit: AreaUnit): number {
  return conversions[unit];
}

function orientation(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function onSegment(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  px: number,
  py: number,
  tol: number
): boolean {
  return (
    px <= Math.max(ax, bx) + tol &&
    px >= Math.min(ax, bx) - tol &&
    py <= Math.max(ay, by) + tol &&
    py >= Math.min(ay, by) - tol
  );
}

function segmentIntersection(
  p1: Point2D,
  p2: Point2D,
  p3: Point2D,
  p4: Point2D
): { x: number; y: number } | null {
  const d1x = p2.x - p1.x;
  const d1y = p2.y - p1.y;
  const d2x = p4.x - p3.x;
  const d2y = p4.y - p3.y;
  const len1 = Math.hypot(d1x, d1y);
  const len2 = Math.hypot(d2x, d2y);
  if (len1 === 0 || len2 === 0) return null;

  const denom = d1x * d2y - d1y * d2x;
  const areaRef = len1 * len2;
  const segTol = 1e-10 * Math.max(len1, len2);

  if (Math.abs(denom) <= 1e-11 * areaRef) {
    // Parallel or collinear: check overlap
    const o1 = orientation(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y);
    if (Math.abs(o1) <= 1e-10 * areaRef) {
      if (onSegment(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y, segTol)) return { x: p3.x, y: p3.y };
      if (onSegment(p1.x, p1.y, p2.x, p2.y, p4.x, p4.y, segTol)) return { x: p4.x, y: p4.y };
      if (onSegment(p3.x, p3.y, p4.x, p4.y, p1.x, p1.y, segTol)) return { x: p1.x, y: p1.y };
    }
    return null;
  }

  const t = ((p3.x - p1.x) * d2y - (p3.y - p1.y) * d2x) / denom;
  const u = ((p3.x - p1.x) * d1y - (p3.y - p1.y) * d1x) / denom;

  if (t >= -1e-9 && t <= 1 + 1e-9 && u >= -1e-9 && u <= 1 + 1e-9) {
    return {
      x: p1.x + t * d1x,
      y: p1.y + t * d1y,
    };
  }
  return null;
}

/**
 * Analyze polygon geometry using the Shoelace formula, edge distances, interior angles,
 * area centroid, and topological self-intersection / degeneracy checks.
 */
export function analyzePolygon(vertices: Point2D[], coordScaleMeters = 10): PolygonAnalysis {
  const issues: string[] = [];
  const scale = Number.isFinite(coordScaleMeters) && coordScaleMeters > 0 ? coordScaleMeters : 1;

  if (vertices.length === 0) {
    return {
      isValid: false,
      isSimple: false,
      isDegenerate: true,
      issues: ['No vertices defined. Add at least 3 vertices to form a field polygon.'],
      vertexCount: 0,
      signedAreaGrid: 0,
      areaGrid: 0,
      exactAreaGrid: R_ZERO,
      winding: 'degenerate',
      perimeterGrid: 0,
      perimeterMeters: 0,
      centroid: null,
      vertexMean: null,
      boundingBox: null,
      edges: [],
      interiorAnglesDeg: [],
      shoelaceRows: [],
      intersections: [],
      conversions: convertAreaFromSquareMeters(0),
    };
  }

  let hasNonFinite = false;
  for (let i = 0; i < vertices.length; i++) {
    const v = vertices[i]!;
    if (!Number.isFinite(v.x) || !Number.isFinite(v.y)) {
      hasNonFinite = true;
      issues.push(`Vertex ${v.label || `P${i + 1}`} has non-finite coordinates.`);
    }
  }

  if (hasNonFinite) {
    return {
      isValid: false,
      isSimple: false,
      isDegenerate: true,
      issues,
      vertexCount: vertices.length,
      signedAreaGrid: 0,
      areaGrid: 0,
      exactAreaGrid: null,
      winding: 'degenerate',
      perimeterGrid: 0,
      perimeterMeters: 0,
      centroid: null,
      vertexMean: null,
      boundingBox: null,
      edges: [],
      interiorAnglesDeg: [],
      shoelaceRows: [],
      intersections: [],
      conversions: convertAreaFromSquareMeters(0),
    };
  }

  if (vertices.length < 3) {
    issues.push(
      `At least 3 vertices are required to compute polygon area (currently ${vertices.length}).`
    );
  }

  const n = vertices.length;
  const edges: EdgeMetric[] = [];
  const shoelaceRows: ShoelaceRow[] = [];
  let sumCross = 0;
  let exactSumCross: Rational | null = R_ZERO;
  let perimeterGrid = 0;

  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  let meanX = 0,
    meanY = 0;
  let coordMaxAbs = 0;

  for (let i = 0; i < n; i++) {
    const p1 = vertices[i]!;
    const p2 = vertices[(i + 1) % n]!;
    minX = Math.min(minX, p1.x);
    maxX = Math.max(maxX, p1.x);
    minY = Math.min(minY, p1.y);
    maxY = Math.max(maxY, p1.y);
    coordMaxAbs = Math.max(coordMaxAbs, Math.abs(p1.x), Math.abs(p1.y));
    meanX += p1.x;
    meanY += p1.y;

    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    perimeterGrid += len;

    // Geographic-style bearing: 0° = +Y (North), 90° = +X (East)
    const bearingRad = Math.atan2(dx, dy);
    const bearingDeg = ((bearingRad * 180) / Math.PI + 360) % 360;

    edges.push({
      index: i,
      fromLabel: p1.label || `P${i + 1}`,
      toLabel: p2.label || `P${((i + 1) % n) + 1}`,
      dx,
      dy,
      lengthGrid: len,
      lengthMeters: len * scale,
      bearingDeg,
    });

    const cross = p1.x * p2.y - p2.x * p1.y;
    sumCross += cross;

    let exactCross: Rational | null = null;
    const rx1 = numberToExactRational(p1.x);
    const ry1 = numberToExactRational(p1.y);
    const rx2 = numberToExactRational(p2.x);
    const ry2 = numberToExactRational(p2.y);
    if (rx1 && ry1 && rx2 && ry2) {
      exactCross = subR(mulR(rx1, ry2), mulR(rx2, ry1));
      if (exactSumCross) exactSumCross = addR(exactSumCross, exactCross);
    } else {
      exactSumCross = null;
    }

    shoelaceRows.push({
      index: i,
      p1Label: p1.label || `P${i + 1}`,
      p2Label: p2.label || `P${((i + 1) % n) + 1}`,
      x1: p1.x,
      y1: p1.y,
      x2: p2.x,
      y2: p2.y,
      crossTerm: cross,
      exactCrossTerm: exactCross,
    });
  }

  // Scale-relative duplicate / zero-length edge detection
  const avgEdge = perimeterGrid / Math.max(1, n);
  const dupEdgeTol = Math.max(1e-12 * coordMaxAbs, 1e-10 * avgEdge);
  let hasDuplicateEdge = false;
  if (n >= 2) {
    for (const e of edges) {
      if (e.lengthGrid <= dupEdgeTol) {
        hasDuplicateEdge = true;
        issues.push(
          `Duplicate or zero-length edge between ${e.fromLabel} and ${e.toLabel}.`
        );
      }
    }
  }

  const signedAreaGrid = 0.5 * sumCross;
  const areaGrid = Math.abs(signedAreaGrid);
  const twoR: Rational = { num: 2n, den: 1n };
  const exactAreaGrid = exactSumCross ? absR(divR(exactSumCross, twoR)) : null;

  // Dimensionless isoperimetric check: area <= 1e-11 * P^2 handles both tiny and large parcels accurately
  const areaDegenerateTol = perimeterGrid === 0 ? 0 : 1e-11 * perimeterGrid * perimeterGrid;
  const isDegenerate = n < 3 || perimeterGrid === 0 || areaGrid <= areaDegenerateTol;
  if (n >= 3 && isDegenerate) {
    issues.push('Degenerate polygon: vertices are collinear or enclosure has zero net area.');
  }

  // Self-intersection test across all non-adjacent edge pairs
  const intersections: IntersectionPoint[] = [];
  if (n >= 4) {
    for (let i = 0; i < n; i++) {
      if (edges[i]!.lengthGrid <= dupEdgeTol) continue;
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue; // adjacent wraparound pair
        if (edges[j]!.lengthGrid <= dupEdgeTol) continue;
        const hit = segmentIntersection(
          vertices[i]!,
          vertices[(i + 1) % n]!,
          vertices[j]!,
          vertices[(j + 1) % n]!
        );
        if (hit) {
          intersections.push({ edgeA: i, edgeB: j, x: hit.x, y: hit.y });
        }
      }
    }
  }

  const isSimple = intersections.length === 0;
  if (!isSimple) {
    issues.push(
      `Self-intersecting boundary detected (${intersections.length} crossing${intersections.length > 1 ? 's' : ''}). Signed Shoelace area cancels opposite-wound loops; area centroid and interior angles are undefined until vertices are reordered into a simple polygon.`
    );
  }

  const winding: 'CCW' | 'CW' | 'degenerate' = isDegenerate
    ? 'degenerate'
    : signedAreaGrid > 0
      ? 'CCW'
      : 'CW';

  // Area-weighted centroid is only mathematically well-defined for simple, non-degenerate polygons
  let centroid: { x: number; y: number } | null = null;
  if (n >= 3 && isSimple && !isDegenerate && !hasDuplicateEdge) {
    let cxSum = 0;
    let cySum = 0;
    for (let i = 0; i < n; i++) {
      const p1 = vertices[i]!;
      const p2 = vertices[(i + 1) % n]!;
      const cross = p1.x * p2.y - p2.x * p1.y;
      cxSum += (p1.x + p2.x) * cross;
      cySum += (p1.y + p2.y) * cross;
    }
    const factor = 1 / (6 * signedAreaGrid);
    centroid = { x: cxSum * factor, y: cySum * factor };
  }

  // Interior angles are only well-defined for simple non-degenerate boundaries without duplicate vertices
  const interiorAnglesDeg: number[] = [];
  if (n >= 3 && isSimple && !isDegenerate && !hasDuplicateEdge) {
    for (let i = 0; i < n; i++) {
      const prev = vertices[(i - 1 + n) % n]!;
      const curr = vertices[i]!;
      const next = vertices[(i + 1) % n]!;
      const ux = prev.x - curr.x;
      const uy = prev.y - curr.y;
      const vx = next.x - curr.x;
      const vy = next.y - curr.y;
      const dot = ux * vx + uy * vy;
      const det = winding === 'CW' ? ux * vy - uy * vx : vx * uy - vy * ux;
      let deg = (Math.atan2(det, dot) * 180) / Math.PI;
      if (deg < 0) deg += 360;
      interiorAnglesDeg.push(deg);
    }
  }

  const areaMetersSq = areaGrid * scale * scale;
  const conversions = convertAreaFromSquareMeters(areaMetersSq);

  return {
    isValid: issues.length === 0,
    isSimple,
    isDegenerate,
    issues,
    vertexCount: n,
    signedAreaGrid,
    areaGrid,
    exactAreaGrid,
    winding,
    perimeterGrid,
    perimeterMeters: perimeterGrid * scale,
    centroid,
    vertexMean: { x: meanX / n, y: meanY / n },
    boundingBox: {
      minX,
      maxX,
      minY,
      maxY,
      width: maxX - minX,
      height: maxY - minY,
    },
    edges,
    interiorAnglesDeg,
    shoelaceRows,
    intersections,
    conversions,
  };
}

/**
 * Build a 3×3 homogeneous affine transformation matrix for a TransformStep.
 */
export function buildTransformMatrix3x3(step: TransformStep): number[][] {
  switch (step.type) {
    case 'rotation': {
      const rad = (step.angleDeg * Math.PI) / 180;
      const c = Math.cos(rad);
      const s = Math.sin(rad);
      return [
        [c, -s, 0],
        [s, c, 0],
        [0, 0, 1],
      ];
    }
    case 'scale':
      return [
        [step.sx, 0, 0],
        [0, step.sy, 0],
        [0, 0, 1],
      ];
    case 'reflection': {
      if (step.reflectionAxis === 'x') {
        return [
          [1, 0, 0],
          [0, -1, 0],
          [0, 0, 1],
        ];
      }
      if (step.reflectionAxis === 'y') {
        return [
          [-1, 0, 0],
          [0, 1, 0],
          [0, 0, 1],
        ];
      }
      if (step.reflectionAxis === 'y_eq_x') {
        return [
          [0, 1, 0],
          [1, 0, 0],
          [0, 0, 1],
        ];
      }
      if (step.reflectionAxis === 'y_eq_neg_x') {
        return [
          [0, -1, 0],
          [-1, 0, 0],
          [0, 0, 1],
        ];
      }
      const rad = (2 * step.reflectionAngleDeg * Math.PI) / 180;
      const c = Math.cos(rad);
      const s = Math.sin(rad);
      return [
        [c, s, 0],
        [s, -c, 0],
        [0, 0, 1],
      ];
    }
    case 'shear':
      return [
        [1, step.kx, 0],
        [step.ky, 1, 0],
        [0, 0, 1],
      ];
    case 'translation':
      return [
        [1, 0, step.tx],
        [0, 1, step.ty],
        [0, 0, 1],
      ];
    case 'custom': {
      const m = step.customMatrix;
      if (m.length === 3 && m[0]?.length === 3) {
        return m.map((r) => [...r]);
      }
      if (m.length === 2 && m[0]?.length === 2) {
        return [
          [m[0]![0]!, m[0]![1]!, 0],
          [m[1]![0]!, m[1]![1]!, 0],
          [0, 0, 1],
        ];
      }
      return [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ];
    }
  }
}

export interface ComposedTransformResult {
  composite: number[][];
  linear2x2: number[][];
  determinant2x2: number;
  determinant3x3: number;
  isAffine: boolean;
  isSingular: boolean;
  preservesOrientation: boolean;
  inverse: number[][] | null;
  stepMatrices: { step: TransformStep; matrix: number[][] }[];
}

/**
 * Compose enabled transformations in order: Step 1 applied first, Step k applied last
 * (M = M_k · ... · M_2 · M_1).
 */
export function composeTransforms(steps: TransformStep[]): ComposedTransformResult {
  let composite: number[][] = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  const stepMatrices: { step: TransformStep; matrix: number[][] }[] = [];

  for (const step of steps) {
    const mat = buildTransformMatrix3x3(step);
    stepMatrices.push({ step, matrix: mat });
    if (step.enabled) {
      composite = multiplyMatrices(mat, composite).numeric;
    }
  }

  const linear2x2 = [
    [composite[0]![0]!, composite[0]![1]!],
    [composite[1]![0]!, composite[1]![1]!],
  ];
  const det2 = computeDeterminant(linear2x2).value;
  const det3 = computeDeterminant(composite).value;
  const linearScale = matrixMaxAbs(linear2x2);
  const det2Tol = linearScale === 0 ? 0 : linearScale * linearScale * 1e-12;
  const isAffine =
    Math.abs(composite[2]![0]!) <= 1e-11 &&
    Math.abs(composite[2]![1]!) <= 1e-11 &&
    Math.abs(composite[2]![2]! - 1) <= 1e-11;

  const invRes = computeInverse(composite);

  return {
    composite,
    linear2x2,
    determinant2x2: Math.abs(det2) <= det2Tol ? 0 : det2,
    determinant3x3: det3,
    isAffine,
    isSingular: (isAffine && Math.abs(det2) <= det2Tol) || invRes.isSingular,
    preservesOrientation: isAffine ? det2 > det2Tol : det3 > 0,
    inverse: invRes.inverse,
    stepMatrices,
  };
}

export function applyMatrixToPoint(x: number, y: number, m3: number[][]): { x: number; y: number } {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { x: NaN, y: NaN };
  }
  const mScale = matrixMaxAbs(m3);
  const w = m3[2]![0]! * x + m3[2]![1]! * y + m3[2]![2]!;
  const wTol = 1e-12 * Math.max(1, Math.hypot(x, y), mScale);
  if (!Number.isFinite(w) || Math.abs(w) <= wTol) {
    return { x: NaN, y: NaN };
  }
  return {
    x: (m3[0]![0]! * x + m3[0]![1]! * y + m3[0]![2]!) / w,
    y: (m3[1]![0]! * x + m3[1]![1]! * y + m3[1]![2]!) / w,
  };
}

export function applyMatrixToPoints(points: Point2D[], m3: number[][]): Point2D[] {
  const mScale = matrixMaxAbs(m3);
  return points.map((p) => {
    const mapped = applyMatrixToPoint(p.x, p.y, m3);
    if (!Number.isFinite(mapped.x) || !Number.isFinite(mapped.y)) {
      return { ...p, x: NaN, y: NaN };
    }
    const cleanTol = 1e-13 * Math.max(mScale, Math.hypot(p.x, p.y));
    return {
      ...p,
      x: Math.abs(mapped.x) <= cleanTol ? 0 : mapped.x,
      y: Math.abs(mapped.y) <= cleanTol ? 0 : mapped.y,
    };
  });
}

export { R_ONE };
