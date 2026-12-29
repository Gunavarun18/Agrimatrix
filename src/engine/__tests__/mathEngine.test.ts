import { describe, expect, it } from 'vitest';
import {
  addMatrices,
  analyzeSubspaces,
  computeDeterminant,
  computeInverse,
  multiplyMatrices,
  parseStringMatrix,
  rowReduce,
  traceMatrix,
} from '../matrix';
import { formatRational, parseNumberOrFraction } from '../rational';
import { solveLinearSystem } from '../solver';
import {
  analyzePolygon,
  applyMatrixToPoints,
  buildTransformMatrix3x3,
  composeTransforms,
  convertAreaFromSquareMeters,
} from '../geometry';
import { analyzeEigen } from '../eigen';
import {
  fitPolynomialLeastSquares,
  projectOntoSubspace,
  runGramSchmidt,
  solveGeneralLeastSquares,
} from '../orthogonality';
import { computeRankKApproximation, computeSVD } from '../svd';
import {
  solvePolynomialEquation,
  solveRationalReciprocal,
  solveSymmetricReciprocal,
} from '../polyReciprocal';
import {
  REGRESSION_PRESETS,
  SAMPLE_FIELDS,
  createDefaultTransformStep,
} from '../../data/presets';

describe('Rational Parsing & Exact Arithmetic', () => {
  it('parses exact integers, decimals, and fractions without float drift', () => {
    const p1 = parseNumberOrFraction('1/3');
    expect(p1.isExactInput).toBe(true);
    expect(p1.rational).toEqual({ num: 1n, den: 3n });
    expect(p1.value).toBeCloseTo(1 / 3, 12);

    const p2 = parseNumberOrFraction('-2.25');
    expect(p2.isExactInput).toBe(true);
    expect(formatRational(p2.rational!)).toBe('-9/4');

    const bad = parseNumberOrFraction('5/0');
    expect(bad.error).toBeDefined();
  });
});

describe('Matrix Laboratory Engine', () => {
  it('handles addition, multiplication, dimension mismatch, trace, and exact inverse', () => {
    const A = [
      [2, 1, 0],
      [1, 3, 1],
      [0, 1, 2],
    ];
    const B = [
      [1, 2],
      [3, 4],
    ];
    expect(addMatrices(A, B).error).toContain('Dimension mismatch');
    expect(multiplyMatrices(B, A).error).toContain('Dimension mismatch');
    expect(traceMatrix(A).numeric).toBe(7);

    const det = computeDeterminant(A);
    expect(det.isExact).toBe(true);
    expect(det.value).toBe(8);
    expect(formatRational(det.exact!)).toBe('8');

    const inv = computeInverse(A);
    expect(inv.isSingular).toBe(false);
    expect(inv.isExact).toBe(true);
    expect(inv.maxResidualError!).toBeLessThan(1e-12);
    // Exact check for inv[0][0] = (6 - 1) / 8 = 5/8
    expect(formatRational(inv.exactInverse![0]![0]!)).toBe('5/8');
  });

  it('detects singular matrices and satisfies Rank-Nullity Theorem', () => {
    const S = [
      [1, 2, 3],
      [2, 4, 6],
      [1, 1, 1],
    ];
    expect(computeDeterminant(S).value).toBe(0);
    const inv = computeInverse(S);
    expect(inv.isSingular).toBe(true);
    expect(inv.inverse).toBeNull();

    const sub = analyzeSubspaces(S);
    expect(sub.rank).toBe(2);
    expect(sub.nullity).toBe(1);
    expect(sub.rank + sub.nullity).toBe(sub.cols);
    // Verify nullspace vector satisfies S * v = 0
    const nv = sub.nullSpaceBasis[0]!;
    for (let r = 0; r < 3; r++) {
      const val = S[r]![0]! * nv[0]! + S[r]![1]! * nv[1]! + S[r]![2]! * nv[2]!;
      expect(Math.abs(val)).toBeLessThan(1e-10);
    }
  });

  it('produces valid RREF with pivot columns', () => {
    const M = [
      [0, 2, 4, 2],
      [1, 3, 5, 4],
      [2, 4, 6, 6],
    ];
    const rr = rowReduce(M);
    expect(rr.rank).toBe(2);
    expect(rr.pivotCols).toEqual([0, 1]);
  });
});

describe('Linear Equation Solver', () => {
  it('solves unique, infinite parametric, and inconsistent systems accurately', () => {
    // Unique: NPK blend (1, 2, 3) and fractional (5/3, 2, 8/3)
    const resUnique = solveLinearSystem(
      [
        [2, 1, 1],
        [1, 3, 2],
        [1, 0, 2],
      ],
      [7, 13, 7]
    );
    expect(resUnique.status).toBe('unique');
    expect(resUnique.particularSolution).toEqual([1, 2, 3]);
    expect(resUnique.residualNorm!).toBeLessThan(1e-12);

    const resFrac = solveLinearSystem(
      [
        [2, 1, 1],
        [1, 3, 2],
        [1, 0, 2],
      ],
      [8, 13, 7]
    );
    expect(resFrac.status).toBe('unique');
    expect(formatRational(resFrac.exactParticular![0]!)).toBe('5/3');
    expect(formatRational(resFrac.exactParticular![1]!)).toBe('2');
    expect(formatRational(resFrac.exactParticular![2]!)).toBe('8/3');
    expect(resFrac.residualNorm!).toBeLessThan(1e-12);

    // Infinite: 2x + 4y + 2z = 20 is 2x row 1
    const resInf = solveLinearSystem(
      [
        [1, 2, 1],
        [2, 4, 2],
        [1, 1, 2],
      ],
      [10, 20, 11]
    );
    expect(resInf.status).toBe('infinite');
    expect(resInf.rankA).toBe(2);
    expect(resInf.freeCols.length).toBe(1);
    expect(resInf.nullSpaceBasis.length).toBe(1);
    expect(resInf.residualNorm!).toBeLessThan(1e-11);

    // Inconsistent
    const resInc = solveLinearSystem(
      [
        [1, 1],
        [1, 2],
        [2, 3],
      ],
      [4, 6, 13]
    );
    expect(resInc.status).toBe('inconsistent');
    expect(resInc.rankA).toBe(2);
    expect(resInc.rankAugmented).toBe(3);
    expect(resInc.particularSolution).toBeNull();
  });
});

describe('Computational Geometry & Determinant Area Scaling', () => {
  it('computes exact Shoelace area, perimeter, centroid, and unit conversions', () => {
    const trapezoid = [
      { id: '1', label: 'P1', x: 2, y: 2 },
      { id: '2', label: 'P2', x: 16, y: 2 },
      { id: '3', label: 'P3', x: 14, y: 11 },
      { id: '4', label: 'P4', x: 4, y: 10 },
    ];
    // Base1 = 14 (y=2), top segment goes (14,11)->(4,10), exact shoelace:
    // 0.5 * |(2*2 - 16*2) + (16*11 - 14*2) + (14*10 - 4*11) + (4*2 - 2*10)|
    // = 0.5 * | -28 + 148 + 96 - 12 | = 0.5 * 204 = 102
    const analysis = analyzePolygon(trapezoid, 10);
    expect(analysis.isValid).toBe(true);
    expect(analysis.isSimple).toBe(true);
    expect(analysis.winding).toBe('CCW');
    expect(analysis.areaGrid).toBe(102);
    expect(formatRational(analysis.exactAreaGrid!)).toBe('102');
    expect(analysis.centroid!.x).toBeCloseTo(466 / 51, 8);
    expect(analysis.centroid!.y).toBeCloseTo(307 / 51, 8);
    expect(analysis.conversions.m2).toBe(10200);
    expect(analysis.conversions.ha).toBeCloseTo(1.02, 10);

    // Sum of interior angles of simple 4-gon = 360 deg
    const angleSum = analysis.interiorAnglesDeg.reduce((a, b) => a + b, 0);
    expect(angleSum).toBeCloseTo(360, 8);
  });

  it('handles concave L-polygons and detects self-intersections and degeneracies', () => {
    const lShape = [
      { id: '1', label: 'P1', x: 0, y: 0 },
      { id: '2', label: 'P2', x: 14, y: 0 },
      { id: '3', label: 'P3', x: 14, y: 6 },
      { id: '4', label: 'P4', x: 7, y: 6 },
      { id: '5', label: 'P5', x: 7, y: 12 },
      { id: '6', label: 'P6', x: 0, y: 12 },
    ];
    const lRes = analyzePolygon(lShape, 1);
    expect(lRes.isValid).toBe(true);
    expect(lRes.areaGrid).toBe(14 * 6 + 7 * 6); // 84 + 42 = 126
    // Interior angles of 6-gon sum to (6-2)*180 = 720, including one 270 deg reflex corner
    expect(lRes.interiorAnglesDeg.reduce((a, b) => a + b, 0)).toBeCloseTo(720, 8);
    expect(lRes.interiorAnglesDeg.some((ang) => Math.abs(ang - 270) < 1e-6)).toBe(true);

    const bowtie = [
      { id: '1', label: 'P1', x: 0, y: 0 },
      { id: '2', label: 'P2', x: 10, y: 10 },
      { id: '3', label: 'P3', x: 10, y: 0 },
      { id: '4', label: 'P4', x: 0, y: 10 },
    ];
    const bRes = analyzePolygon(bowtie, 1);
    expect(bRes.isSimple).toBe(false);
    expect(bRes.isValid).toBe(false);
    expect(bRes.intersections.length).toBeGreaterThan(0);

    const collinear = [
      { id: '1', label: 'P1', x: 0, y: 0 },
      { id: '2', label: 'P2', x: 5, y: 5 },
      { id: '3', label: 'P3', x: 10, y: 10 },
    ];
    const cRes = analyzePolygon(collinear, 1);
    expect(cRes.isDegenerate).toBe(true);
    expect(cRes.areaGrid).toBeCloseTo(0, 10);
  });

  it('verifies Area(T(P)) = |det(T)| * Area(P) and exact inverse restoration', () => {
    const sq = [
      { id: '1', label: 'P1', x: 0, y: 0 },
      { id: '2', label: 'P2', x: 10, y: 0 },
      { id: '3', label: 'P3', x: 10, y: 10 },
      { id: '4', label: 'P4', x: 0, y: 10 },
    ];
    const rot = { ...createDefaultTransformStep('rotation', '1'), angleDeg: 37 };
    const scale = { ...createDefaultTransformStep('scale', '2'), sx: 1.5, sy: 0.8 };
    const shear = { ...createDefaultTransformStep('shear', '3'), kx: 0.7, ky: 0 };
    const trans = { ...createDefaultTransformStep('translation', '4'), tx: 12, ty: -5 };

    const comp = composeTransforms([rot, scale, shear, trans]);
    expect(comp.isSingular).toBe(false);
    expect(Math.abs(comp.determinant2x2)).toBeCloseTo(1.2, 10);

    const transformed = applyMatrixToPoints(sq, comp.composite);
    const tAnalysis = analyzePolygon(transformed, 1);
    expect(tAnalysis.areaGrid).toBeCloseTo(100 * Math.abs(comp.determinant2x2), 8);

    const restored = applyMatrixToPoints(transformed, comp.inverse!);
    restored.forEach((pt, idx) => {
      expect(pt.x).toBeCloseTo(sq[idx]!.x, 9);
      expect(pt.y).toBeCloseTo(sq[idx]!.y, 9);
    });

    // Check conversion identities
    const conv = convertAreaFromSquareMeters(10_000);
    expect(conv.ha).toBe(1);
    expect(conv.km2).toBe(0.01);
    expect(buildTransformMatrix3x3(rot)[0]![0]).toBeCloseTo(Math.cos((37 * Math.PI) / 180), 10);
  });
});

describe('Eigenvalue, Orthogonality, Least Squares, and SVD', () => {
  it('computes real, complex, 3x3, and defective eigenvalues accurately', () => {
    const sym = analyzeEigen([
      [3, 1],
      [1, 3],
    ]);
    expect(sym.isDiagonalizable).toBe(true);
    expect(sym.eigenPairs.map((p) => p.eigenvalue.re)).toEqual([4, 2]);
    expect(sym.reconstructionError!).toBeLessThan(1e-10);

    const rot = analyzeEigen([
      [1, -1],
      [1, 1],
    ]);
    expect(rot.isDiagonalizable).toBe(false);
    expect(rot.eigenPairs[0]!.isReal).toBe(false);
    expect(rot.eigenPairs[0]!.eigenvalue.re).toBeCloseTo(1, 10);
    expect(Math.abs(rot.eigenPairs[0]!.eigenvalue.im)).toBeCloseTo(1, 10);

    const defective = analyzeEigen([
      [2, 1],
      [0, 2],
    ]);
    expect(defective.isDiagonalizable).toBe(false);
    expect(defective.eigenPairs[0]!.algebraicMultiplicity).toBe(2);
    expect(defective.eigenPairs[0]!.geometricMultiplicity).toBe(1);

    const eig3 = analyzeEigen([
      [4, 1, 0],
      [1, 4, 1],
      [0, 1, 4],
    ]);
    expect(eig3.isDiagonalizable).toBe(true);
    const expectedLams = [4 + Math.SQRT2, 4, 4 - Math.SQRT2];
    eig3.eigenPairs.forEach((p, idx) => {
      expect(p.eigenvalue.re).toBeCloseTo(expectedLams[idx]!, 6);
      expect(p.residualNorm!).toBeLessThan(1e-7);
    });
  });

  it('computes Gram-Schmidt QR, subspace projections, and Least Squares regression', () => {
    const gs = runGramSchmidt([
      [3, 1],
      [2, 2],
    ]);
    expect(gs.isIndependent).toBe(true);
    expect(gs.orthogonalityError).toBeLessThan(1e-12);
    expect(gs.reconstructionError).toBeLessThan(1e-12);

    const proj = projectOntoSubspace([[3, 1]], [4, 5]);
    // (4*3 + 5*1) / 10 = 17/10 = 1.7 => proj = [5.1, 1.7]
    expect(proj.projection[0]).toBeCloseTo(5.1, 10);
    expect(proj.projection[1]).toBeCloseTo(1.7, 10);
    expect(proj.orthogonalityResidual).toBeLessThan(1e-12);

    // Exact line y = 2x + 1
    const ls = fitPolynomialLeastSquares(
      [
        { id: '1', label: 'A', x: 0, y: 1 },
        { id: '2', label: 'B', x: 1, y: 3 },
        { id: '3', label: 'C', x: 2, y: 5 },
        { id: '4', label: 'D', x: 3, y: 7 },
      ],
      1
    );
    expect(ls.coefficients[0]).toBeCloseTo(1, 10);
    expect(ls.coefficients[1]).toBeCloseTo(2, 10);
    expect(ls.rmse).toBeLessThan(1e-12);
    expect(ls.rSquared).toBeCloseTo(1, 12);
  });

  it('computes accurate full SVD and rank-k approximations for rectangular and wide matrices', () => {
    const A = [
      [3, 1],
      [1, 3],
      [0, 0],
    ];
    const svd = computeSVD(A);
    expect(svd.singularValues[0]).toBeCloseTo(4, 10);
    expect(svd.singularValues[1]).toBeCloseTo(2, 10);
    expect(svd.rank).toBe(2);
    expect(svd.conditionNumber).toBeCloseTo(2, 10);
    expect(svd.reconstructionError).toBeLessThan(1e-11);

    // Wide matrix m < n
    const wide = [
      [1, 2, 3],
      [4, 5, 6],
    ];
    const svdW = computeSVD(wide);
    expect(svdW.reconstructionError).toBeLessThan(1e-11);
    const rk1 = computeRankKApproximation(wide, svdW, 1);
    expect(rk1.frobeniusError).toBeCloseTo(svdW.singularValues[1]!, 10);

    // Cross-verified against NumPy on 8x8 Moisture Grid & Quadratic Yield Regression
    const moistureGrid8x8 = [
      [18, 22, 27, 32, 35, 34, 29, 24],
      [21, 27, 34, 41, 45, 43, 36, 29],
      [24, 32, 42, 52, 58, 55, 45, 35],
      [25, 35, 47, 62, 70, 65, 52, 39],
      [24, 34, 46, 61, 69, 64, 50, 38],
      [21, 29, 39, 50, 56, 52, 42, 32],
      [17, 23, 31, 38, 42, 40, 33, 26],
      [14, 18, 23, 28, 31, 29, 25, 20],
    ];
    const svd8 = computeSVD(moistureGrid8x8);
    expect(svd8.singularValues[0]).toBeCloseTo(317.1056, 3);
    expect(svd8.singularValues[1]).toBeCloseTo(9.5478, 3);
    expect(svd8.singularValues[2]).toBeCloseTo(1.2021, 3);
    const rk2 = computeRankKApproximation(moistureGrid8x8, svd8, 2);
    expect(rk2.energyRetainedRatio).toBeCloseTo(0.999971, 5);

    const lsQuad = fitPolynomialLeastSquares(REGRESSION_PRESETS[0]!.points, 2);
    expect(lsQuad.coefficients[0]).toBeCloseTo(1.51, 4);
    expect(lsQuad.coefficients[1]).toBeCloseTo(0.86196, 4);
    expect(lsQuad.coefficients[2]).toBeCloseTo(-0.03973, 4);
    expect(lsQuad.rmse).toBeCloseTo(0.036677, 5);
  });
});

describe('Educational Polynomial & Reciprocal Equations Solver', () => {
  it('solves factored cubics, symmetric reciprocal equations, and rational reciprocal equations', () => {
    // (x-1)(x-2)(x-3) = x^3 - 6x^2 + 11x - 6
    const poly = solvePolynomialEquation(['1', '-6', '11', '-6']);
    const realRoots = poly.roots.map((r) => r.value.re).sort((a, b) => a - b);
    expect(realRoots[0]).toBeCloseTo(1, 8);
    expect(realRoots[1]).toBeCloseTo(2, 8);
    expect(realRoots[2]).toBeCloseTo(3, 8);

    // 2x^4 - 9x^3 + 14x^2 - 9x + 2 = 0 => roots: 2, 1/2, 1 (mult 2)
    const rec = solveSymmetricReciprocal('even-plus', ['2', '-9', '14']);
    expect(rec.isValidReciprocal).toBe(true);
    rec.roots.forEach((r) => {
      expect(r.residual).toBeLessThan(1e-9);
    });
    const recReals = rec.roots.map((r) => r.value.re).sort((a, b) => a - b);
    expect(recReals[0]).toBeCloseTo(0.5, 8);
    expect(recReals[1]).toBeCloseTo(1, 8);
    expect(recReals[2]).toBeCloseTo(1, 8);
    expect(recReals[3]).toBeCloseTo(2, 8);

    // 1/x + 1/(x-2) = 3/4 => 4(2x - 2) = 3x(x - 2) => 3x^2 - 14x + 8 = 0 => x = 4, 2/3
    const rat = solveRationalReciprocal({ a: '1', h1: '0', b: '1', h2: '2', c: '3/4' });
    const ratReals = rat.validRoots.map((r) => r.re).sort((a, b) => a - b);
    expect(ratReals[0]).toBeCloseTo(2 / 3, 9);
    expect(ratReals[1]).toBeCloseTo(4, 9);
    expect(rat.extraneousRoots.length).toBe(0);
  });
});

describe('Independent Cross-Checks & Numerical Edge Cases', () => {
  it('handles exact Hilbert matrices, ill-conditioning detection, and extreme scaling cleanly', () => {
    // Exact 3x3 and 4x4 Hilbert matrices parsed as rationals
    const h3Parsed = parseStringMatrix([
      ['1', '1/2', '1/3'],
      ['1/2', '1/3', '1/4'],
      ['1/3', '1/4', '1/5'],
    ]);
    const detH3 = computeDeterminant(h3Parsed.numeric, h3Parsed.exact);
    expect(detH3.isExact).toBe(true);
    expect(formatRational(detH3.exact!)).toBe('1/2160');

    const invH3 = computeInverse(h3Parsed.numeric, h3Parsed.exact);
    expect(invH3.isExact).toBe(true);
    expect(invH3.exactInverse![0]!.map((r) => formatRational(r))).toEqual(['9', '-36', '30']);
    expect(invH3.inverse![0]![0]).toBeCloseTo(9, 10);
    expect(invH3.inverse![0]![1]).toBeCloseTo(-36, 10);
    expect(invH3.inverse![0]![2]).toBeCloseTo(30, 10);

    const h4Parsed = parseStringMatrix([
      ['1', '1/2', '1/3', '1/4'],
      ['1/2', '1/3', '1/4', '1/5'],
      ['1/3', '1/4', '1/5', '1/6'],
      ['1/4', '1/5', '1/6', '1/7'],
    ]);
    const detH4 = computeDeterminant(h4Parsed.numeric, h4Parsed.exact);
    expect(detH4.isExact).toBe(true);
    expect(formatRational(detH4.exact!)).toBe('1/6048000');

    const invH4 = computeInverse(h4Parsed.numeric, h4Parsed.exact);
    expect(invH4.isExact).toBe(true);
    expect(formatRational(invH4.exactInverse![0]![0]!)).toBe('16');
    expect(formatRational(invH4.exactInverse![1]![1]!)).toBe('1200');
    expect(formatRational(invH4.exactInverse![2]![2]!)).toBe('6480');
    expect(formatRational(invH4.exactInverse![3]![3]!)).toBe('2800');
    expect(invH4.inverse![0]![0]).toBeCloseTo(16, 7);
    expect(invH4.inverse![1]![1]).toBeCloseTo(1200, 7);
    expect(invH4.inverse![2]![2]).toBeCloseTo(6480, 7);
    expect(invH4.inverse![3]![3]).toBeCloseTo(2800, 7);

    // Near-singular ill-conditioned float matrix flags warning
    const nearSing = [
      [1, 1],
      [1, 1 + 1e-10],
    ];
    const invNearSing = computeInverse(nearSing);
    expect(invNearSing.isSingular).toBe(false);
    expect(invNearSing.isIllConditioned).toBe(true);

    // Tiny scale (1e-9) should NOT lose rank or determinant to unscaled 1e-10 threshold
    const tiny = [
      [1e-9, 0],
      [0, 1e-9],
    ];
    const detTiny = computeDeterminant(tiny);
    expect(detTiny.value).toBeCloseTo(1e-18, 28);
    const invTiny = computeInverse(tiny);
    expect(invTiny.isSingular).toBe(false);
    expect(invTiny.inverse![0]![0]).toBeCloseTo(1e9, 0);

    // Tiny solution magnitude under large A must not be snapped to 0
    const tinySol = solveLinearSystem([[1e9]], [1e-2]);
    expect(tinySol.status).toBe('unique');
    expect(tinySol.particularSolution![0]).toBeCloseTo(1e-11, 20);
    expect(tinySol.residualNorm!).toBeLessThan(1e-14);

    // Tiny inconsistent RHS still detected accurately
    const tinyInc = solveLinearSystem(
      [
        [1, 1],
        [1, 1],
      ],
      [1e-12, 2e-12]
    );
    expect(tinyInc.status).toBe('inconsistent');

    // Non-finite inputs are rejected cleanly without NaN propagation
    const badDet = computeDeterminant([[NaN, 1], [0, 1]]);
    expect(badDet.error).toBeDefined();
    expect(solveLinearSystem([[1, Infinity]], [1]).error).toBeDefined();
    expect(computeSVD([[1, NaN]]).error).toBeDefined();
  });

  it('solves 4x4 symmetric repeated, cyclic, mixed complex, Jordan, and tiny-scale eigenproblems', () => {
    // 4x4 dense symmetric matrix with repeated eigenvalues [6, 6, 2, 2]
    const S4 = [
      [4, 0, 2, 0],
      [0, 4, 0, 2],
      [2, 0, 4, 0],
      [0, 2, 0, 4],
    ];
    const eigS4 = analyzeEigen(S4);
    expect(eigS4.isDiagonalizable).toBe(true);
    expect(eigS4.eigenPairs.length).toBe(2);
    expect(eigS4.eigenPairs[0]!.eigenvalue.re).toBeCloseTo(6, 10);
    expect(eigS4.eigenPairs[0]!.algebraicMultiplicity).toBe(2);
    expect(eigS4.eigenPairs[0]!.geometricMultiplicity).toBe(2);
    expect(eigS4.eigenPairs[1]!.eigenvalue.re).toBeCloseTo(2, 10);
    expect(eigS4.eigenPairs[1]!.algebraicMultiplicity).toBe(2);
    expect(eigS4.eigenPairs[1]!.geometricMultiplicity).toBe(2);
    expect(eigS4.reconstructionError!).toBeLessThan(1e-11);

    // 3x3 cyclic permutation matrix (roots of unity: 1, -0.5 ± i*sqrt(3)/2)
    const P3 = [
      [0, 1, 0],
      [0, 0, 1],
      [1, 0, 0],
    ];
    const eigP3 = analyzeEigen(P3);
    expect(eigP3.isDiagonalizable).toBe(false);
    expect(eigP3.eigenPairs[0]!.eigenvalue.re).toBeCloseTo(1, 10);
    expect(eigP3.eigenPairs[1]!.eigenvalue.re).toBeCloseTo(-0.5, 10);
    expect(Math.abs(eigP3.eigenPairs[1]!.eigenvalue.im)).toBeCloseTo(Math.sqrt(3) / 2, 10);
    expect(eigP3.eigenPairs[1]!.complexEigenvector).toBeDefined();
    expect(eigP3.eigenPairs[1]!.residualNorm!).toBeLessThan(1e-10);

    // 3x3 dense non-symmetric matrix with eigenvalues 4 and 1 ± 2i
    const M3 = [
      [2.5, -5.0, 2.5],
      [0.25, 0.5, 1.75],
      [-2.0, 2.0, 3.0],
    ];
    const eigM3 = analyzeEigen(M3);
    expect(eigM3.eigenPairs[0]!.eigenvalue.re).toBeCloseTo(4, 9);
    expect(eigM3.eigenPairs[0]!.residualNorm!).toBeLessThan(1e-9);
    expect(eigM3.eigenPairs[1]!.eigenvalue.re).toBeCloseTo(1, 9);
    expect(Math.abs(eigM3.eigenPairs[1]!.eigenvalue.im)).toBeCloseTo(2, 9);
    expect(eigM3.eigenPairs[1]!.complexEigenvector).toBeDefined();
    expect(eigM3.eigenPairs[1]!.residualNorm!).toBeLessThan(1e-9);

    // 3x3 defective Jordan block -> exact triple eigenvalue 2 with geo mult 1
    const J3 = [
      [2, 1, 0],
      [0, 2, 1],
      [0, 0, 2],
    ];
    const eigJ3 = analyzeEigen(J3);
    expect(eigJ3.isDiagonalizable).toBe(false);
    expect(eigJ3.eigenPairs.length).toBe(1);
    expect(eigJ3.eigenPairs[0]!.eigenvalue.re).toBe(2);
    expect(eigJ3.eigenPairs[0]!.algebraicMultiplicity).toBe(3);
    expect(eigJ3.eigenPairs[0]!.geometricMultiplicity).toBe(1);

    // Tiny 1e-9 matrix keeps accurate eigenvalues and diagonalization
    const eigTiny = analyzeEigen([
      [3e-9, 1e-9],
      [1e-9, 3e-9],
    ]);
    expect(eigTiny.eigenPairs[0]!.eigenvalue.re).toBeCloseTo(4e-9, 18);
    expect(eigTiny.eigenPairs[1]!.eigenvalue.re).toBeCloseTo(2e-9, 18);
    expect(eigTiny.isDiagonalizable).toBe(true);
    expect(eigTiny.reconstructionError!).toBeLessThan(1e-20);
  });

  it('verifies SVD pseudoinverse least squares, MGS2 orthogonality, tiny-scale SVD, and wide matrices', () => {
    // Rank-deficient inconsistent system: min-norm LS = [1, 1], residual = sqrt(2)
    const lsRankDef = solveGeneralLeastSquares(
      [
        [1, 1],
        [1, 1],
        [1, 1],
      ],
      [1, 2, 3]
    );
    expect(lsRankDef.isRankDeficient).toBe(true);
    expect(lsRankDef.rank).toBe(1);
    expect(lsRankDef.xHat[0]).toBeCloseTo(1, 10);
    expect(lsRankDef.xHat[1]).toBeCloseTo(1, 10);
    expect(lsRankDef.residualNorm).toBeCloseTo(Math.SQRT2, 10);
    expect(lsRankDef.normalOrthogonalityNorm).toBeLessThan(1e-11);

    // Near-collinear columns test MGS2 re-orthogonalization stability
    const gsIll = runGramSchmidt([
      [1, 1, 1],
      [1 + 1e-6, 1, 1],
    ]);
    expect(gsIll.isIndependent).toBe(true);
    expect(gsIll.orthogonalityError).toBeLessThan(1e-12);
    expect(gsIll.reconstructionError).toBeLessThan(1e-12);

    // Tiny-scale SVD preserves rank and condition number
    const svdTiny = computeSVD([
      [3e-11, 1e-11],
      [1e-11, 3e-11],
    ]);
    expect(svdTiny.rank).toBe(2);
    expect(svdTiny.singularValues[0]).toBeCloseTo(4e-11, 20);
    expect(svdTiny.singularValues[1]).toBeCloseTo(2e-11, 20);
    expect(svdTiny.conditionNumber).toBeCloseTo(2, 10);

    // Full-row-rank 2x4 SVD matches NumPy [13, 5] and cond = 2.6
    const svd2x4 = computeSVD([
      [3, 0, 4, 0],
      [0, 5, 0, 12],
    ]);
    expect(svd2x4.singularValues[0]).toBeCloseTo(13, 10);
    expect(svd2x4.singularValues[1]).toBeCloseTo(5, 10);
    expect(svd2x4.conditionNumber).toBeCloseTo(2.6, 10);
    expect(svd2x4.reconstructionError).toBeLessThan(1e-11);
  });

  it('verifies CW polygons, suppressed self-intersecting centroids, tiny scale, and projective transforms', () => {
    const cwSquare = [
      { id: '1', label: 'A', x: 0, y: 0 },
      { id: '2', label: 'B', x: 0, y: 4 },
      { id: '3', label: 'C', x: 4, y: 4 },
      { id: '4', label: 'D', x: 4, y: 0 },
    ];
    const cwRes = analyzePolygon(cwSquare, 1);
    expect(cwRes.winding).toBe('CW');
    expect(cwRes.signedAreaGrid).toBe(-16);
    expect(cwRes.areaGrid).toBe(16);
    expect(cwRes.centroid).toEqual({ x: 2, y: 2 });
    expect(cwRes.interiorAnglesDeg.reduce((a, b) => a + b, 0)).toBeCloseTo(360, 8);

    // Self-intersecting bowtie must not fabricate a centroid or interior angle sum
    const bowtie = [
      { id: '1', label: 'P1', x: 0, y: 0 },
      { id: '2', label: 'P2', x: 10, y: 10 },
      { id: '3', label: 'P3', x: 10, y: 0 },
      { id: '4', label: 'P4', x: 0, y: 10 },
    ];
    const bowRes = analyzePolygon(bowtie, 1);
    expect(bowRes.isSimple).toBe(false);
    expect(bowRes.centroid).toBeNull();
    expect(bowRes.interiorAnglesDeg).toEqual([]);

    // Tiny 1e-6 square must remain valid (not falsely marked degenerate)
    const tinySq = [
      { id: '1', label: 'P1', x: 0, y: 0 },
      { id: '2', label: 'P2', x: 1e-6, y: 0 },
      { id: '3', label: 'P3', x: 1e-6, y: 1e-6 },
      { id: '4', label: 'P4', x: 0, y: 1e-6 },
    ];
    const tinyPoly = analyzePolygon(tinySq, 1);
    expect(tinyPoly.isDegenerate).toBe(false);
    expect(tinyPoly.areaGrid).toBeCloseTo(1e-12, 22);

    // Projective step flags isAffine=false and guards w=0 division cleanly
    const projStep = {
      ...createDefaultTransformStep('custom', 'p'),
      customMatrix: [
        [1, 0, 0],
        [0, 1, 0],
        [1, 0, 0],
      ],
    };
    const compProj = composeTransforms([projStep]);
    expect(compProj.isAffine).toBe(false);
    const mappedPts = applyMatrixToPoints([{ id: '1', label: 'O', x: 0, y: 0 }], compProj.composite);
    expect(Number.isNaN(mappedPts[0]!.x)).toBe(true);

    // Rational polynomial leading coefficients + equal-denominator rational equation
    const ratPoly = solvePolynomialEquation(['1/2', '-3/2', '1']);
    const roots = ratPoly.roots.map((r) => r.value.re).sort((a, b) => a - b);
    expect(roots[0]).toBeCloseTo(1, 9);
    expect(roots[1]).toBeCloseTo(2, 9);

    const eqDenom = solveRationalReciprocal({ a: '1', h1: '2', b: '2', h2: '2', c: '3' });
    expect(eqDenom.validRoots).toHaveLength(1);
    expect(eqDenom.validRoots[0]!.re).toBeCloseTo(3, 9);
    expect(eqDenom.extraneousRoots).toEqual([]);
  });

  it('verifies affine pipeline determinant scaling and exact inverse restoration on North Terrace parcel', () => {
    const field = SAMPLE_FIELDS[0]!;
    const base = analyzePolygon(field.vertices, field.coordScaleMeters);
    expect(base.isValid).toBe(true);
    expect(base.areaGrid).toBe(102);

    const steps = [
      { ...createDefaultTransformStep('rotation', 't1'), angleDeg: 30 },
      { ...createDefaultTransformStep('scale', 't2'), sx: 1.5, sy: 0.8 },
      { ...createDefaultTransformStep('shear', 't3'), kx: 0.25, ky: 0 },
      { ...createDefaultTransformStep('translation', 't4'), tx: 4, ty: 3 },
    ];
    const comp = composeTransforms(steps);
    expect(comp.determinant2x2).toBeCloseTo(1.2, 12);
    expect(comp.isSingular).toBe(false);
    expect(comp.inverse).not.toBeNull();

    const transformedPts = applyMatrixToPoints(field.vertices, comp.composite);
    const transformed = analyzePolygon(transformedPts, field.coordScaleMeters);
    expect(transformed.areaGrid).toBeCloseTo(122.4, 10);
    expect(transformed.areaGrid).toBeCloseTo(Math.abs(comp.determinant2x2) * base.areaGrid, 10);

    const restored = applyMatrixToPoints(transformedPts, comp.inverse!);
    for (let i = 0; i < field.vertices.length; i++) {
      expect(restored[i]!.x).toBeCloseTo(field.vertices[i]!.x, 11);
      expect(restored[i]!.y).toBeCloseTo(field.vertices[i]!.y, 11);
    }
  });

  it('computes net area, composite centroid, perimeters, and validation for polygons with internal holes', () => {
    const outerSq = [
      { id: 'o1', label: 'P1', x: 0, y: 0 },
      { id: 'o2', label: 'P2', x: 10, y: 0 },
      { id: 'o3', label: 'P3', x: 10, y: 10 },
      { id: 'o4', label: 'P4', x: 0, y: 10 },
    ];
    const centerHole = [
      { id: 'c1', label: 'H1', x: 3, y: 3 },
      { id: 'c2', label: 'H2', x: 3, y: 7 },
      { id: 'c3', label: 'H3', x: 7, y: 7 },
      { id: 'c4', label: 'H4', x: 7, y: 3 },
    ];
    const sym = analyzePolygon(outerSq, 10, [centerHole]);
    expect(sym.isValid).toBe(true);
    expect(sym.holeCount).toBe(1);
    expect(sym.outerAreaGrid).toBe(100);
    expect(sym.holesAreaGrid).toBe(16);
    expect(sym.areaGrid).toBe(84);
    expect(sym.exactAreaGrid).toEqual({ num: 84n, den: 1n });
    expect(sym.perimeterMeters).toBe(400);
    expect(sym.holesPerimeterMeters).toBe(160);
    expect(sym.totalPerimeterMeters).toBe(560);
    expect(sym.centroid?.x).toBeCloseTo(5, 12);
    expect(sym.centroid?.y).toBeCloseTo(5, 12);

    // Off-center hole (2x2 centered at (7, 7), area 4) shifts net centroid away from (7, 7)
    const offsetHole = [
      { id: 'oh1', label: 'H1', x: 6, y: 6 },
      { id: 'oh2', label: 'H2', x: 6, y: 8 },
      { id: 'oh3', label: 'H3', x: 8, y: 8 },
      { id: 'oh4', label: 'H4', x: 8, y: 6 },
    ];
    const asym = analyzePolygon(outerSq, 1, [offsetHole]);
    expect(asym.isValid).toBe(true);
    expect(asym.areaGrid).toBe(96);
    const expectedCentroid = (5 * 100 - 7 * 4) / 96;
    expect(asym.centroid?.x).toBeCloseTo(expectedCentroid, 12);
    expect(asym.centroid?.y).toBeCloseTo(expectedCentroid, 12);

    // Hole outside outer boundary fails containment validation
    const outsideHole = [
      { id: 'x1', label: 'H1', x: 12, y: 2 },
      { id: 'x2', label: 'H2', x: 14, y: 2 },
      { id: 'x3', label: 'H3', x: 14, y: 4 },
    ];
    const outsideRes = analyzePolygon(outerSq, 1, [outsideHole]);
    expect(outsideRes.isValid).toBe(false);
    expect(outsideRes.holes[0]?.isInsideOuter).toBe(false);
    expect(outsideRes.centroid).toBeNull();

    // Hole crossing outer boundary is flagged
    const crossingHole = [
      { id: 'k1', label: 'H1', x: 5, y: 5 },
      { id: 'k2', label: 'H2', x: 12, y: 5 },
      { id: 'k3', label: 'H3', x: 12, y: 8 },
    ];
    const crossingRes = analyzePolygon(outerSq, 1, [crossingHole]);
    expect(crossingRes.isValid).toBe(false);
    expect(crossingRes.holeIntersections.length).toBeGreaterThan(0);

    // Overlapping holes are rejected
    const hA = [
      { id: 'a1', label: 'A1', x: 2, y: 2 },
      { id: 'a2', label: 'A2', x: 2, y: 6 },
      { id: 'a3', label: 'A3', x: 6, y: 6 },
      { id: 'a4', label: 'A4', x: 6, y: 2 },
    ];
    const hB = [
      { id: 'b1', label: 'B1', x: 4, y: 4 },
      { id: 'b2', label: 'B2', x: 4, y: 8 },
      { id: 'b3', label: 'B3', x: 8, y: 8 },
      { id: 'b4', label: 'B4', x: 8, y: 4 },
    ];
    expect(analyzePolygon(outerSq, 1, [hA, hB]).isValid).toBe(false);
  });

  it('verifies Aurora University Area vs Building Area geometry and area scaling', () => {
    const auroraNet = SAMPLE_FIELDS.find((f) => f.id === 'aurora-university-area')!;
    const auroraFull = SAMPLE_FIELDS.find((f) => f.id === 'aurora-university-building-area')!;
    expect(auroraNet).toBeDefined();
    expect(auroraFull).toBeDefined();

    const netStats = analyzePolygon(auroraNet.vertices, auroraNet.coordScaleMeters, auroraNet.holes);
    const fullStats = analyzePolygon(
      auroraFull.vertices,
      auroraFull.coordScaleMeters,
      auroraFull.holes
    );

    expect(netStats.isValid).toBe(true);
    expect(fullStats.isValid).toBe(true);
    expect(netStats.holeCount).toBe(4);
    expect(fullStats.holeCount).toBe(0);
    expect(netStats.perimeterMeters).toBeCloseTo(fullStats.perimeterMeters, 9);
    expect(netStats.outerAreaGrid).toBeCloseTo(fullStats.areaGrid, 9);
    expect(netStats.holesAreaGrid).toBeGreaterThan(3500);
    expect(netStats.areaGrid).toBeCloseTo(fullStats.areaGrid - netStats.holesAreaGrid, 9);
    expect(netStats.areaGrid).toBeLessThan(fullStats.areaGrid);

    const scaleStep = { ...createDefaultTransformStep('scale', 'au-s'), sx: 1.5, sy: 0.5 };
    const comp = composeTransforms([scaleStep]);
    const scaledVerts = applyMatrixToPoints(auroraNet.vertices, comp.composite);
    const scaledHoles = auroraNet.holes!.map((ring) => applyMatrixToPoints(ring, comp.composite));
    const scaledStats = analyzePolygon(scaledVerts, auroraNet.coordScaleMeters, scaledHoles);
    expect(scaledStats.areaGrid).toBeCloseTo(Math.abs(comp.determinant2x2) * netStats.areaGrid, 9);
  });
});
