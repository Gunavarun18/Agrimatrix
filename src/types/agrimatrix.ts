export type AreaUnit = 'm2' | 'ha' | 'ac' | 'km2' | 'ft2';
export type ThemeMode = 'light' | 'dark';
export type NumberDisplayMode = 'auto' | 'exact' | 'decimal';

export type ModuleId =
  | 'mapper'
  | 'transform'
  | 'analytics'
  | 'matrix'
  | 'solver'
  | 'orthogonality'
  | 'curriculum'
  | 'poly-solver'
  | 'about'
  | 'workspace';

export interface Point2D {
  id: string;
  label: string;
  x: number;
  y: number;
}

export interface Rational {
  num: bigint;
  den: bigint;
}

export type TransformOpType =
  | 'rotation'
  | 'scale'
  | 'reflection'
  | 'shear'
  | 'translation'
  | 'custom';

export type ReflectionAxis = 'x' | 'y' | 'y_eq_x' | 'y_eq_neg_x' | 'angle';

export interface TransformStep {
  id: string;
  name: string;
  type: TransformOpType;
  enabled: boolean;
  angleDeg: number;
  sx: number;
  sy: number;
  kx: number;
  ky: number;
  tx: number;
  ty: number;
  reflectionAxis: ReflectionAxis;
  reflectionAngleDeg: number;
  customMatrix: number[][];
}

export interface FieldParcel {
  id: string;
  name: string;
  cropType: string;
  soilNote: string;
  coordScaleMeters: number;
  vertices: Point2D[];
}

export interface RegressionPoint {
  id: string;
  label: string;
  x: number;
  y: number;
}

export interface WorkspaceProject {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  preferredAreaUnit: AreaUnit;
  field: FieldParcel;
  transforms: TransformStep[];
  matrixLab: {
    matrixA: string[][];
    matrixB: string[][];
    scalar: string;
    vectorV: string[];
  };
  linearSolver: {
    matrixA: string[][];
    vectorB: string[];
    method: 'gaussian' | 'gauss-jordan';
  };
  orthogonality: {
    vectors: string[][];
    projTargetB: string[];
    regressionPoints: RegressionPoint[];
    regressionDegree: number;
    regressionPresetName: string;
  };
  polyReciprocal: {
    mode: 'polynomial' | 'reciprocal-poly' | 'reciprocal-rational';
    polyCoeffs: string[];
    reciprocalVariant: 'even-plus' | 'even-minus' | 'odd-plus';
    reciprocalCoeffs: string[];
    rationalParams: { a: string; h1: string; b: string; h2: string; c: string };
  };
}
