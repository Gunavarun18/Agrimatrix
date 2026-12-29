import { expect, test, type Download, type Page } from '@playwright/test';
import fs from 'node:fs/promises';

async function readDownloadText(download: Download): Promise<string> {
  const filePath = await download.path();
  if (!filePath) throw new Error('Download path was null');
  return fs.readFile(filePath, 'utf-8');
}

function attachConsoleGuards(page: Page) {
  const consoleErrors: string[] = [];
  const passiveWarnings: string[] = [];
  const pageErrors: string[] = [];

  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  page.on('console', (msg) => {
    const text = msg.text();
    if (msg.type() === 'error') {
      consoleErrors.push(text);
    }
    if (/passive event listener/i.test(text) || /Unable to preventDefault/i.test(text)) {
      passiveWarnings.push(text);
    }
  });

  return { consoleErrors, passiveWarnings, pageErrors };
}

test.describe('AgriMatrix Complete End-to-End Interaction Audit', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
  });

  test('top nav, breadcrumb, tooltip toggle, collapsible sidebar, mobile drawer, theme & reload persistence', async ({
    page,
  }) => {
    const { consoleErrors, passiveWarnings, pageErrors } = attachConsoleGuards(page);

    // Desktop sidebar collapse/expand
    const collapseBtn = page.getByRole('button', { name: 'Collapse sidebar' });
    await collapseBtn.click();
    await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible();
    await page.getByRole('button', { name: 'Expand sidebar' }).click();
    await expect(collapseBtn).toBeVisible();

    // Tooltip click toggle
    await page.getByRole('button', { name: 'Info' }).first().click();
    await expect(page.getByRole('tooltip')).toBeVisible();

    // Display mode & Area unit selectors
    await page.locator('#num-mode-select').selectOption('exact');
    await page.locator('#unit-select').selectOption('ac');
    await expect(page.getByText(/Shoelace Area \(ac\)/)).toBeVisible();

    // Theme toggle + coordinate edit persist across reload
    await page.getByRole('button', { name: /Switch to dark theme/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    const p2x = page.getByLabel('X coordinate for P2');
    await p2x.fill('20');
    await expect(page.getByRole('button', { name: /Save\*/i })).toBeVisible();
    await page.getByRole('button', { name: /Save\*/i }).click();
    await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible();

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByLabel('X coordinate for P2')).toHaveValue('20');
    await expect(page.getByText(/Shoelace Area \(ac\)/)).toBeVisible();

    // Toggle back to light theme & test mobile responsive drawer
    await page.getByRole('button', { name: /Switch to light theme/i }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    await page.getByLabel('Mobile number display mode').selectOption('decimal');
    await page.getByLabel('Mobile preferred area unit').selectOption('ha');
    await page.getByRole('button', { name: 'Close navigation menu' }).click();
    await expect(page.getByText(/Shoelace Area \(ha\)/)).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 800 });

    // Breadcrumb click navigates to Project Workspace
    await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('button', { name: 'AgriMatrix' }).click();
    await expect(page.getByText(/Saved Projects \(/i)).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(passiveWarnings).toEqual([]);
  });

  test('Field Mapper: vertex dragging, wheel zoom, Add Vertex Mode, scale input, table ops, CSV, modal', async ({
    page,
  }) => {
    const { consoleErrors, passiveWarnings, pageErrors } = attachConsoleGuards(page);

    // Canvas buttons: zoom, origin, fit, snap, checkboxes
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await page.getByRole('button', { name: 'Zoom out' }).click();
    await page.getByRole('button', { name: 'Center on origin (0,0)' }).click();
    await page.getByRole('button', { name: 'Fit parcel to view' }).click();
    await page.getByLabel('Grid snap increment').selectOption('0.25');

    // Wheel zoom over SVG should emit zero passive listener warnings
    const svg = page.getByRole('img', { name: 'Interactive agricultural coordinate parcel map' });
    const box = await svg.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.wheel(0, -120);

    await page.getByLabel('Edges').uncheck();
    await page.getByLabel('Centroid').uncheck();
    await page.getByLabel('BBox').check();

    // Drag vertex P2 dynamically
    const p2Label = svg.locator('text', { hasText: 'P2' });
    const p2Box = await p2Label.boundingBox();
    expect(p2Box).not.toBeNull();
    const xBefore = await page.getByLabel('X coordinate for P2').inputValue();
    const startX = p2Box!.x - 6;
    const startY = p2Box!.y + p2Box!.height + 3;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX + 45, startY - 30, { steps: 6 });
    await page.mouse.up();
    const xAfterDrag = await page.getByLabel('X coordinate for P2').inputValue();
    expect(xAfterDrag).not.toBe(xBefore);

    // Keyboard arrow nudge
    await svg.focus();
    await page.keyboard.press('ArrowRight');
    const xAfterKey = await page.getByLabel('X coordinate for P2').inputValue();
    expect(Number(xAfterKey)).toBeGreaterThan(Number(xAfterDrag));

    // Add Vertex Mode -> click grid -> appends P5 -> delete P5
    await page.getByRole('button', { name: 'Add Vertex Mode', exact: true }).click();
    await page.mouse.click(box!.x + box!.width * 0.7, box!.y + box!.height * 0.35);
    await expect(page.getByLabel('X coordinate for P5')).toBeVisible();
    await page.getByRole('button', { name: 'Delete vertex P5' }).click();
    await expect(page.getByLabel('X coordinate for P5')).toBeHidden();

    // Table controls: Move up/down, Flip, Copy, CSV export
    await page.getByRole('button', { name: 'Move P2 down' }).click();
    await page.getByRole('button', { name: /Flip/i }).click();
    await page.getByRole('button', { name: /Copy/i }).click();

    const csvPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /CSV/i }).click();
    const csvText = await readDownloadText(await csvPromise);
    expect(csvText).toContain('Index,Label,X_Grid,Y_Grid');

    // Grid Scale clear + negative validation + valid typing
    const scaleInput = page.getByLabel(/Grid Scale/i);
    await scaleInput.fill('0');
    await expect(page.getByText('Must be > 0')).toBeVisible();
    await scaleInput.fill('2.5');
    await expect(scaleInput).toHaveValue('2.5');
    await expect(page.getByText('Must be > 0')).toBeHidden();

    // Load bowtie invalid sample -> alert appears -> Escape dismisses Reset modal -> Confirm resets
    await page.getByLabel('Load sample agricultural parcel').selectOption('bowtie-invalid');
    await expect(page.getByRole('alert')).toHaveText(/Self-intersecting boundary/i);

    await page.getByRole('button', { name: /Reset Field/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.getByRole('alert')).toHaveText(/Self-intersecting boundary/i);

    await page.getByRole('button', { name: /Reset Field/i }).click();
    await page.getByRole('button', { name: 'Reset Parcel' }).click();
    await expect(page.getByLabel('X coordinate for P2')).toHaveValue('16');

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(passiveWarnings).toEqual([]);
  });

  test('Transformation Studio & Land Analytics: pipeline ops, drafts, sliders, inverse verify, scaling', async ({
    page,
  }) => {
    const { consoleErrors, passiveWarnings, pageErrors } = attachConsoleGuards(page);

    await page.getByRole('button', { name: 'Transformation Studio' }).click();
    await expect(page.getByText('Transformation Pipeline Builder')).toBeVisible();

    // Smooth typing "-" then "-30" in Rotation angle text input + range slider sync
    const rotDegInput = page.getByLabel('Rotation angle degrees').first();
    await rotDegInput.fill('-');
    await expect(rotDegInput).toHaveValue('-');
    await rotDegInput.fill('-30');
    await page.locator('input[type="range"]').first().fill('45');
    await expect(rotDegInput).toHaveValue('45');

    // Add Shear, Reflection (angle), Translation, Custom 3x3
    await page.getByRole('button', { name: 'Reflection', exact: true }).click();
    await page.getByRole('button', { name: 'Custom 3×3', exact: true }).click();
    await page.getByLabel('Custom matrix entry (3, 1)').fill('0.05');
    await expect(page.getByText(/Non-affine projective matrix detected/i)).toBeVisible();
    await page.getByLabel('Custom matrix entry (3, 1)').fill('0');

    // Reorder & Toggle Eye & Reverse Order & Verify M^-1 Restore
    await page.getByRole('button', { name: /Reverse Order/i }).click();
    await page.getByRole('button', { name: 'Disable step' }).first().click();
    await page.getByRole('button', { name: 'Enable step' }).first().click();
    await page.getByRole('button', { name: /Verify M⁻¹ Restore/i }).click();
    await expect(page.getByRole('button', { name: /Showing M⁻¹/i })).toBeVisible();

    // Singular scale triggers warning
    const sxInput = page.getByLabel('sx').first();
    await sxInput.fill('0');
    await expect(page.getByRole('alert')).toHaveText(/matrix is singular/i);
    await sxInput.fill('2');

    // CSV download & Apply to Field
    const trCsvPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /^CSV$/i }).click();
    expect(await readDownloadText(await trCsvPromise)).toContain('Orig_X,Orig_Y,Transformed_X');

    await page.getByRole('button', { name: /Apply to Field/i }).click();
    await expect(page.getByText(/Transformed coordinates written to Field Mapper/i)).toBeVisible();

    // Clear modal Cancel -> Confirm
    await page.getByRole('button', { name: /^Clear$/i }).click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: /^Clear$/i }).click();
    await page.getByRole('button', { name: 'Clear Pipeline' }).click();
    await expect(page.getByText(/Identity matrix I₃ active/i)).toBeVisible();

    // Land Analytics
    await page.getByRole('button', { name: 'Land Analytics' }).click();
    await page.getByRole('button', { name: 'Sync Matrix from Transform Studio' }).click();
    await page.getByLabel('Test matrix entry 1').fill('bad');
    await expect(page.getByText('Invalid input')).toBeVisible();
    await page.getByLabel('Test matrix entry 1').fill('3');
    await expect(page.getByText(/Discrepancy:/i)).toBeVisible();

    const anaCsv = page.waitForEvent('download');
    await page.getByRole('button', { name: /^CSV$/i }).click();
    expect(await readDownloadText(await anaCsv)).toContain('Edge_Index,From,To');

    const anaJson = page.waitForEvent('download');
    await page.getByRole('button', { name: /^JSON$/i }).click();
    expect(await readDownloadText(await anaJson)).toContain('"conversions"');

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(passiveWarnings).toEqual([]);
  });

  test('Matrix Lab, Linear Solver, Curriculum Launch, Poly Solver, and Project Round-Trip', async ({
    page,
  }) => {
    const { consoleErrors, passiveWarnings, pageErrors } = attachConsoleGuards(page);

    // 1. Matrix Laboratory: preset reload twice after editing!
    await page.getByRole('button', { name: 'Matrix Laboratory' }).click();
    const matPreset = page.getByLabel('Load matrix preset');
    await matPreset.selectOption('0');
    const a11 = page.getByLabel('A row 1 column 1');
    await a11.fill('99');
    await matPreset.selectOption('0');
    await expect(a11).toHaveValue('2');

    await page.getByRole('button', { name: /Swap A ↔ B/i }).click();
    await page.getByRole('button', { name: /A − B/i }).click();
    await page.getByRole('tab', { name: /REF \/ RREF & Row Steps/i }).click();
    await page.getByRole('tab', { name: /Matrix Inverse/i }).click();
    await page.getByRole('tab', { name: /Vector Spaces & Span/i }).click();
    await page.getByLabel('Target vector component 1').fill('bad');
    await expect(page.getByText('Fix invalid entry in v')).toBeVisible();
    await page.getByLabel('Target vector component 1').fill('4');

    const matJson = page.waitForEvent('download');
    await page.getByRole('button', { name: /Export JSON/i }).click();
    expect(await readDownloadText(await matJson)).toContain('"determinantA"');

    // 2. Linear Solver -> Gaussian vs Gauss-Jordan -> Inconsistent SVD Pseudoinverse
    await page.getByRole('button', { name: 'Linear Equation Solver' }).click();
    await page.getByLabel('Elimination method').selectOption('gaussian');
    await page.getByLabel('Load linear system preset').selectOption('2');
    await expect(page.getByText(/Closest SVD Pseudoinverse Least Squares/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Open Least Squares Curve Studio/i })).toHaveCount(0);

    // 3. Curriculum Module 7 Launch -> Matrix Lab & Module 9 Launch -> Linear Solver
    await page.getByRole('button', { name: 'LAE 10-Module Guide' }).click();
    await page.getByRole('button', { name: /Orthogonality & Gram-Schmidt/i }).click();
    await page.getByRole('button', { name: /Open Matrix Lab/i }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Matrix Laboratory/i);

    await page.getByRole('button', { name: 'LAE 10-Module Guide' }).click();
    await page.getByRole('button', { name: /Least Squares Approximation/i }).click();
    await page.getByRole('button', { name: /Open in Linear Solver/i }).click();
    await expect(page.getByText(/Closest SVD Pseudoinverse Least Squares/i)).toBeVisible();

    // 4. Poly & Reciprocal Solver tabs & presets
    await page.getByRole('button', { name: 'Poly & Reciprocal Solver' }).click();
    await page.getByRole('button', { name: 'Complex: x² + 4' }).click();
    await expect(page.getByText(/2i/).first()).toBeVisible();
    await page.getByRole('tab', { name: /Symmetric Reciprocal/i }).click();
    await expect(page.getByText(/Reciprocal Root Pairs/i)).toBeVisible();
    await page.getByRole('tab', { name: /Rational Reciprocal/i }).click();
    await expect(page.getByText(/Excluded Domain Values/i)).toBeVisible();

    // 5. Project Workspace: Create, Switch Isolation, Export JSON, Malformed & Valid Import, Delete, Factory Reset
    await page.getByRole('button', { name: 'Project Workspace' }).click();
    await page.getByPlaceholder(/South Terrace Drip Plan/i).fill('Playwright Survey');
    await page.getByRole('button', { name: 'Create' }).click();
    await expect(page.getByText('Playwright Survey').first()).toBeVisible();

    // Edit P1 in Playwright Survey -> verify Field Mapper keeps clean draft isolation -> Export
    await page.getByRole('button', { name: 'Field Mapper' }).click();
    await page.getByLabel('X coordinate for P1').fill('5');
    await page.getByRole('button', { name: 'Project Workspace' }).click();

    const jsonDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Export Active JSON/i }).click();
    const exportedJson = await readDownloadText(await jsonDownloadPromise);
    expect(exportedJson).toContain('Playwright Survey');

    // Invalid JSON file rejected with alert
    await page.locator('input[type="file"]').setInputFiles({
      name: 'syntax-error.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{broken'),
    });
    await expect(page.getByRole('alert')).toHaveText(/Failed to parse JSON file/i);

    // Import JSON with corrupted matrixLab optional block -> sanitizes cleanly without crashing Matrix Lab
    await page.locator('input[type="file"]').setInputFiles({
      name: 'bad-optional.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        '{"id":"x","name":"Sanitized Project","field":{"coordScaleMeters":10,"vertices":[{"id":"1","label":"P1","x":0,"y":0},{"id":"2","label":"P2","x":4,"y":0},{"id":"3","label":"P3","x":0,"y":3}]},"transforms":[],"matrixLab":"CORRUPT"}'
      ),
    });
    await expect(page.getByText(/Imported "Sanitized Project" cleanly/i)).toBeVisible();
    await page.getByRole('button', { name: 'Matrix Laboratory' }).click();
    await expect(page.getByText('Matrix A (Primary)')).toBeVisible();

    // Re-import full exported project + Delete one + Factory Reset Workspace
    await page.getByRole('button', { name: 'Project Workspace' }).click();
    await page.locator('input[type="file"]').setInputFiles({
      name: 'valid-project.json',
      mimeType: 'application/json',
      buffer: Buffer.from(exportedJson),
    });
    await expect(page.getByText(/Imported "Playwright Survey" cleanly/i)).toBeVisible();

    await page.getByRole('button', { name: /Delete Sanitized Project/i }).click();
    await page.getByRole('button', { name: 'Delete Project' }).click();

    await page.getByRole('button', { name: /Factory Reset Workspace/i }).click();
    await page.getByRole('button', { name: 'Reset Everything' }).click();
    await expect(page.getByText(/Saved Projects \(1\)/i)).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(passiveWarnings).toEqual([]);
  });

  test('Deployment Smoke: direct deep routes, refresh, Back/Forward, unknown route, corrupted storage recovery & overflow', async ({
    page,
  }) => {
    const { consoleErrors, passiveWarnings, pageErrors } = attachConsoleGuards(page);
    const httpFailures: string[] = [];
    page.on('response', (res) => {
      if (res.status() >= 400) {
        httpFailures.push(`${res.status()} ${res.url()}`);
      }
    });

    // 1. Direct deep-link navigation + page refresh preserves exact route + document metadata
    await page.goto('/matrix');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page).toHaveTitle(/AgriMatrix/i);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Matrix Laboratory/i);
    await page.reload();
    await expect(page).toHaveURL(/\/matrix$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Matrix Laboratory/i);

    // 2. Navigate to /solver via sidebar -> test browser Back / Forward history
    await page.getByRole('button', { name: 'Linear Equation Solver' }).click();
    await expect(page).toHaveURL(/\/solver$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/matrix$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Matrix Laboratory/i);
    await page.goForward();
    await expect(page).toHaveURL(/\/solver$/);

    // 3. Unknown & removed routes fall back gracefully to Field Mapper with notice
    for (const removedRoute of ['/non-existent-module', '/eigen', '/svd', '/demo', '/orthogonality']) {
      await page.goto(removedRoute);
      await expect(page.getByRole('alert')).toHaveText(/was not found — loaded Field Mapper/i);
    }
    await page.getByRole('button', { name: 'Dismiss' }).click();
    await expect(page).toHaveURL(/\/$/);

    // 4. Corrupted localStorage payload auto-repairs cleanly across page reload
    await page.evaluate(() => {
      localStorage.setItem('agrimatrix.workspace.v1', '{broken-json');
    });
    await page.reload();
    await expect(page.getByRole('alert').first()).toHaveText(/Could not read saved browser workspace/i);

    await page.evaluate(() => {
      localStorage.setItem(
        'agrimatrix.workspace.v1',
        JSON.stringify({
          activeProjectId: 'p1',
          projects: [
            {
              id: 'p1',
              name: 'Partial Corrupt',
              field: { coordScaleMeters: -9, vertices: [{ id: '1', label: 'A', x: 0, y: 0 }, { id: '2', label: 'B', x: 5, y: 0 }, { id: '3', label: 'C', x: 0, y: 4 }] },
              transforms: [],
              matrixLab: 'BROKEN',
            },
          ],
        })
      );
    });
    await page.reload();
    await expect(page.getByRole('alert').first()).toHaveText(/automatically repaired/i);
    await page.goto('/matrix');
    await expect(page.getByText('Matrix A (Primary)')).toBeVisible();

    // 5. Accessibility Skip Link + Mobile Drawer Escape dismissal
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.keyboard.press('Tab');
    const skipLink = page.getByRole('link', { name: 'Skip to main content' });
    await expect(skipLink).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main-content')).toBeFocused();

    // 6. Responsive overflow audit across ALL 9 remaining routes at Desktop, Tablet & Mobile viewports
    const routes = [
      '/',
      '/transform',
      '/analytics',
      '/matrix',
      '/solver',
      '/curriculum',
      '/poly-solver',
      '/about',
      '/workspace',
    ];
    for (const vp of [
      { width: 1280, height: 800 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(vp);
      for (const route of routes) {
        await page.goto(route);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        const check = await page.evaluate(() => {
          const h1Count = document.querySelectorAll('h1').length;
          const unnamedButtons = Array.from(document.querySelectorAll('button'))
            .filter((b) => {
              const style = window.getComputedStyle(b);
              if (style.display === 'none' || style.visibility === 'hidden') return false;
              const name = (b.getAttribute('aria-label') || b.textContent || '').trim();
              return name.length === 0;
            })
            .map((b) => b.outerHTML.slice(0, 80));
          return {
            scrollW: document.documentElement.scrollWidth,
            innerW: window.innerWidth,
            h1Count,
            unnamedButtons,
          };
        });
        expect(check.scrollW, `Horizontal overflow on ${route} at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(check.innerW);
        expect(check.h1Count, `Expected single <h1> on ${route}`).toBe(1);
        expect(check.unnamedButtons, `Unnamed buttons on ${route}`).toEqual([]);
      }
    }

    // Mobile menu opens & closes with Escape
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    await expect(page.getByRole('dialog', { name: 'Navigation menu' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Navigation menu' })).toBeHidden();

    expect(httpFailures).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(passiveWarnings).toEqual([]);
  });

  test('Exhaustive Control Coverage: Print, Empty/Restore, Background Pan, MatrixGridInput, Resizers, SVD Selects, Extraneous Roots & Workspace Actions', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      (window as unknown as { __printCount: number }).__printCount = 0;
      window.print = () => {
        (window as unknown as { __printCount: number }).__printCount += 1;
      };
    });
    await page.goto('/');
    const { consoleErrors, passiveWarnings, pageErrors } = attachConsoleGuards(page);

    // Topbar Print trigger works without hanging
    await page.getByRole('button', { name: 'Print current view' }).click();
    expect(await page.evaluate(() => (window as unknown as { __printCount: number }).__printCount)).toBe(1);

    // Note: Playwright test clears localStorage at start unless pre-seeded; also verify Delete P1..P5 cleanly
    await page.getByLabel('Parcel Name').fill('Audit North Parcel');
    await page.getByLabel('Crop / Agronomy Note').fill('Irrigated Maize');
    const svg = page.getByRole('img', { name: 'Interactive agricultural coordinate parcel map' });
    const box = await svg.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x + 30, box!.y + 30);
    await page.mouse.down();
    await page.mouse.move(box!.x + 90, box!.y + 70, { steps: 4 });
    await page.mouse.up();
    await page.getByRole('button', { name: 'Fit parcel to view' }).click();

    await page.getByRole('button', { name: 'Add Vertex', exact: true }).click();
    await page.getByRole('button', { name: 'Move P2 up' }).click();
    for (const lbl of ['P1', 'P2', 'P3', 'P4', 'P5']) {
      const btn = page.getByRole('button', { name: `Delete vertex ${lbl}` });
      if (await btn.count()) await btn.click();
    }
    await expect(page.getByText(/No vertices in parcel/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Flip/i })).toBeDisabled();
    await expect(page.getByRole('button', { name: /Copy/i })).toBeDisabled();
    await expect(page.getByRole('button', { name: /CSV/i })).toBeDisabled();
    await page.getByRole('button', { name: /Restore Sample Parcel/i }).click();
    await expect(page.getByLabel('X coordinate for P2')).toHaveValue('16');

    // Transformation Studio: Scaling, Shear, Translation, Reflection angle, Move Earlier/Later, Remove step
    await page.getByRole('button', { name: 'Transformation Studio' }).click();
    await page.getByRole('button', { name: 'Reflection', exact: true }).click();
    await page.getByRole('button', { name: 'Shear', exact: true }).click();
    await page.getByRole('button', { name: 'Translation', exact: true }).click();
    await page.getByLabel('Reflection axis').first().selectOption('angle');
    await expect(page.getByLabel('Reflection line angle')).toBeVisible();
    await page.getByRole('button', { name: 'Move step later' }).first().click();
    await page.getByRole('button', { name: 'Move step earlier' }).nth(1).click();
    await page.getByRole('button', { name: 'Remove step' }).last().click();

    // Matrix Laboratory: MatrixGridInput +, -, I, 0, LaTeX copy, all binary ops, disabled export on invalid entry
    await page.getByRole('button', { name: 'Matrix Laboratory' }).click();
    await page.getByRole('button', { name: /LaTeX/i }).first().click();
    await expect(page.getByText('Copied').first()).toBeVisible();
    await page.getByRole('button', { name: 'A + B' }).click();
    await page.getByRole('button', { name: 'A × B' }).click();
    await page.getByRole('button', { name: 'B × A' }).click();
    await page.getByRole('button', { name: 'c · A' }).click();
    await page.getByRole('button', { name: 'Aᵀ (Transpose)' }).click();
    await page.getByRole('button', { name: 'Add row' }).first().click();
    await page.getByRole('button', { name: 'Remove row' }).first().click();
    await page.getByRole('button', { name: 'Add column' }).first().click();
    await page.getByRole('button', { name: 'Remove column' }).first().click();
    await page.locator('button[title="Fill Identity pattern"]').first().click();
    await page.locator('button[title="Zero matrix"]').first().click();
    await page.getByLabel('A row 1 column 1').fill('bad');
    await expect(page.getByRole('button', { name: /Export JSON/i })).toBeDisabled();
    await page.getByLabel('Load matrix preset').selectOption('0');

    // Linear Solver: RHS b validation, resize +, -
    await page.getByRole('button', { name: 'Linear Equation Solver' }).click();
    await page.getByRole('button', { name: 'Add row' }).first().click();
    await page.getByLabel('RHS b row 4').fill('1/0');
    await expect(page.getByRole('alert')).toHaveText(/Denominator cannot be zero/i);
    await page.getByRole('button', { name: 'Remove row' }).first().click();

    // Curriculum -> Poly Solver link & Extraneous Root filtering
    await page.getByRole('button', { name: 'LAE 10-Module Guide' }).click();
    await page.getByRole('button', { name: /Open Poly & Reciprocal Solver/i }).click();
    await page.getByLabel('Polynomial degree').selectOption('4');
    await page.getByRole('tab', { name: 'Symmetric Reciprocal' }).click();
    await page.getByLabel('Reciprocal polynomial variant').selectOption('odd-plus');
    await page.getByRole('tab', { name: /Rational Reciprocal/i }).click();
    // 0/(x-2) + 1/x = 1 => extraneous x=2, valid x=1
    const ratInputs = page.locator('label:has-text("a =") input, label:has-text("h₁ =") input, label:has-text("b =") input, label:has-text("h₂ =") input, label:has-text("c =") input');
    await ratInputs.nth(0).fill('0');
    await ratInputs.nth(1).fill('2');
    await ratInputs.nth(2).fill('1');
    await ratInputs.nth(3).fill('0');
    await ratInputs.nth(4).fill('1');
    await expect(page.getByText(/Discarded extraneous root\(s\):/i)).toBeVisible();
    await expect(page.getByText(/x1 = 1/)).toBeVisible();

    // Project Workspace: Printable Report, Duplicate, Switch Load, Empty Title validation, disabled Delete on 1 project
    await page.getByRole('button', { name: 'Project Workspace' }).click();
    await page.getByRole('button', { name: /Printable Report/i }).click();
    expect(await page.evaluate(() => (window as unknown as { __printCount: number }).__printCount)).toBe(2);

    await page.getByLabel('Project Title').fill('');
    await expect(page.getByText(/Project title should not be empty/i)).toBeVisible();
    await page.getByLabel('Project Title').fill('Audit Primary Survey');
    await page.getByLabel('Survey Description / Notes').fill('Verified interaction notes');

    await page.getByRole('button', { name: 'Duplicate' }).click();
    await expect(page.getByText(/Saved Projects \(2\)/i)).toBeVisible();
    await page.getByRole('button', { name: 'Load' }).first().click();
    const rowExport = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export Audit Primary Survey', exact: true }).click();
    expect(await readDownloadText(await rowExport)).toContain('Audit Primary Survey');

    // Clear workspace, create/rename, duplicate, switch, empty title check
    await page.getByRole('button', { name: /Factory Reset Workspace/i }).click();
    await page.getByRole('button', { name: 'Reset Everything' }).click();
    await expect(page.getByRole('button', { name: /Delete /i })).toBeDisabled();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(passiveWarnings).toEqual([]);
  });

  test('Sidebar simplification, Curriculum Examples, and Project Overview navigation integrity', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Eigenvalue Explorer' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'SVD Explorer' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Guided LAE Demo' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Orthogonality & LS' })).toHaveCount(0);

    await page.getByRole('button', { name: 'LAE 10-Module Guide' }).click();
    await expect(page.getByText(/Course-Module-to-Application Cross-Reference/i)).toBeVisible();
    await page.getByRole('tab', { name: /Verified Worked Examples/i }).click();
    await expect(page.getByText(/11 Live Verifications/i)).toBeVisible();
    await expect(page.getByText(/102 grid²/)).toBeVisible();

    await page.getByRole('button', { name: /Try in Transform Studio/i }).click();
    await expect(page).toHaveURL(/\/transform$/);

    await page.getByRole('button', { name: 'Project Overview' }).click();
    await expect(page).toHaveURL(/\/about$/);
    await expect(page.getByText(/2\. Mathematical & Numerical Methodology/i)).toBeVisible();
    await expect(page.getByText(/3\. Scope, Limitations & Design Boundaries/i)).toBeVisible();
    await page.getByRole('button', { name: /Open Field Mapper/i }).click();
    await expect(page).toHaveURL(/\/$/);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('Aurora University Area & Building Area presets, courtyard cutouts, editing, CSV & save persistence', async ({
    page,
  }) => {
    const { consoleErrors, passiveWarnings, pageErrors } = attachConsoleGuards(page);

    await page.locator('#unit-select').selectOption('m2');

    const sampleSelect = page.getByLabel('Load sample agricultural parcel');
    await expect(sampleSelect.locator('option', { hasText: 'Aurora University Area' })).toHaveCount(1);
    await expect(
      sampleSelect.locator('option', { hasText: 'Aurora University Building Area' })
    ).toHaveCount(1);

    // 1. Load Aurora University Area (4 courtyard holes)
    await sampleSelect.selectOption('aurora-university-area');
    await expect(page.locator('#field-parcel-name')).toHaveValue('Aurora University Area');
    await expect(page.getByText(/Valid \(4 Holes\)/i)).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Courtyard 1 (4)' })).toBeVisible();

    const netMetricText = await page.getByText(/Net \d+\.\d+ m²/).textContent();
    const netMeters = Number(/Net (\d+\.\d+) m²/.exec(netMetricText ?? '')?.[1] ?? '0');
    expect(netMeters).toBeGreaterThan(7000);
    expect(netMeters).toBeLessThan(9500);

    const auroraNetPerim = await page
      .getByText(/Outer \d+\.\d+ m · Internal \d+\.\d+ m \(4 holes\)/)
      .textContent();
    expect(auroraNetPerim).toContain('462.47 m');

    // CSV includes Ring column + Hole rings
    const csvPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /CSV/i }).click();
    const csvText = await readDownloadText(await csvPromise);
    expect(csvText).toContain('Index,Label,X_Grid,Y_Grid,X_Meters,Y_Meters,Ring');
    expect(csvText).toContain('Outer');
    expect(csvText).toContain('Hole_1');
    expect(csvText).toContain('Hole_4');

    // 2. Switch to Aurora University Building Area (no holes, full outer enclosed area)
    await sampleSelect.selectOption('aurora-university-building-area');
    await expect(page.locator('#field-parcel-name')).toHaveValue('Aurora University Building Area');
    await expect(page.getByRole('tab', { name: 'Courtyard 1 (4)' })).toHaveCount(0);
    const fullAreaText = await page.getByText(/\d+\.\d+ m²/).first().textContent();
    const fullMeters = Number(/(\d+\.\d+) m²/.exec(fullAreaText ?? '')?.[1] ?? '0');
    expect(fullMeters).toBeGreaterThan(netMeters);

    // 3. Switch back to Aurora University Area, edit Courtyard 1 vertex -> net area updates live, save & reload
    await sampleSelect.selectOption('aurora-university-area');
    await page.getByRole('tab', { name: 'Courtyard 1 (4)' }).click();
    const h13x = page.getByLabel('X coordinate for H1.3');
    await expect(h13x).toBeVisible();
    await h13x.fill('65');
    const updatedNetText = await page.getByText(/Net \d+\.\d+ m²/).textContent();
    const updatedMeters = Number(/Net (\d+\.\d+) m²/.exec(updatedNetText ?? '')?.[1] ?? '0');
    expect(updatedMeters).not.toBeCloseTo(netMeters, 1);

    await page.getByRole('button', { name: /Save\*/i }).click();
    await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible();
    await page.reload();
    await expect(page.locator('#field-parcel-name')).toHaveValue('Aurora University Area');
    await expect(page.getByText(/Valid \(4 Holes\)/i)).toBeVisible();

    // Responsive check across Desktop, Tablet, Mobile
    for (const vp of [
      { width: 1280, height: 800 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(vp);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      expect(overflow).toBeLessThanOrEqual(1);
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(passiveWarnings).toEqual([]);
  });
});
