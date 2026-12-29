import { createInitialWorkspaceProject } from '../data/presets';
import type { NumberDisplayMode, Point2D, ThemeMode, WorkspaceProject } from '../types/agrimatrix';

const WORKSPACE_STORAGE_KEY = 'agrimatrix.workspace.v1';
const THEME_STORAGE_KEY = 'agrimatrix.theme.v1';
const DISPLAY_MODE_STORAGE_KEY = 'agrimatrix.numMode.v1';

export interface StoredWorkspaceState {
  activeProjectId: string;
  projects: WorkspaceProject[];
}

export function loadThemePreference(): ThemeMode {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'dark' || raw === 'light') return raw;
  } catch {
    // ignore storage failures
  }
  return 'light';
}

export function saveThemePreference(theme: ThemeMode): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage failures
  }
}

export function loadNumberDisplayMode(): NumberDisplayMode {
  try {
    const raw = localStorage.getItem(DISPLAY_MODE_STORAGE_KEY);
    if (raw === 'auto' || raw === 'exact' || raw === 'decimal') return raw;
  } catch {
    // ignore
  }
  return 'auto';
}

export function saveNumberDisplayMode(mode: NumberDisplayMode): void {
  try {
    localStorage.setItem(DISPLAY_MODE_STORAGE_KEY, mode);
  } catch {
    // ignore
  }
}

export function isValidWorkspaceProject(candidate: unknown): candidate is WorkspaceProject {
  if (!candidate || typeof candidate !== 'object') return false;
  const obj = candidate as Record<string, unknown>;
  if (typeof obj.id !== 'string' || typeof obj.name !== 'string') return false;
  if (!obj.field || typeof obj.field !== 'object') return false;
  const field = obj.field as Record<string, unknown>;
  if (!Array.isArray(field.vertices)) return false;
  if (!Array.isArray(obj.transforms)) return false;
  return true;
}

function isStringGrid(val: unknown): val is string[][] {
  return (
    Array.isArray(val) &&
    val.length > 0 &&
    val.every(
      (row) => Array.isArray(row) && row.length > 0 && row.every((c) => typeof c === 'string')
    )
  );
}

function isStringArray(val: unknown): val is string[] {
  return Array.isArray(val) && val.every((v) => typeof v === 'string');
}

function parseFiniteCoord(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : NaN;
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val);
    return Number.isFinite(n) ? n : NaN;
  }
  return NaN;
}

function sanitizeWorkspaceProject(
  candidate: WorkspaceProject,
  options?: { preserveId?: boolean; preserveUpdatedAt?: boolean; rejectInvalidScale?: boolean }
): { project?: WorkspaceProject; error?: string; repaired: boolean } {
  const template = createInitialWorkspaceProject(String(Date.now()));
  const candRec = candidate as unknown as Record<string, unknown>;

  let repaired = false;
  let coordScaleMeters = Number(candidate.field.coordScaleMeters);
  if (!Number.isFinite(coordScaleMeters) || coordScaleMeters <= 0) {
    if (options?.rejectInvalidScale) {
      return {
        error: 'Imported project has an invalid positive grid scale (coordScaleMeters).',
        repaired: false,
      };
    }
    coordScaleMeters = 10;
    repaired = true;
  }

  const vertices = candidate.field.vertices.map((v, idx) => ({
    id: typeof v?.id === 'string' ? v.id : `v-${idx}`,
    label: typeof v?.label === 'string' ? v.label : `P${idx + 1}`,
    x: parseFiniteCoord(v?.x),
    y: parseFiniteCoord(v?.y),
  }));

  if (vertices.some((v) => !Number.isFinite(v.x) || !Number.isFinite(v.y))) {
    return {
      error: 'Project contains non-finite vertex coordinates.',
      repaired: false,
    };
  }

  let sanitizedHoles: Point2D[][] | undefined;
  const rawHoles = (candidate.field as { holes?: unknown }).holes;
  if (rawHoles !== undefined) {
    if (!Array.isArray(rawHoles)) {
      repaired = true;
    } else {
      sanitizedHoles = [];
      for (let hIdx = 0; hIdx < rawHoles.length; hIdx++) {
        const rawRing = rawHoles[hIdx];
        if (!Array.isArray(rawRing)) {
          repaired = true;
          continue;
        }
        const ring: Point2D[] = rawRing.map((v, vIdx) => {
          const item = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
          return {
            id: typeof item.id === 'string' ? item.id : `h-${hIdx}-${vIdx}`,
            label: typeof item.label === 'string' ? item.label : `H${hIdx + 1}.${vIdx + 1}`,
            x: parseFiniteCoord(item.x),
            y: parseFiniteCoord(item.y),
          };
        });
        if (ring.some((v) => !Number.isFinite(v.x) || !Number.isFinite(v.y))) {
          return {
            error: 'Project contains non-finite courtyard hole vertex coordinates.',
            repaired: false,
          };
        }
        sanitizedHoles.push(ring);
      }
      if (sanitizedHoles.length === 0) {
        sanitizedHoles = undefined;
      }
    }
  }

  const rawLab = candRec.matrixLab as Record<string, unknown> | undefined;
  const validLab =
    rawLab &&
    typeof rawLab === 'object' &&
    isStringGrid(rawLab.matrixA) &&
    isStringGrid(rawLab.matrixB) &&
    typeof rawLab.scalar === 'string' &&
    isStringArray(rawLab.vectorV);
  if (rawLab !== undefined && !validLab) repaired = true;

  const rawSolver = candRec.linearSolver as Record<string, unknown> | undefined;
  const validSolver =
    rawSolver &&
    typeof rawSolver === 'object' &&
    isStringGrid(rawSolver.matrixA) &&
    isStringArray(rawSolver.vectorB) &&
    (rawSolver.method === 'gaussian' || rawSolver.method === 'gauss-jordan');
  if (rawSolver !== undefined && !validSolver) repaired = true;

  const rawPoly = candRec.polyReciprocal as Record<string, unknown> | undefined;
  const validPoly =
    rawPoly &&
    typeof rawPoly === 'object' &&
    isStringArray(rawPoly.polyCoeffs) &&
    isStringArray(rawPoly.reciprocalCoeffs) &&
    rawPoly.rationalParams &&
    typeof rawPoly.rationalParams === 'object';
  if (rawPoly !== undefined && !validPoly) repaired = true;

  const validTransforms = candidate.transforms.filter(
    (t) => t && typeof t === 'object' && typeof t.type === 'string' && typeof t.id === 'string'
  );
  if (validTransforms.length !== candidate.transforms.length) repaired = true;

  const merged: WorkspaceProject = {
    id: options?.preserveId ? candidate.id : `proj-import-${Date.now()}`,
    name: candidate.name,
    description: typeof candidate.description === 'string' ? candidate.description : template.description,
    createdAt: typeof candidate.createdAt === 'string' ? candidate.createdAt : template.createdAt,
    updatedAt:
      options?.preserveUpdatedAt && typeof candidate.updatedAt === 'string'
        ? candidate.updatedAt
        : new Date().toISOString(),
    preferredAreaUnit: candidate.preferredAreaUnit ?? template.preferredAreaUnit,
    field: {
      ...template.field,
      ...candidate.field,
      coordScaleMeters,
      vertices,
      holes: sanitizedHoles,
    },
    transforms: validTransforms,
    matrixLab: validLab ? candidate.matrixLab : template.matrixLab,
    linearSolver: validSolver ? candidate.linearSolver : template.linearSolver,
    polyReciprocal: validPoly ? candidate.polyReciprocal : template.polyReciprocal,
  };

  return { project: merged, repaired };
}

export function loadWorkspaceState(): { state: StoredWorkspaceState; recoveryWarning: string | null } {
  const fallbackProject = createInitialWorkspaceProject('default');
  const fallbackState: StoredWorkspaceState = {
    activeProjectId: fallbackProject.id,
    projects: [fallbackProject],
  };

  try {
    const raw = localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return { state: fallbackState, recoveryWarning: null };

    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') {
      return {
        state: fallbackState,
        recoveryWarning: 'Stored workspace data was malformed and has been restored to defaults.',
      };
    }

    const obj = parsed as Record<string, unknown>;
    const projectsRaw = Array.isArray(obj.projects) ? obj.projects : [];
    const recovered: WorkspaceProject[] = [];
    let anySkipped = false;
    let anyRepaired = false;

    for (const item of projectsRaw) {
      if (!isValidWorkspaceProject(item)) {
        anySkipped = true;
        continue;
      }
      const res = sanitizeWorkspaceProject(item, { preserveId: true, preserveUpdatedAt: true });
      if (res.project) {
        recovered.push(res.project);
        if (res.repaired) anyRepaired = true;
      } else {
        anySkipped = true;
      }
    }

    if (recovered.length === 0) {
      return {
        state: fallbackState,
        recoveryWarning: 'No valid saved projects found in local storage; loaded default survey.',
      };
    }

    const activeId =
      typeof obj.activeProjectId === 'string' && recovered.some((p) => p.id === obj.activeProjectId)
        ? obj.activeProjectId
        : recovered[0]!.id;

    return {
      state: { activeProjectId: activeId, projects: recovered },
      recoveryWarning:
        anySkipped || anyRepaired
          ? 'Some corrupted workspace fields in browser storage were automatically repaired.'
          : null,
    };
  } catch {
    return {
      state: fallbackState,
      recoveryWarning: 'Could not read saved browser workspace (JSON parse error). Loaded defaults.',
    };
  }
}

export function saveWorkspaceState(state: StoredWorkspaceState): boolean {
  try {
    localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearStoredWorkspace(): void {
  try {
    localStorage.removeItem(WORKSPACE_STORAGE_KEY);
  } catch {
    // ignore storage failures
  }
}

export function validateImportedProjectJson(rawText: string): {
  project?: WorkspaceProject;
  error?: string;
} {
  try {
    const parsed = JSON.parse(rawText) as unknown;
    const candidate =
      parsed && typeof parsed === 'object' && 'project' in parsed
        ? (parsed as { project: unknown }).project
        : parsed;

    if (!isValidWorkspaceProject(candidate)) {
      return {
        error:
          'Invalid AgriMatrix project file: expected JSON with project id, name, field.vertices array, and transforms array.',
      };
    }

    const sanitized = sanitizeWorkspaceProject(candidate, { rejectInvalidScale: true });
    if (sanitized.error || !sanitized.project) {
      return { error: sanitized.error ?? 'Imported project contains invalid data.' };
    }

    return { project: sanitized.project };
  } catch (err) {
    return {
      error: `Failed to parse JSON file: ${err instanceof Error ? err.message : 'Unknown error'}`,
    };
  }
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function toCSV(headers: string[], rows: (string | number)[][]): string {
  const escapeCell = (val: string | number) => {
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  return [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join(
    '\n'
  );
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
