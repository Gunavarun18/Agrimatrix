import type { FieldParcel, TransformStep, WorkspaceProject } from '../types/agrimatrix';

export const SAMPLE_FIELDS: FieldParcel[] = [
  {
    id: 'north-pivot-loam',
    name: 'North Pivot Loam (Trapezoid)',
    cropType: 'Winter Wheat (Triticum aestivum)',
    soilNote: 'Well-drained silt loam; 1 grid unit = 10 m',
    coordScaleMeters: 10,
    vertices: [
      { id: 'v1', label: 'P1', x: 2, y: 2 },
      { id: 'v2', label: 'P2', x: 16, y: 2 },
      { id: 'v3', label: 'P3', x: 14, y: 11 },
      { id: 'v4', label: 'P4', x: 4, y: 10 },
    ],
  },
  {
    id: 'terraced-orchard',
    name: 'Terraced Orchard (L-Polygon)',
    cropType: 'Honeycrisp Apple & Cover Rye',
    soilNote: 'Bench-terraced concave contour; 1 grid unit = 10 m',
    coordScaleMeters: 10,
    vertices: [
      { id: 'o1', label: 'P1', x: 0, y: 0 },
      { id: 'o2', label: 'P2', x: 14, y: 0 },
      { id: 'o3', label: 'P3', x: 14, y: 6 },
      { id: 'o4', label: 'P4', x: 7, y: 6 },
      { id: 'o5', label: 'P5', x: 7, y: 12 },
      { id: 'o6', label: 'P6', x: 0, y: 12 },
    ],
  },
  {
    id: 'riparian-buffer',
    name: 'Riparian Buffer Pentagon',
    cropType: 'Perennial Switchgrass Buffer',
    soilNote: 'Creek-side alluvial parcel; 1 grid unit = 10 m',
    coordScaleMeters: 10,
    vertices: [
      { id: 'r1', label: 'P1', x: 1, y: 1 },
      { id: 'r2', label: 'P2', x: 11, y: 2 },
      { id: 'r3', label: 'P3', x: 15, y: 8 },
      { id: 'r4', label: 'P4', x: 8, y: 13 },
      { id: 'r5', label: 'P5', x: 2, y: 9 },
    ],
  },
  {
    id: 'unit-benchmark',
    name: 'Calibration 10×10 Square',
    cropType: 'Survey Benchmark Plot',
    soilNote: 'Exact 100 grid units² = 1.0000 ha at 10 m/unit',
    coordScaleMeters: 10,
    vertices: [
      { id: 'u1', label: 'P1', x: 0, y: 0 },
      { id: 'u2', label: 'P2', x: 10, y: 0 },
      { id: 'u3', label: 'P3', x: 10, y: 10 },
      { id: 'u4', label: 'P4', x: 0, y: 10 },
    ],
  },
  {
    id: 'aurora-university-area',
    name: 'Aurora University Area',
    cropType: 'Aurora Deemed University · Net Built Area (Excl. 4 Open Courtyards · Approx.)',
    soilNote:
      'Approximate satellite-calibrated survey (1 unit = 1 m; SW P1 = (0,0) origin, +X East, +Y North; ~0.2008 m/px from 50 m Google Maps ruler ticks). Excludes 4 internal courtyards as polygon holes. Screenshot 617.44 m path includes a double-traced South leg on the ~462.5 m outer perimeter.',
    coordScaleMeters: 1,
    vertices: [
      { id: 'au-a-p1', label: 'P1', x: 0, y: 0 },
      { id: 'au-a-p2', label: 'P2', x: 144.08, y: -47.95 },
      { id: 'au-a-p3', label: 'P3', x: 168.23, y: 27.05 },
      { id: 'au-a-p4', label: 'P4', x: 24.16, y: 75.94 },
    ],
    holes: [
      [
        { id: 'au-h1-1', label: 'H1.1', x: 27.11, y: 41.47 },
        { id: 'au-h1-2', label: 'H1.2', x: 32.73, y: 58.94 },
        { id: 'au-h1-3', label: 'H1.3', x: 60.04, y: 49.9 },
        { id: 'au-h1-4', label: 'H1.4', x: 54.02, y: 32.43 },
      ],
      [
        { id: 'au-h2-1', label: 'H2.1', x: 18.67, y: 14.16 },
        { id: 'au-h2-2', label: 'H2.2', x: 24.1, y: 31.43 },
        { id: 'au-h2-3', label: 'H2.3', x: 50.8, y: 22.39 },
        { id: 'au-h2-4', label: 'H2.4', x: 45.18, y: 4.92 },
      ],
      [
        { id: 'au-h3-1', label: 'H3.1', x: 57.23, y: 2.11 },
        { id: 'au-h3-2', label: 'H3.2', x: 70.88, y: 53.92 },
        { id: 'au-h3-3', label: 'H3.3', x: 96.59, y: 45.48 },
        { id: 'au-h3-4', label: 'H3.4', x: 84.14, y: -7.13 },
      ],
      [
        { id: 'au-h4-1', label: 'H4.1', x: 97.39, y: -7.73 },
        { id: 'au-h4-2', label: 'H4.2', x: 109.44, y: 31.02 },
        { id: 'au-h4-3', label: 'H4.3', x: 139.96, y: 20.98 },
        { id: 'au-h4-4', label: 'H4.4', x: 127.51, y: -17.97 },
      ],
    ],
  },
  {
    id: 'aurora-university-building-area',
    name: 'Aurora University Building Area',
    cropType: 'Aurora Deemed University · Total Enclosed Envelope (Incl. Courtyards · Approx.)',
    soilNote:
      'Approximate satellite-calibrated outer boundary (1 unit = 1 m; SW P1 = (0,0) origin, +X East, +Y North; ~0.2008 m/px from 50 m Google Maps ruler ticks). Includes all internal courtyards and open spaces in total enclosed area.',
    coordScaleMeters: 1,
    vertices: [
      { id: 'au-b-p1', label: 'P1', x: 0, y: 0 },
      { id: 'au-b-p2', label: 'P2', x: 144.08, y: -47.95 },
      { id: 'au-b-p3', label: 'P3', x: 168.23, y: 27.05 },
      { id: 'au-b-p4', label: 'P4', x: 24.16, y: 75.94 },
    ],
  },
  {
    id: 'bowtie-invalid',
    name: 'Self-Intersecting Test Parcel',
    cropType: 'Topology Validation Case',
    soilNote: 'Intentional bow-tie crossing for validation testing',
    coordScaleMeters: 10,
    vertices: [
      { id: 'b1', label: 'P1', x: 0, y: 0 },
      { id: 'b2', label: 'P2', x: 10, y: 10 },
      { id: 'b3', label: 'P3', x: 10, y: 0 },
      { id: 'b4', label: 'P4', x: 0, y: 10 },
    ],
  },
];

export function createDefaultTransformStep(
  type: TransformStep['type'],
  idSuffix = String(Date.now())
): TransformStep {
  const base: TransformStep = {
    id: `tr-${type}-${idSuffix}`,
    name:
      type === 'rotation'
        ? 'Rotate Field'
        : type === 'scale'
          ? 'Scale Axes'
          : type === 'reflection'
            ? 'Reflect Boundary'
            : type === 'shear'
              ? 'Shear Contour'
              : type === 'translation'
                ? 'Translate Offset'
                : 'Custom 3×3 Matrix',
    type,
    enabled: true,
    angleDeg: 30,
    sx: 1.5,
    sy: 0.8,
    kx: 0.4,
    ky: 0,
    tx: 4,
    ty: 2,
    reflectionAxis: 'y',
    reflectionAngleDeg: 45,
    customMatrix: [
      [1, 0.25, 0],
      [0, 1.2, 0],
      [0, 0, 1],
    ],
  };
  return base;
}

export const REGRESSION_PRESETS: {
  name: string;
  xLabel: string;
  yLabel: string;
  degree: number;
  points: { id: string; label: string; x: number; y: number }[];
}[] = [
  {
    name: 'Nitrogen Fertilizer (kg/ha) vs Wheat Yield (t/ha)',
    xLabel: 'Nitrogen (×10 kg/ha)',
    yLabel: 'Yield (t/ha)',
    degree: 2,
    points: [
      { id: 'rp1', label: 'Plot A', x: 2, y: 3.1 },
      { id: 'rp2', label: 'Plot B', x: 4, y: 4.3 },
      { id: 'rp3', label: 'Plot C', x: 6, y: 5.2 },
      { id: 'rp4', label: 'Plot D', x: 8, y: 5.9 },
      { id: 'rp5', label: 'Plot E', x: 10, y: 6.2 },
      { id: 'rp6', label: 'Plot F', x: 12, y: 6.1 },
    ],
  },
  {
    name: 'Irrigation Depth (cm) vs Canopy Index',
    xLabel: 'Irrigation (cm)',
    yLabel: 'Canopy Score',
    degree: 1,
    points: [
      { id: 'ip1', label: 'Z1', x: 1, y: 2.1 },
      { id: 'ip2', label: 'Z2', x: 2, y: 3.0 },
      { id: 'ip3', label: 'Z3', x: 3, y: 3.8 },
      { id: 'ip4', label: 'Z4', x: 4, y: 4.9 },
      { id: 'ip5', label: 'Z5', x: 5, y: 5.6 },
    ],
  },
];

export const SOLVER_PRESETS = [
  {
    name: 'NPK Fertilizer Blend (Unique Solution)',
    description: 'Mix three fertilizer concentrates (Urea, DAP, Potash) to hit exact target N-P-K kg.',
    A: [
      ['2', '1', '1'],
      ['1', '3', '2'],
      ['1', '0', '2'],
    ],
    b: ['7', '13', '7'],
  },
  {
    name: 'Drip Irrigation Flow (Infinite / Parametric)',
    description: 'Underdetermined 3-junction flow balance with 1 free loop valve parameter t₁.',
    A: [
      ['1', '2', '1'],
      ['2', '4', '2'],
      ['1', '1', '2'],
    ],
    b: ['10', '20', '11'],
  },
  {
    name: 'Overdetermined Sensor Readings (Inconsistent)',
    description: 'Conflicting sensor calibration constraints requiring Least Squares approximation.',
    A: [
      ['1', '1'],
      ['1', '2'],
      ['2', '3'],
    ],
    b: ['4', '6', '13'],
  },
];

export const MATRIX_PRESETS = [
  {
    name: 'Crop Yield & Soil Matrix Pair',
    A: [
      ['2', '1', '0'],
      ['1', '3', '1'],
      ['0', '1', '2'],
    ],
    B: [
      ['1', '0', '2'],
      ['-1', '2', '1'],
      ['3', '1', '0'],
    ],
    scalar: '2',
  },
  {
    name: 'Singular / Rank-Deficient Field Matrix',
    A: [
      ['1', '2', '3'],
      ['2', '4', '6'],
      ['1', '1', '1'],
    ],
    B: [
      ['1', '0', '0'],
      ['0', '1', '0'],
      ['0', '0', '1'],
    ],
    scalar: '1/2',
  },
];

export interface LAEModuleDefinition {
  number: number;
  title: string;
  targetModuleId: WorkspaceProject['id'] extends never
    ? never
    :
        | 'matrix'
        | 'solver'
        | 'analytics'
        | 'transform'
        | 'poly-solver';
  targetModuleLabel: string;
  keyFormulas: string[];
  agApplication: string;
  workedExampleTitle: string;
  workedExampleSummary: string;
  steps: string[];
}

export const LAE_COURSE_MODULES: LAEModuleDefinition[] = [
  {
    number: 1,
    title: 'Matrices & Matrix Operations',
    targetModuleId: 'matrix',
    targetModuleLabel: 'Open in Matrix Lab',
    keyFormulas: ['(A + B)ᵢⱼ = Aᵢⱼ + Bᵢⱼ', '(AB)ᵢⱼ = Σₖ Aᵢₖ Bₖⱼ', 'tr(A) = Σᵢ Aᵢᵢ', '(AB)ᵀ = BᵀAᵀ'],
    agApplication: 'Organizing nutrient composition across fertilizer blends and multi-zone crop yield tables.',
    workedExampleTitle: '3-Zone Nutrient Application Matrix',
    workedExampleSummary: 'Multiplying a 3×3 zone allocation matrix A by a 3×3 nutrient matrix B yields exact total N-P-K delivered per zone.',
    steps: [
      'Verify inner dimensions match: cols(A) = rows(B) = 3.',
      'Compute each entry (AB)ᵢⱼ as the dot product of row i of A and column j of B.',
      'Note non-commutativity: AB ≠ BA in general.',
    ],
  },
  {
    number: 2,
    title: 'Systems of Linear Equations',
    targetModuleId: 'solver',
    targetModuleLabel: 'Open in Linear Solver',
    keyFormulas: ['Ax = b', '[A | b] → RREF', 'Unique: rank(A) = rank([A|b]) = n', 'Inconsistent: rank(A) < rank([A|b])'],
    agApplication: 'Precision NPK fertilizer mixing and steady-state drip irrigation pipe flow balancing.',
    workedExampleTitle: 'NPK Blending System (3 Equations, 3 Unknowns)',
    workedExampleSummary: 'Solving 2x₁ + x₂ + x₃ = 7, x₁ + 3x₂ + 2x₃ = 13, x₁ + 2x₃ = 7 yields unique exact solution (x₁, x₂, x₃) = (1, 2, 3) with zero residual.',
    steps: [
      'Form augmented matrix [A | b].',
      'Apply partial pivoting and row operations to eliminate below pivots.',
      'Scale pivots to 1 and clear above pivots to reach RREF.',
    ],
  },
  {
    number: 3,
    title: 'Determinants & Geometric Area',
    targetModuleId: 'analytics',
    targetModuleLabel: 'Open in Land Analytics',
    keyFormulas: ['det([a b; c d]) = ad − bc', 'A = ½ |Σ (xᵢyᵢ₊₁ − xᵢ₊₁yᵢ)|', 'Area(T(P)) = |det(T)| · Area(P)'],
    agApplication: 'Computing exact agricultural parcel area from boundary survey coordinates and tracking area scaling under mapping transforms.',
    workedExampleTitle: 'Trapezoid Parcel Area via Shoelace Determinants',
    workedExampleSummary: 'For vertices (2,2), (16,2), (14,11), (4,10), summing 2×2 edge determinants gives signed area = 102 grid² (1.02 ha at 10 m/unit).',
    steps: [
      'List vertices counter-clockwise and wrap Pₙ₊₁ = P₁.',
      'Evaluate det([xᵢ, xᵢ₊₁; yᵢ, yᵢ₊₁]) = xᵢyᵢ₊₁ − xᵢ₊₁yᵢ for every edge.',
      'Sum and divide by 2; verify |det(T)| scales area identically.',
    ],
  },
  {
    number: 4,
    title: 'Vector Spaces, Subspaces & Rank-Nullity',
    targetModuleId: 'matrix',
    targetModuleLabel: 'Open in Matrix Lab',
    keyFormulas: ['rank(A) + nullity(A) = n', 'dim(Col A) = dim(Row A) = rank(A)', 'Null(A) = {x : Ax = 0}'],
    agApplication: 'Identifying redundant soil test profiles and computing degrees of freedom in irrigation resource allocation.',
    workedExampleTitle: 'Rank-Deficient 3×3 Soil Matrix',
    workedExampleSummary: 'When row 2 = 2·row 1, rank(A) = 2 and nullity(A) = 1, confirming rank + nullity = 2 + 1 = 3 columns.',
    steps: [
      'Row-reduce A to RREF and count pivot columns (rank = 2).',
      'Original pivot columns of A form a basis for Col(A).',
      'Solve Ax = 0 for free column x₃ = t₁ to obtain Null(A) basis.',
    ],
  },
  {
    number: 5,
    title: 'Linear & Affine Transformations',
    targetModuleId: 'transform',
    targetModuleLabel: 'Open in Transform Studio',
    keyFormulas: ['R(θ) = [cos θ, −sin θ; sin θ, cos θ]', 'T(x) = M x (homogeneous 3×3)', 'M = Tₖ · ... · T₁'],
    agApplication: 'Rotating survey grids to true North, scaling parcel maps, correcting shear distortion, and restoring coordinates via M⁻¹.',
    workedExampleTitle: '30° Rotation + Non-Uniform Scale (1.5, 0.8)',
    workedExampleSummary: 'Composing rotation then scaling yields composite determinant det = 1.5 × 0.8 = 1.2, scaling field area by exactly 1.20×.',
    steps: [
      'Build 3×3 homogeneous matrix for each operation.',
      'Compose from right to left so Step 1 acts first: M = T₂ · T₁.',
      'Invert M (when det ≠ 0) to restore original parcel coordinates.',
    ],
  },
  {
    number: 6,
    title: 'Eigenvalues, Eigenvectors & Diagonalization',
    targetModuleId: 'poly-solver',
    targetModuleLabel: 'Open Companion Root Solver',
    keyFormulas: ['Av = λv', 'det(λI − A) = 0', 'λ² − tr(A)λ + det(A) = 0', 'A = P D P⁻¹'],
    agApplication: 'Analyzing multi-season soil moisture diffusion axes and characteristic polynomial roots.',
    workedExampleTitle: 'Symmetric Diffusion Matrix [[3, 1], [1, 3]]',
    workedExampleSummary: 'Characteristic polynomial λ² − 6λ + 8 = 0 yields λ₁ = 4 (v₁ = [1, 1]ᵀ) and λ₂ = 2 (v₂ = [−1, 1]ᵀ), forming orthogonal principal axes.',
    steps: [
      'Form characteristic polynomial det(λI − A) = 0.',
      'Solve for eigenvalues λ₁, λ₂ (roots of companion matrix in Poly Solver).',
      'Compute nullspace of (A − λᵢI) to obtain orthogonal eigenvectors.',
    ],
  },
  {
    number: 7,
    title: 'Orthogonality & Gram-Schmidt (A = QR)',
    targetModuleId: 'matrix',
    targetModuleLabel: 'Open Matrix Lab',
    keyFormulas: ['u · v = Σ uᵢvᵢ = 0', 'uₖ = aₖ − Σᵢ (aₖ·eᵢ) eᵢ', 'eₖ = uₖ / ‖uₖ‖', 'A = Q R'],
    agApplication: 'Constructing perpendicular field transect coordinate axes from skewed GPS survey vectors.',
    workedExampleTitle: 'Orthonormalizing Skewed Field Transects',
    workedExampleSummary: 'Starting from v₁ = [3, 1]ᵀ and v₂ = [2, 2]ᵀ, Gram-Schmidt produces orthonormal columns Q with ‖QᵀQ − I‖ < 10⁻¹⁴.',
    steps: [
      'Normalize first vector: e₁ = a₁ / ‖a₁‖.',
      'Subtract projection of a₂ onto e₁: u₂ = a₂ − (a₂·e₁)e₁.',
      'Normalize u₂ to obtain e₂ and assemble upper-triangular R.',
    ],
  },
  {
    number: 8,
    title: 'Orthogonal Projections',
    targetModuleId: 'matrix',
    targetModuleLabel: 'Open Matrix Lab',
    keyFormulas: ['proj_W(b) = Q Qᵀ b', 'P = A(AᵀA)⁻¹Aᵀ', 'Aᵀ(b − proj_W(b)) = 0', 'P² = P, Pᵀ = P'],
    agApplication: 'Finding the closest perpendicular tie-in point on a main irrigation pipeline or field contour line from a sensor location.',
    workedExampleTitle: 'Sensor Tie-In Projection onto Main Irrigation Line',
    workedExampleSummary: 'Projecting sensor coordinates b = (4, 5) onto span{(3, 1)} gives the shortest perpendicular tie-in point and minimum pipe length ‖b − p‖.',
    steps: [
      'Orthonormalize subspace basis columns to Q.',
      'Compute projection matrix P = Q Qᵀ and projected point p = P b.',
      'Verify error vector e = b − p is strictly orthogonal to every basis vector.',
    ],
  },
  {
    number: 9,
    title: 'Least Squares Approximation',
    targetModuleId: 'solver',
    targetModuleLabel: 'Open in Linear Solver',
    keyFormulas: ['Aᵀ A x̂ = Aᵀ b', 'R x̂ = Qᵀ b', 'r = b − A x̂', 'R² = 1 − SSE / SST'],
    agApplication: 'Fitting linear and quadratic response curves and solving overdetermined field trial systems via minimum-norm residuals.',
    workedExampleTitle: 'Nitrogen Dosage vs Wheat Yield Quadratic Fit',
    workedExampleSummary: 'Fits y = β₀ + β₁x + β₂x² across 6 trial plots using QR least squares, showing normal equations, R², RMSE, and orthogonal residuals.',
    steps: [
      'Build Vandermonde design matrix A from trial measurements.',
      'Factor A = QR and solve R β̂ = Qᵀ b (equivalently AᵀA β̂ = Aᵀb).',
      'Inspect residuals r = y − ŷ and verify Aᵀr = 0.',
    ],
  },
  {
    number: 10,
    title: 'Singular Value Decomposition (SVD)',
    targetModuleId: 'solver',
    targetModuleLabel: 'Open in Linear Solver',
    keyFormulas: ['A = U Σ Vᵀ', 'Aₖ = Σᵢ₌₁ᵏ σᵢ uᵢ vᵢᵀ', 'κ(A) = σ₁ / σ_min', '‖A − Aₖ‖_F² = Σᵢ>ₖ σᵢ²'],
    agApplication: 'Assessing conditioning κ(A) and stabilizing least-squares solutions across inconsistent field systems.',
    workedExampleTitle: 'Low-Rank Conditioning & Pseudoinverse Fit',
    workedExampleSummary: 'Decomposing A = U Σ Vᵀ reveals singular spectrum decay and powers stable minimum-norm least squares in Linear Solver.',
    steps: [
      'Compute A = U Σ Vᵀ and inspect singular value decay σ₁ ≥ σ₂ ≥ ... ≥ 0.',
      'Measure condition number κ(A) = σ₁ / σ_min for regression stability.',
      'Truncate negligible singular modes for low-rank approximation Aₖ.',
    ],
  },
];

export function createInitialWorkspaceProject(idSuffix = 'default'): WorkspaceProject {
  const now = new Date().toISOString();
  return {
    id: `proj-${idSuffix}`,
    name: 'North Pivot Wheat Survey',
    description: 'Active parcel mapping, affine calibration, and precision agronomy LAE workspace.',
    createdAt: now,
    updatedAt: now,
    preferredAreaUnit: 'ha',
    field: structuredClone(SAMPLE_FIELDS[0]!),
    transforms: [
      {
        ...createDefaultTransformStep('rotation', 'init1'),
        name: 'Align Grid 15° NNE',
        angleDeg: 15,
      },
      {
        ...createDefaultTransformStep('scale', 'init2'),
        name: 'Anisotropic Aspect Calibration',
        sx: 1.2,
        sy: 0.9,
      },
    ],
    matrixLab: {
      matrixA: MATRIX_PRESETS[0]!.A.map((r) => [...r]),
      matrixB: MATRIX_PRESETS[0]!.B.map((r) => [...r]),
      scalar: MATRIX_PRESETS[0]!.scalar,
      vectorV: ['1', '2', '3'],
    },
    linearSolver: {
      matrixA: SOLVER_PRESETS[0]!.A.map((r) => [...r]),
      vectorB: [...SOLVER_PRESETS[0]!.b],
      method: 'gauss-jordan',
    },
    polyReciprocal: {
      mode: 'polynomial',
      polyCoeffs: ['1', '-6', '11', '-6'],
      reciprocalVariant: 'even-plus',
      reciprocalCoeffs: ['2', '-9', '14'],
      rationalParams: { a: '1', h1: '0', b: '1', h2: '2', c: '3/4' },
    },
  };
}
