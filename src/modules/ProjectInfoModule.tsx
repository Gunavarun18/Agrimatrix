import React from 'react';
import { ArrowRight, BookOpen, Cpu, Layers, MapPin, ShieldAlert, Target } from 'lucide-react';
import type { ModuleId } from '../types/agrimatrix';
import { Badge } from '../components/ui/Badge';
import { ModuleHeader } from '../components/ui/ModuleHeader';
import { PanelCard } from '../components/ui/PanelCard';

interface ProjectInfoModuleProps {
  onOpenModule: (target: ModuleId) => void;
}

export const ProjectInfoModule: React.FC<ProjectInfoModuleProps> = ({ onOpenModule }) => {
  return (
    <div className="space-y-4">
      <ModuleHeader
        category="University LAE Project Documentation"
        title="AgriMatrix — Project Overview, Methodology & Technical Architecture"
        subtitle="An interactive geospatial scientific workbench connecting all 10 Linear Algebra Essentials (LAE) modules to real agricultural field mapping and numerical verification."
        actions={
          <>
            <button
              type="button"
              onClick={() => onOpenModule('curriculum')}
              className="ag-btn ag-btn-secondary"
            >
              <BookOpen className="h-3.5 w-3.5" /> 10-Module Topic Map
            </button>
            <button
              type="button"
              onClick={() => onOpenModule('mapper')}
              className="ag-btn ag-btn-primary"
            >
              <MapPin className="h-3.5 w-3.5" /> Open Field Mapper <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <PanelCard
          title="1. Project Objectives"
          subtitle="Bridging undergraduate Linear Algebra Essentials with geospatial agriculture"
          actions={<Target className="h-4 w-4 text-[var(--brand-forest)]" />}
        >
          <ul className="list-disc space-y-2 pl-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            <li>
              <strong>Concrete Spatial Context:</strong> Demonstrate how matrix algebra, determinants,
              homogeneous transformations, eigenspaces, orthogonal projections, least squares, and SVD
              directly solve agricultural survey, irrigation, and terrain analytics tasks.
            </li>
            <li>
              <strong>Mathematical Transparency:</strong> Show visible governing equations, elementary
              row operation logs, determinant cross-checks, and numerical residual bounds (
              <code className="font-mono">‖Ax − b‖</code>,{' '}
              <code className="font-mono">‖QᵀQ − I‖</code>,{' '}
              <code className="font-mono">‖Av − λv‖</code>,{' '}
              <code className="font-mono">‖A − UΣVᵀ‖</code>) rather than black-box outputs.
            </li>
            <li>
              <strong>Computational Honesty:</strong> Distinguish exact rational results (
              <code className="font-mono">p/q</code>) from IEEE-754 floating-point approximations (
              <code className="font-mono">≈</code>), diagnose singular/defective/ill-conditioned
              matrices accurately, and keep polynomial/reciprocal algebra in its own dedicated solver.
            </li>
          </ul>
        </PanelCard>

        <PanelCard
          title="2. Mathematical & Numerical Methodology"
          subtitle="Cleanly separated TypeScript calculation engines tested independently of React UI"
          actions={<Cpu className="h-4 w-4 text-[var(--brand-forest)]" />}
        >
          <ul className="list-disc space-y-2 pl-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            <li>
              <strong>Dual Exact + Floating-Point Core:</strong> Parses integer fractions and terminating
              decimals into exact arbitrary-precision <code className="font-mono">BigInt</code>{' '}
              rationals (<code className="font-mono">rational.ts</code>) alongside IEEE-754 doubles,
              automatically falling back if denominators exceed 36 digits.
            </li>
            <li>
              <strong>Scale-Aware Linear Algebra:</strong> Column-pivoted Gaussian / Gauss-Jordan RREF
              with column-relative pivot tolerances (<code className="font-mono">matrix.ts</code>,{' '}
              <code className="font-mono">solver.ts</code>), two-pass Modified Gram-Schmidt QR (
              <code className="font-mono">orthogonality.ts</code>), and one-sided Jacobi SVD with SVD
              pseudoinverse least squares (<code className="font-mono">svd.ts</code>) to avoid
              condition-number squaring.
            </li>
            <li>
              <strong>Spectral &amp; Geometry Solvers:</strong> Triangular diagonal fast paths,
              Symmetric Jacobi, Householder Hessenberg + Francis Double-Shift QR, and complex{' '}
              <code className="font-mono">ℂⁿ</code> eigenspaces (<code className="font-mono">eigen.ts</code>);
              scale-invariant polygon self-intersection, winding, Shoelace determinants, and projective
              singularity detection (<code className="font-mono">geometry.ts</code>).
            </li>
          </ul>
        </PanelCard>

        <PanelCard
          title="3. Scope, Limitations & Design Boundaries"
          subtitle="Honest bounds documented for instructional accuracy and numerical safety"
          actions={<ShieldAlert className="h-4 w-4 text-[var(--status-warn)]" />}
        >
          <ul className="list-disc space-y-2 pl-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            <li>
              <strong>Instructional Matrix Dimensions:</strong> Matrix Lab (6×6), Linear Equation
              Solver (6×6), and Polynomial/Least-Squares labs focus on clear beginner-friendly
              inspection rather than sparse large-scale scientific computing.
            </li>
            <li>
              <strong>Symbolic Radicals vs Decimals:</strong> Exact mode reports rational fractions (
              <code className="font-mono">p/q</code>); irrational quantities (e.g.,{' '}
              <code className="font-mono">cos 30°</code>, <code className="font-mono">√2</code>, or
              degree ≥ 3 roots) are computed and reported via IEEE-754 double precision with explicit
              approximation markers.
            </li>
            <li>
              <strong>Defective &amp; Non-Simple Cases:</strong> Defective matrices report true
              geometric vs algebraic multiplicity without synthesizing generalized Jordan chains, and
              self-intersecting polygons omit ambiguous centroids and interior angles until fixed.
            </li>
            <li>
              <strong>Client-Side Persistence:</strong> Workspaces save automatically in browser{' '}
              <code className="font-mono">localStorage</code> with JSON export/import and corrupted
              payload auto-repair; no multi-user backend database is bundled.
            </li>
          </ul>
        </PanelCard>

        <PanelCard
          title="4. Technologies & Quality Assurance"
          subtitle="Modern typed frontend architecture verified end-to-end"
          actions={<Layers className="h-4 w-4 text-[var(--brand-forest)]" />}
        >
          <div className="space-y-3 text-xs text-[var(--text-secondary)]">
            <div className="flex flex-wrap gap-1.5">
              {[
                'React 19',
                'TypeScript 5 (strict)',
                'Vite 7',
                'Tailwind CSS v4',
                'Custom SVG Plots',
                'BigInt Exact Rationals',
                'Vitest + Testing Library',
                'Playwright Chrome E2E',
                'NumPy Cross-Verified',
              ].map((tech) => (
                <Badge key={tech} tone="forest">
                  {tech}
                </Badge>
              ))}
            </div>
            <p className="leading-relaxed">
              Every mathematical engine (<code className="font-mono">rational</code>,{' '}
              <code className="font-mono">matrix</code>, <code className="font-mono">solver</code>,{' '}
              <code className="font-mono">geometry</code>, <code className="font-mono">eigen</code>,{' '}
              <code className="font-mono">orthogonality</code>, <code className="font-mono">svd</code>,{' '}
              <code className="font-mono">polyReciprocal</code>) is cross-verified against independent{' '}
              <code className="font-mono">numpy</code> / <code className="font-mono">fractions</code>{' '}
              reference scripts, guarded by React Error Boundaries, and verified by Vitest unit/UI
              suites and headless Chrome E2E tests across desktop, tablet, and mobile viewports.
            </p>
          </div>
        </PanelCard>
      </div>
    </div>
  );
};
