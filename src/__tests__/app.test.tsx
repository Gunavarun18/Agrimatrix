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

  it('verifies Curriculum and Poly/Reciprocal Solver without removed tabs', () => {
    render(<App />);

    // Removed nav options must not be present in the UI
    expect(screen.queryByRole('button', { name: /Eigenvalue Explorer/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /SVD Explorer/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Guided LAE Demo/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Orthogonality & LS/i })).toBeNull();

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
    expect(resolveModuleFromLocation({ pathname: '/orthogonality', search: '', hash: '' })).toEqual({
      moduleId: 'mapper',
      unknownRoute: '/orthogonality',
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

  it('loads Aurora University presets, calculates net vs full area, and preserves holes across JSON import', () => {
    render(<App />);
    const sampleSelect = screen.getByLabelText(/Load sample agricultural parcel/i) as HTMLSelectElement;
    const optionTexts = Array.from(sampleSelect.options).map((o) => o.text);
    expect(optionTexts).toContain('Aurora University Area');
    expect(optionTexts).toContain('Aurora University Building Area');
    expect(optionTexts).toContain('North Pivot Loam (Trapezoid)');

    fireEvent.change(sampleSelect, { target: { value: 'aurora-university-area' } });
    expect(screen.getByText(/Valid \(4 Holes\)/i)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Courtyard 1 \(4\)/i })).toBeInTheDocument();
    const netText = screen.getByText(/Net \d+\.\d+ m²/i).textContent ?? '';
    const netMatch = /Net (\d+\.\d+) m²/.exec(netText);
    expect(netMatch).not.toBeNull();

    fireEvent.change(sampleSelect, { target: { value: 'aurora-university-building-area' } });
    expect(screen.getByText(/Valid Simple Polygon/i)).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Courtyard 1/i })).toBeNull();

    const imported = validateImportedProjectJson(
      JSON.stringify({
        id: 'au-saved',
        name: 'Aurora Saved',
        field: {
          id: 'aurora-university-area',
          name: 'Aurora University Area',
          cropType: 'Campus',
          soilNote: 'Approx',
          coordScaleMeters: 1,
          vertices: [
            { id: '1', label: 'P1', x: 0, y: 0 },
            { id: '2', label: 'P2', x: 100, y: 0 },
            { id: '3', label: 'P3', x: 100, y: 60 },
            { id: '4', label: 'P4', x: 0, y: 60 },
          ],
          holes: [
            [
              { id: 'h1', label: 'H1.1', x: 20, y: 20 },
              { id: 'h2', label: 'H1.2', x: 20, y: 40 },
              { id: 'h3', label: 'H1.3', x: 40, y: 40 },
              { id: 'h4', label: 'H1.4', x: 40, y: 20 },
            ],
          ],
        },
        transforms: [],
      })
    );
    expect(imported.project?.field.holes).toHaveLength(1);

    const badHole = validateImportedProjectJson(
      JSON.stringify({
        id: 'au-bad',
        name: 'Aurora Bad Hole',
        field: {
          id: 'aurora-bad',
          name: 'Bad',
          cropType: 'Campus',
          soilNote: 'Bad',
          coordScaleMeters: 1,
          vertices: [{ id: '1', label: 'P1', x: 0, y: 0 }],
          holes: [[{ id: 'h1', label: 'H1', x: null, y: 10 }]],
        },
        transforms: [],
      })
    );
    expect(badHole.error).toContain('hole');
  });
});
