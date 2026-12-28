import { describe, expect, it, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from '../App';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';
import { moduleToPath, resolveModuleFromLocation } from '../utils/routing';
import { validateImportedProjectJson } from '../utils/storage';

describe('AgriMatrix Full UI & Workflow Integration Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('renders Field Mapper, edits coordinates live, toggles theme, and handles mobile drawer', () => {
    render(<App />);
    expect(screen.getByText('Interactive Field Parcel Mapper')).toBeInTheDocument();
    expect(screen.getAllByText(/1\.0200/).length).toBeGreaterThan(0);

    // Edit P2 X coordinate from 16 to 20 -> area should increase immediately
    const p2x = screen.getByLabelText('X coordinate for P2');
    fireEvent.change(p2x, { target: { value: '20' } });
    expect(screen.queryAllByText(/1\.0200/)).toHaveLength(0);

    // Switch theme light -> dark
    const themeBtn = screen.getByRole('button', { name: /Switch to dark theme/i });
    fireEvent.click(themeBtn);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    // Open and close mobile drawer and verify mobile preferences exist
    fireEvent.click(screen.getByRole('button', { name: /Open navigation menu/i }));
    expect(screen.getByLabelText(/Mobile number display mode/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Mobile preferred area unit/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Close navigation menu/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Close navigation menu/i }));
  });

  it('verifies Transformation Studio composition, singular detection, and Land Analytics scaling', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Transformation Studio/i }));
    expect(screen.getByText('Transformation Pipeline Builder')).toBeInTheDocument();

    // Reverse step order button works
    fireEvent.click(screen.getByRole('button', { name: /Reverse Order/i }));

    // Set scale sx = 0 to trigger singular transformation warning
    const sxInputs = screen.getAllByLabelText(/sx/i);
    fireEvent.change(sxInputs[0]!, { target: { value: '0' } });
    expect(screen.getByRole('alert')).toHaveTextContent(/matrix is singular/i);

    // Navigate to Land Analytics
    fireEvent.click(screen.getByRole('button', { name: /Land Analytics/i }));
    expect(screen.getByText(/Shoelace 2×2 Determinant Breakdown/i)).toBeInTheDocument();
    expect(screen.getByText(/Discrepancy:/i)).toBeInTheDocument();
  });

  it('verifies Matrix Lab tabs and Linear Solver classifications', () => {
    render(<App />);

    // Matrix Lab
    fireEvent.click(screen.getByRole('button', { name: /Matrix Laboratory/i }));
    fireEvent.click(screen.getByRole('tab', { name: /Vector Spaces & Span/i }));
    expect(screen.getByText(/Rank–Nullity Theorem:/i)).toBeInTheDocument();
    expect(screen.getByText(/v ∈ Col\(A\)/i)).toBeInTheDocument();

    // Linear Solver: switch presets (Unique -> Infinite -> Inconsistent)
    fireEvent.click(screen.getByRole('button', { name: /Linear Equation Solver/i }));
    expect(screen.getByText('x1 = 1')).toBeInTheDocument();

    const solverSelect = screen.getByLabelText(/Load linear system preset/i);
    fireEvent.change(solverSelect, { target: { value: '1' } });
    expect(screen.getAllByText(/Infinitely Many Solutions/i).length).toBeGreaterThan(0);

    fireEvent.change(solverSelect, { target: { value: '2' } });
    expect(screen.getByText(/Closest SVD Pseudoinverse Least Squares/i)).toBeInTheDocument();
  });

  it('verifies Orthogonality & LS, Curriculum, and Poly/Reciprocal Solver without removed explorer tabs', () => {
    render(<App />);

    // Removed nav options must not be present in the UI
    expect(screen.queryByRole('button', { name: /Eigenvalue Explorer/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /SVD Explorer/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Guided LAE Demo/i })).toBeNull();

    // Orthogonality & LS
    fireEvent.click(screen.getByRole('button', { name: /Orthogonality & LS/i }));
    expect(screen.getByText(/Goodness of Fit R²/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Gram-Schmidt \(A = QR\)/i }));
    expect(screen.getByText(/‖QᵀQ − I‖_∞/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Orthogonal Projections/i }));
    expect(screen.getByText(/Projection Matrix P = Q Qᵀ/i)).toBeInTheDocument();

    // Poly & Reciprocal Solver
    fireEvent.click(screen.getByRole('button', { name: /Poly & Reciprocal Solver/i }));
    fireEvent.click(screen.getByRole('tab', { name: /Rational Reciprocal/i }));
    expect(screen.getByText(/Valid Solutions/i)).toBeInTheDocument();
    expect(screen.getByText(/x1 = 4/)).toBeInTheDocument();
  });

  it('detects self-intersecting polygon validation and validates workspace JSON import/reset', () => {
    render(<App />);
    const sampleSelect = screen.getByLabelText(/Load sample agricultural parcel/i);
    fireEvent.change(sampleSelect, { target: { value: 'bowtie-invalid' } });
    expect(screen.getByRole('alert')).toHaveTextContent(/Self-intersecting boundary detected/i);

    fireEvent.click(screen.getByRole('button', { name: /Project Workspace/i }));
    const input = screen.getByPlaceholderText(/South Terrace Drip Plan/i);
    fireEvent.change(input, { target: { value: 'East Valley Vineyard' } });
    fireEvent.click(screen.getByRole('button', { name: /Create/i }));
    expect(screen.getAllByText('East Valley Vineyard').length).toBeGreaterThan(0);

    // Test strict JSON import validation helper
    const badRes = validateImportedProjectJson('{"broken": true}');
    expect(badRes.error).toContain('Invalid AgriMatrix project file');
    const badSyntax = validateImportedProjectJson('{not json');
    expect(badSyntax.error).toContain('Failed to parse JSON');
    const badScale = validateImportedProjectJson(
      '{"id":"p","name":"Bad Scale","field":{"coordScaleMeters":-5,"vertices":[]},"transforms":[]}'
    );
    expect(badScale.error).toContain('invalid positive grid scale');
    const recoveredOpt = validateImportedProjectJson(
      '{"id":"p","name":"Recovered","field":{"coordScaleMeters":10,"vertices":[{"id":"1","label":"A","x":0,"y":0}]},"transforms":[],"matrixLab":"CORRUPT"}'
    );
    expect(recoveredOpt.project).toBeDefined();
    expect(Array.isArray(recoveredOpt.project!.matrixLab.matrixA)).toBe(true);
  });

  it('suppresses stale calculations on invalid matrix inputs and self-intersecting centroids', () => {
    render(<App />);

    // Self-intersecting bowtie shows explicit undefined centroid in Land Analytics
    const sampleSelect = screen.getByLabelText(/Load sample agricultural parcel/i);
    fireEvent.change(sampleSelect, { target: { value: 'bowtie-invalid' } });
    fireEvent.click(screen.getByRole('button', { name: /Land Analytics/i }));
    expect(screen.getByText(/Undefined \(Self-intersecting boundary\)/i)).toBeInTheDocument();

    // Invalid entry in determinant scaling test 2x2 matrix blocks fake det computation
    const testCell1 = screen.getByLabelText('Test matrix entry 1');
    fireEvent.change(testCell1, { target: { value: 'bad' } });
    expect(screen.getByText('Invalid input')).toBeInTheDocument();

    // Invalid entry in Matrix Laboratory blocks stale unary determinant & rank
    fireEvent.click(screen.getByRole('button', { name: /Matrix Laboratory/i }));
    const matACell = screen.getByLabelText('A row 1 column 1');
    fireEvent.change(matACell, { target: { value: '1/0' } });
    expect(screen.getAllByText('Invalid').length).toBeGreaterThanOrEqual(4);
  });

  it('recovers cleanly via ErrorBoundary and resolves deep/removed routes safely', () => {
    expect(resolveModuleFromLocation({ pathname: '/matrix', search: '', hash: '' })).toEqual({
      moduleId: 'matrix',
      unknownRoute: null,
    });
    expect(resolveModuleFromLocation({ pathname: '/eigen', search: '', hash: '' })).toEqual({
      moduleId: 'mapper',
      unknownRoute: '/eigen',
    });
    expect(resolveModuleFromLocation({ pathname: '/svd', search: '', hash: '' })).toEqual({
      moduleId: 'mapper',
      unknownRoute: '/svd',
    });
    expect(resolveModuleFromLocation({ pathname: '/demo', search: '', hash: '' })).toEqual({
      moduleId: 'mapper',
      unknownRoute: '/demo',
    });
    expect(resolveModuleFromLocation({ pathname: '/unknown-foo', search: '', hash: '' })).toEqual({
      moduleId: 'mapper',
      unknownRoute: '/unknown-foo',
    });
    expect(
      resolveModuleFromLocation({ pathname: '/Agrimatrix/', search: '', hash: '' }, '/Agrimatrix/')
    ).toEqual({
      moduleId: 'mapper',
      unknownRoute: null,
    });
    expect(
      resolveModuleFromLocation(
        { pathname: '/Agrimatrix/matrix', search: '', hash: '' },
        '/Agrimatrix/'
      )
    ).toEqual({
      moduleId: 'matrix',
      unknownRoute: null,
    });
    expect(moduleToPath('mapper', '/Agrimatrix/')).toBe('/Agrimatrix/');
    expect(moduleToPath('matrix', '/Agrimatrix/')).toBe('/Agrimatrix/matrix');

    const Bomb: React.FC = () => {
      throw new Error('Simulated module failure');
    };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      render(
        <ErrorBoundary scope="module" moduleName="test-module" resetKey="k1">
          <Bomb />
        </ErrorBoundary>
      );
      expect(screen.getByRole('alert')).toHaveTextContent(/Unable to render test-module/i);
      expect(screen.getByRole('alert')).toHaveTextContent(/Simulated module failure/i);
    } finally {
      spy.mockRestore();
    }
  });

  it('verifies Course Topic Map & Worked Examples and Project Overview views without broken links', () => {
    render(<App />);

    // Curriculum 10-Module Cross-Reference + Live Worked Examples
    fireEvent.click(screen.getByRole('button', { name: /LAE 10-Module Guide/i }));
    expect(screen.getByText(/Course-Module-to-Application Cross-Reference/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Verified Worked Examples/i }));
    expect(screen.getByText(/11 Live Verifications/i)).toBeInTheDocument();
    expect(screen.getByText(/102 grid²/i)).toBeInTheDocument();

    // Module 5 worked example link goes safely to Transformation Studio
    fireEvent.click(screen.getByRole('button', { name: /Try in Transform Studio/i }));
    expect(screen.getByText('Transformation Pipeline Builder')).toBeInTheDocument();

    // Project Overview (/about) opens safely and routes back to Field Mapper
    fireEvent.click(screen.getByRole('button', { name: /Project Overview/i }));
    expect(screen.getByText(/1\. Project Objectives/i)).toBeInTheDocument();
    expect(screen.getByText(/3\. Scope, Limitations & Design Boundaries/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Launch Guided Demo/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Open Field Mapper/i }));
    expect(screen.getByText('Interactive Field Parcel Mapper')).toBeInTheDocument();
  });
});
