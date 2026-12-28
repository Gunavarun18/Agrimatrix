import React, { useMemo } from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import type { ModuleId } from '../../types/agrimatrix';
import {
  REGRESSION_PRESETS,
  SAMPLE_FIELDS,
  createDefaultTransformStep,
} from '../../data/presets';
import {
  analyzePolygon,
  applyMatrixToPoints,
  composeTransforms,
} from '../../engine/geometry';
import {
  analyzeSubspaces,
  computeInverse,
  multiplyMatrices,
  parseStringMatrix,
} from '../../engine/matrix';
import { parseSystemInputs, solveLinearSystem } from '../../engine/solver';
import { analyzeEigen, formatComplex } from '../../engine/eigen';
import {
  fitPolynomialLeastSquares,
  projectOntoSubspace,
  runGramSchmidt,
} from '../../engine/orthogonality';
import { computeRankKApproximation, computeSVD } from '../../engine/svd';
import {
  solvePolynomialEquation,
  solveRationalReciprocal,
  solveSymmetricReciprocal,
} from '../../engine/polyReciprocal';
import { formatRational, formatScalar } from '../../engine/rational';
import { Badge } from '../ui/Badge';
import { MatrixView } from '../ui/MatrixView';
import { PanelCard } from '../ui/PanelCard';

interface VerifiedWorkedExamplesProps {
  onLaunchModuleExample: (moduleNumber: number) => void;
  onOpenModule: (target: ModuleId) => void;
}

export const VerifiedWorkedExamples: React.FC<VerifiedWorkedExamplesProps> = ({
  onLaunchModuleExample,
  onOpenModule,
}) => {
  const computed = useMemo(() => {
    // Module 1: Matrix multiplication & rational inverse
    const m1A = parseStringMatrix([
      ['2', '1', '0'],
      ['1', '3', '2'],
    ]);
    const m1B = parseStringMatrix([
      ['4', '1'],
      ['2', '3'],
      ['1', '5'],
    ]);
    const m1Prod = multiplyMatrices(m1A.numeric, m1B.numeric, m1A.exact, m1B.exact);
    const m1InvTarget = parseStringMatrix([
      ['2', '1'],
      ['1', '3'],
    ]);
    const m1Inv = computeInverse(m1InvTarget.numeric, m1InvTarget.exact);

    // Module 2: Unique, infinite, and inconsistent systems
    const pUnique = parseSystemInputs(
      [
        ['2', '1', '1'],
        ['1', '3', '2'],
        ['1', '0', '4'],
      ],
      ['14', '21', '17']
    );
    const sUnique = solveLinearSystem(pUnique.A, pUnique.b, {
      method: 'gauss-jordan',
      exactAug: pUnique.exactAug,
    });

    const pInfinite = parseSystemInputs(
      [
        ['1', '2', '1'],
        ['2', '4', '2'],
      ],
      ['5', '10']
    );
    const sInfinite = solveLinearSystem(pInfinite.A, pInfinite.b, {
      method: 'gauss-jordan',
      exactAug: pInfinite.exactAug,
    });

    const pInconsistent = parseSystemInputs(
      [
        ['1', '1'],
        ['2', '2'],
      ],
      ['4', '11']
    );
    const sInconsistent = solveLinearSystem(pInconsistent.A, pInconsistent.b, {
      method: 'gauss-jordan',
      exactAug: pInconsistent.exactAug,
    });

    // Module 3: Determinants & Shoelace area on sample trapezoidal plot
    const sampleField = SAMPLE_FIELDS[0]!;
    const polyBase = analyzePolygon(sampleField.vertices, sampleField.coordScaleMeters);

    // Module 4: Subspaces, rank & nullity (3×4 rank-2 matrix)
    const m4Mat = parseStringMatrix([
      ['1', '2', '0', '1'],
      ['2', '4', '1', '3'],
      ['3', '6', '1', '4'],
    ]);
    const m4Sub = analyzeSubspaces(m4Mat.numeric, m4Mat.exact);

    // Module 5: Linear & affine transformation composition + determinant scaling
    const comp3 = composeTransforms([
      { ...createDefaultTransformStep('rotation', 'ex-r'), angleDeg: 30 },
      { ...createDefaultTransformStep('scale', 'ex-s'), sx: 1.5, sy: 0.8 },
    ]);
    const transformedPts = applyMatrixToPoints(sampleField.vertices, comp3.composite);
    const polyScaled = analyzePolygon(transformedPts, sampleField.coordScaleMeters);

    // Module 6: Eigenvalues, eigenvectors & diagonalization
    const eig = analyzeEigen([
      [3, 1],
      [1, 3],
    ]);

    // Module 7: Gram-Schmidt A = QR
    const gs = runGramSchmidt([
      [3, 1],
      [2, 2],
    ]);

    // Module 8: Orthogonal projection onto subspace
    const proj = projectOntoSubspace([[3, 1]], [4, 5]);

    // Module 9: Polynomial Least Squares fit
    const regPreset = REGRESSION_PRESETS[0]!;
    const ls = fitPolynomialLeastSquares(regPreset.points, 2);

    // Module 10: SVD & Rank-2 approximation on a smooth 4×4 moisture grid
    const svdSample = [
      [18, 22, 27, 24],
      [21, 27, 34, 29],
      [24, 32, 42, 35],
      [17, 23, 31, 26],
    ];
    const svd = computeSVD(svdSample);
    const svdRank2 = computeRankKApproximation(svdSample, svd, 2);

    // Poly & Reciprocal dedicated solver
    const polyRes = solvePolynomialEquation(['1', '-6', '11', '-6']);
    const symRecip = solveSymmetricReciprocal('even-plus', ['2', '-9', '14']);
    const ratRecip = solveRationalReciprocal({
      a: '0',
      h1: '2',
      b: '1',
      h2: '0',
      c: '1',
    });

    return {
      m1A,
      m1B,
      m1Prod,
      m1Inv,
      sampleField,
      sUnique,
      sInfinite,
      sInconsistent,
      polyBase,
      m4Sub,
      comp3,
      polyScaled,
      eig,
      gs,
      proj,
      regPreset,
      ls,
      svd,
      svdRank2,
      polyRes,
      symRecip,
      ratRecip,
    };
  }, []);

  const fmtVec = (v: number[]) =>
    `[${v.map((x) => formatScalar(x, { decimals: 4 })).join(', ')}]`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--status-ok)]" />
          <span>
            Every worked example below is evaluated live in your browser from{' '}
            <code className="font-mono text-[var(--text-primary)]">src/engine/*</code> on each render — zero static answers.
          </span>
        </div>
        <Badge tone="ok">11 Live Verifications</Badge>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Module 1 */}
        <PanelCard
          title="Module 1 · Matrix Algebra & Exact Inverse"
          subtitle="Nutrient allocation product AB and 2×2 rational matrix inverse"
          actions={
            <button
              type="button"
              onClick={() => onLaunchModuleExample(1)}
              className="ag-btn ag-btn-sm ag-btn-secondary"
            >
              Try in Matrix Lab <ArrowRight className="h-3 w-3" />
            </button>
          }
        >
          <div className="space-y-3 text-xs">
            <div className="font-mono text-[11px] text-[var(--accent-lime)]">
              Formula: (AB)ᵢⱼ = Σ AᵢₖBₖⱼ , M · M⁻¹ = I₂
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5">
                <div className="mb-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                  Product A (2×3) · B (3×2)
                </div>
                <MatrixView
                  matrix={computed.m1Prod.numeric}
                  exactMatrix={computed.m1Prod.exact}
                  compact
                  showCopy={false}
                />
              </div>
              <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5">
                <div className="mb-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                  M⁻¹ for M = [[2,1],[1,3]] (det = {formatScalar(computed.m1Inv.determinant ?? 0, { decimals: 2 })})
                </div>
                {computed.m1Inv.inverse && (
                  <MatrixView
                    matrix={computed.m1Inv.inverse}
                    exactMatrix={computed.m1Inv.exactInverse}
                    compact
                    showCopy={false}
                  />
                )}
                <div className="mt-1.5 font-mono text-[10px] text-[var(--text-muted)]">
                  ‖M·M⁻¹ − I‖_∞ = {formatScalar(computed.m1Inv.maxResidualError ?? 0, { decimals: 6 })}
                </div>
              </div>
            </div>
          </div>
        </PanelCard>

        {/* Module 2 */}
        <PanelCard
          title="Module 2 · Linear Systems & Solution Classification"
          subtitle="Gauss-Jordan RREF across unique, infinite, and inconsistent regimes"
          actions={
            <button
              type="button"
              onClick={() => onLaunchModuleExample(2)}
              className="ag-btn ag-btn-sm ag-btn-secondary"
            >
              Try in Equation Solver <ArrowRight className="h-3 w-3" />
            </button>
          }
        >
          <div className="space-y-2.5 text-xs">
            <div className="font-mono text-[11px] text-[var(--accent-lime)]">
              Rouché–Capelli: rank(A) = rank([A|b]) ≤ n
            </div>
            <div className="space-y-2">
              <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">Case A · Unique</span>
                  <Badge tone="ok">{computed.sUnique.status}</Badge>
                </div>
                <div className="mt-1 font-mono text-[11px] text-[var(--text-secondary)]">
                  x ={' '}
                  {computed.sUnique.exactParticular
                    ? `[${computed.sUnique.exactParticular.map((q) => formatRational(q)).join(', ')}]`
                    : fmtVec(computed.sUnique.particularSolution ?? [])}
                  {' · '}‖Ax − b‖₂ = {formatScalar(computed.sUnique.residualNorm ?? 0, { decimals: 6 })}
                </div>
              </div>

              <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">Case B · Infinite Family</span>
                  <Badge tone="lime">
                    rank {computed.sInfinite.rankA} &lt; n={computed.sInfinite.numVariables}
                  </Badge>
                </div>
                <div className="mt-1 font-mono text-[11px] text-[var(--text-secondary)]">
                  Free cols: {computed.sInfinite.freeCols.map((c) => `x${c + 1}`).join(', ')} ·{' '}
                  {computed.sInfinite.parametricExpression[0]}
                </div>
              </div>

              <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">Case C · Inconsistent</span>
                  <Badge tone="err">{computed.sInconsistent.status}</Badge>
                </div>
                <div className="mt-1 font-mono text-[11px] text-[var(--text-secondary)]">
                  rank(A) = {computed.sInconsistent.rankA} ≠ rank([A|b]) ={' '}
                  {computed.sInconsistent.rankAugmented} (empty solution set)
                </div>
              </div>
            </div>
          </div>
        </PanelCard>

        {/* Module 3 */}
        <PanelCard
          title="Module 3 · Determinants & Exact Shoelace Survey"
          subtitle={`Computed directly on ${computed.sampleField.name} (${computed.sampleField.vertices.length} vertices)`}
          actions={
            <button
              type="button"
              onClick={() => onLaunchModuleExample(3)}
              className="ag-btn ag-btn-sm ag-btn-secondary"
            >
              Open Field Mapper <ArrowRight className="h-3 w-3" />
            </button>
          }
        >
          <div className="space-y-2.5 text-xs">
            <div className="font-mono text-[11px] text-[var(--accent-lime)]">
              A = ½ |Σ (xᵢyᵢ₊₁ − xᵢ₊₁yᵢ)|
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5">
                <div className="text-[10px] text-[var(--text-muted)]">Exact Grid Area</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)]">
                  {computed.polyBase.exactAreaGrid ? formatRational(computed.polyBase.exactAreaGrid) : '—'}
                </div>
                <div className="font-mono text-[10px] text-[var(--text-secondary)]">
                  = {formatScalar(computed.polyBase.areaGrid, { decimals: 2 })} grid²
                </div>
              </div>
              <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5">
                <div className="text-[10px] text-[var(--text-muted)]">Metric Area</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-[var(--brand-forest)]">
                  {formatScalar(computed.polyBase.conversions.ha, { decimals: 4 })} ha
                </div>
                <div className="font-mono text-[10px] text-[var(--text-secondary)]">
                  {formatScalar(computed.polyBase.perimeterMeters, { decimals: 2 })} m perim.
                </div>
              </div>
              <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5 col-span-2 sm:col-span-1">
                <div className="text-[10px] text-[var(--text-muted)]">Centroid</div>
                <div className="mt-0.5 font-mono text-xs font-semibold text-[var(--text-primary)]">
                  ({formatScalar(computed.polyBase.centroid?.x ?? 0, { decimals: 3 })},{' '}
                  {formatScalar(computed.polyBase.centroid?.y ?? 0, { decimals: 3 })})
                </div>
                <div className="font-mono text-[10px] text-[var(--text-secondary)]">
                  Winding: {computed.polyBase.winding}
                </div>
              </div>
            </div>
          </div>
        </PanelCard>

        {/* Module 4 */}
        <PanelCard
          title="Module 4 · Rank-Nullity & Fundamental Subspaces"
          subtitle="3×4 matrix subspace decomposition over exact rationals"
          actions={
            <button
              type="button"
              onClick={() => onLaunchModuleExample(4)}
              className="ag-btn ag-btn-sm ag-btn-secondary"
            >
              Inspect Subspaces <ArrowRight className="h-3 w-3" />
            </button>
          }
        >
          <div className="space-y-2.5 text-xs">
            <div className="font-mono text-[11px] text-[var(--accent-lime)]">
              Rank–Nullity Theorem: dim Col(A) + dim Nul(A) = n
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge tone="forest">rank(A) = {computed.m4Sub.rank}</Badge>
              <Badge tone="lime">nullity(A) = {computed.m4Sub.nullity}</Badge>
              <Badge tone="ok">
                {computed.m4Sub.rank} + {computed.m4Sub.nullity} = {computed.m4Sub.cols} columns
              </Badge>
            </div>
            <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5 font-mono text-[11px] text-[var(--text-secondary)] space-y-1">
              <div>
                Pivot cols (1-based): {computed.m4Sub.pivotCols.map((c) => c + 1).join(', ')}
              </div>
              <div>
                Free cols (1-based): {computed.m4Sub.freeCols.map((c) => c + 1).join(', ')}
              </div>
              <div>
                Null(A) basis:{' '}
                {computed.m4Sub.nullSpaceBasis.map((v) => fmtVec(v)).join(' , ')}
              </div>
            </div>
          </div>
        </PanelCard>

        {/* Module 5 */}
        <PanelCard
          title="Module 5 · Linear & Affine Transformation Scaling"
          subtitle="Composes Rotate(30°) → Scale(1.5, 0.8) on North Terrace parcel"
          actions={
            <button
              type="button"
              onClick={() => onLaunchModuleExample(5)}
              className="ag-btn ag-btn-sm ag-btn-secondary"
            >
              Try in Transform Studio <ArrowRight className="h-3 w-3" />
            </button>
          }
        >
          <div className="space-y-2.5 text-xs">
            <div className="font-mono text-[11px] text-[var(--accent-lime)]">
              Area(M·P) = |det(M₂ₓ₂)| · Area(P)
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5">
                <div className="mb-1 text-[11px] font-semibold text-[var(--text-secondary)]">
                  Composite 3×3 Matrix M
                </div>
                <MatrixView matrix={computed.comp3.composite} compact showCopy={false} />
              </div>
              <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5 space-y-1.5 font-mono text-[11px]">
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">det(M₂ₓ₂):</span>
                  <span className="font-semibold text-[var(--brand-forest)]">
                    {formatScalar(computed.comp3.determinant2x2, { decimals: 4 })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">|det| · A₀:</span>
                  <span>
                    {formatScalar(
                      Math.abs(computed.comp3.determinant2x2) * computed.polyBase.areaGrid,
                      { decimals: 4 }
                    )}{' '}
                    grid²
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Shoelace(M·P):</span>
                  <span className="font-semibold text-[var(--status-ok)]">
                    {formatScalar(computed.polyScaled.areaGrid, { decimals: 4 })} grid²
                  </span>
                </div>
              </div>
            </div>
          </div>
        </PanelCard>

        {/* Module 6 */}
        <PanelCard
          title="Module 6 · Eigenvalues & Diagonalization"
          subtitle="Symmetric matrix A = [[3, 1], [1, 3]] spectral decomposition"
          actions={
            <button
              type="button"
              onClick={() => onLaunchModuleExample(6)}
              className="ag-btn ag-btn-sm ag-btn-secondary"
            >
              Companion Root Solver <ArrowRight className="h-3 w-3" />
            </button>
          }
        >
          <div className="space-y-2.5 text-xs">
            <div className="font-mono text-[11px] text-[var(--accent-lime)]">
              Characteristic poly: {computed.eig.characteristicPolyText} = 0
            </div>
            <div className="space-y-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5 font-mono text-[11px]">
              <div>
                tr(A) = {formatScalar(computed.eig.trace)} · det(A) ={' '}
                {formatScalar(computed.eig.determinant)} · Diagonalizable:{' '}
                {computed.eig.isDiagonalizable ? 'Yes' : 'No'}
              </div>
              {computed.eig.eigenPairs.map((pair, idx) => (
                <div key={idx} className="text-[var(--text-secondary)]">
                  λ{idx + 1} = {formatComplex(pair.eigenvalue)} · v{idx + 1} ={' '}
                  {pair.eigenvectors[0] ? fmtVec(pair.eigenvectors[0]) : 'complex'} (res{' '}
                  {formatScalar(pair.residualNorm ?? 0, { decimals: 6 })})
                </div>
              ))}
              <div className="text-[var(--status-ok)]">
                ‖P D P⁻¹ − A‖ ={' '}
                {formatScalar(computed.eig.reconstructionError ?? 0, { decimals: 6 })}
              </div>
            </div>
          </div>
        </PanelCard>

        {/* Module 7 */}
        <PanelCard
          title="Module 7 · Gram-Schmidt Orthonormalization"
          subtitle="Two-pass MGS2 QR factorization on [[3,2], [1,2]]"
          actions={
            <button
              type="button"
              onClick={() => onLaunchModuleExample(7)}
              className="ag-btn ag-btn-sm ag-btn-secondary"
            >
              Open Gram-Schmidt <ArrowRight className="h-3 w-3" />
            </button>
          }
        >
          <div className="space-y-2.5 text-xs">
            <div className="font-mono text-[11px] text-[var(--accent-lime)]">
              eₖ = uₖ / ‖uₖ‖₂ , A = Q R
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5">
                <div className="mb-1 text-[11px] font-semibold text-[var(--text-secondary)]">
                  Orthonormal Q
                </div>
                <MatrixView matrix={computed.gs.Q} compact showCopy={false} />
              </div>
              <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5 space-y-1.5 font-mono text-[11px]">
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Subspace rank:</span>
                  <span>{computed.gs.rank}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">‖QᵀQ − I‖_∞:</span>
                  <span className="text-[var(--status-ok)]">
                    {computed.gs.orthogonalityError.toExponential(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">‖A − QR‖_∞:</span>
                  <span className="text-[var(--status-ok)]">
                    {computed.gs.reconstructionError.toExponential(2)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </PanelCard>

        {/* Module 8 */}
        <PanelCard
          title="Module 8 · Orthogonal Projections"
          subtitle="Project b = [4, 5]ᵀ onto span([3, 1]ᵀ) minimizing distance ‖b − p‖₂"
          actions={
            <button
              type="button"
              onClick={() => onLaunchModuleExample(8)}
              className="ag-btn ag-btn-sm ag-btn-secondary"
            >
              Open Projections <ArrowRight className="h-3 w-3" />
            </button>
          }
        >
          <div className="space-y-2.5 text-xs">
            <div className="font-mono text-[11px] text-[var(--accent-lime)]">
              p = Q Qᵀ b , e = b − p ⊥ Col(A)
            </div>
            <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5 font-mono text-[11px] space-y-1.5">
              <div>
                p = {fmtVec(computed.proj.projection)} · residual e ={' '}
                {fmtVec(computed.proj.residual)}
              </div>
              <div className="flex flex-wrap gap-3 text-[var(--text-secondary)]">
                <span>
                  Distance ‖e‖₂ ={' '}
                  <strong className="text-[var(--text-primary)]">
                    {formatScalar(computed.proj.distance, { decimals: 4 })}
                  </strong>
                </span>
                <span className="text-[var(--status-ok)]">
                  ‖Qᵀe‖_∞ = {computed.proj.orthogonalityResidual.toExponential(2)}
                </span>
                <span className="text-[var(--status-ok)]">
                  ‖P² − P‖_∞ = {computed.proj.idempotenceError.toExponential(2)}
                </span>
              </div>
            </div>
          </div>
        </PanelCard>

        {/* Module 9 */}
        <PanelCard
          title="Module 9 · Least Squares Yield Fitting"
          subtitle={`Degree-2 quadratic fit on ${computed.regPreset.name}`}
          actions={
            <button
              type="button"
              onClick={() => onLaunchModuleExample(9)}
              className="ag-btn ag-btn-sm ag-btn-secondary"
            >
              Open Curve Fitting <ArrowRight className="h-3 w-3" />
            </button>
          }
        >
          <div className="space-y-2.5 text-xs">
            <div className="font-mono text-[11px] text-[var(--accent-lime)]">
              AᵀA x̂ = Aᵀb (solved via QR normal stability)
            </div>
            <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5 font-mono text-[11px] space-y-1.5">
              <div className="font-semibold text-[var(--text-primary)] break-words">
                {computed.ls.equationText}
              </div>
              <div className="flex flex-wrap gap-3 text-[var(--text-secondary)]">
                <span>R² = {formatScalar(computed.ls.rSquared ?? 0, { decimals: 5 })}</span>
                <span>RMSE = {formatScalar(computed.ls.rmse, { decimals: 4 })}</span>
                <span>κ(A) = {formatScalar(computed.ls.conditionNumber ?? 0, { decimals: 2 })}</span>
              </div>
              <div className="text-[var(--status-ok)]">
                Normal eq. check ‖Aᵀ(Ax̂ − b)‖ = {computed.ls.orthogonalityCheck.toExponential(2)}
              </div>
            </div>
          </div>
        </PanelCard>

        {/* Module 10 */}
        <PanelCard
          title="Module 10 · SVD & Low-Rank Compression"
          subtitle={`4×4 Moisture Grid (${computed.svd.m}×${computed.svd.n}) rank-2 approximation`}
          actions={
            <button
              type="button"
              onClick={() => onLaunchModuleExample(10)}
              className="ag-btn ag-btn-sm ag-btn-secondary"
            >
              Open Orthogonality &amp; LS <ArrowRight className="h-3 w-3" />
            </button>
          }
        >
          <div className="space-y-2.5 text-xs">
            <div className="font-mono text-[11px] text-[var(--accent-lime)]">
              A = U Σ Vᵀ , A_k = Σᵢ₌₁ᵏ σᵢ uᵢ vᵢᵀ
            </div>
            <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5 font-mono text-[11px] space-y-1.5">
              <div>
                σ = [
                {computed.svd.singularValues
                  .slice(0, 3)
                  .map((s) => formatScalar(s, { decimals: 3 }))
                  .join(', ')}
                {computed.svd.singularValues.length > 3 ? ', …' : ''}]
              </div>
              <div className="flex flex-wrap gap-3 text-[var(--text-secondary)]">
                <span>
                  Rank-2 Energy:{' '}
                  <strong className="text-[var(--brand-forest)]">
                    {(computed.svdRank2.energyRetainedRatio * 100).toFixed(3)}%
                  </strong>
                </span>
                <span>
                  Rel error:{' '}
                  {(computed.svdRank2.relativeError * 100).toFixed(3)}%
                </span>
                <span>
                  Full Recon Err: {computed.svd.reconstructionError.toExponential(2)}
                </span>
              </div>
            </div>
          </div>
        </PanelCard>
      </div>

      {/* Polynomial & Reciprocal Companion Verification */}
      <PanelCard
        title="Companion Algebra · Polynomial & Reciprocal Equation Solver"
        subtitle="Dedicated polynomial root finder and symmetric / domain-guarded rational reciprocal solver"
        actions={
          <button
            type="button"
            onClick={() => onOpenModule('poly-solver')}
            className="ag-btn ag-btn-sm ag-btn-primary"
          >
            Open Poly & Reciprocal Solver <ArrowRight className="h-3 w-3" />
          </button>
        }
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs font-mono">
          <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5 space-y-1">
            <div className="text-[11px] font-sans font-semibold text-[var(--text-primary)]">
              Cubic Polynomial
            </div>
            <div className="text-[11px] text-[var(--accent-lime)]">
              {computed.polyRes.equationText}
            </div>
            <div className="text-[11px] text-[var(--text-secondary)]">
              Roots: {computed.polyRes.roots.map((r) => formatComplex(r.value, 2)).join(', ')}
            </div>
          </div>

          <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5 space-y-1">
            <div className="text-[11px] font-sans font-semibold text-[var(--text-primary)]">
              Symmetric Reciprocal
            </div>
            <div className="text-[11px] text-[var(--accent-lime)]">
              2x⁴ − 9x³ + 14x² − 9x + 2 = 0
            </div>
            <div className="text-[11px] text-[var(--text-secondary)]">
              t = {computed.symRecip.tValues.map((t) => formatComplex(t, 2)).join(', ')} → x ={' '}
              {computed.symRecip.roots.map((r) => formatComplex(r.value, 2)).join(', ')}
            </div>
          </div>

          <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5 space-y-1">
            <div className="text-[11px] font-sans font-semibold text-[var(--text-primary)]">
              Domain-Guarded Rational
            </div>
            <div className="text-[11px] text-[var(--accent-lime)]">
              0/(x − 2) + 1/x = 1
            </div>
            <div className="text-[11px] text-[var(--text-secondary)]">
              Valid: {computed.ratRecip.validRoots.map((r) => formatComplex(r, 2)).join(', ')} ·
              Excluded: x ∈ {'{'}
              {computed.ratRecip.excludedValues.join(', ')}
              {'}'}
            </div>
          </div>
        </div>
      </PanelCard>
    </div>
  );
};
