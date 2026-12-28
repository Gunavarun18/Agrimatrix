import type { ModuleId } from '../types/agrimatrix';

export const VALID_MODULE_IDS: readonly ModuleId[] = [
  'mapper',
  'transform',
  'analytics',
  'matrix',
  'solver',
  'orthogonality',
  'curriculum',
  'poly-solver',
  'about',
  'workspace',
];

function isModuleId(candidate: string): candidate is ModuleId {
  return (VALID_MODULE_IDS as readonly string[]).includes(candidate);
}

function normalizeBase(baseUrl: string): string {
  const trimmed = baseUrl.replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}/` : '/';
}

/**
 * Resolve initial or popped URL location to a valid ModuleId.
 * Supports clean paths (`/matrix`, `/solver`), subpath deployments (e.g. `/Agrimatrix/matrix`),
 * query (`?module=matrix`), and hash (`#/solver`).
 */
export function resolveModuleFromLocation(
  loc: Pick<Location, 'pathname' | 'search' | 'hash'> = window.location,
  baseUrl: string = import.meta.env.BASE_URL ?? '/'
): {
  moduleId: ModuleId;
  unknownRoute: string | null;
} {
  const hashClean = loc.hash.replace(/^#\/?/, '').replace(/\/+$/, '').trim();
  if (hashClean && isModuleId(hashClean)) {
    return { moduleId: hashClean, unknownRoute: null };
  }

  const params = new URLSearchParams(loc.search);
  const queryMod = params.get('module')?.trim();
  if (queryMod) {
    if (isModuleId(queryMod)) {
      return { moduleId: queryMod, unknownRoute: null };
    }
    return { moduleId: 'mapper', unknownRoute: `?module=${queryMod}` };
  }

  const base = normalizeBase(baseUrl);
  let relativePath = loc.pathname;
  if (base !== '/') {
    const baseNoTrail = base.slice(0, -1);
    if (loc.pathname === baseNoTrail || loc.pathname === base) {
      relativePath = '';
    } else if (loc.pathname.startsWith(base)) {
      relativePath = loc.pathname.slice(base.length);
    }
  }

  const pathClean = relativePath.replace(/^\/+/, '').replace(/\/+$/, '').trim();
  if (!pathClean || pathClean === 'index.html') {
    return { moduleId: 'mapper', unknownRoute: null };
  }

  if (isModuleId(pathClean)) {
    return { moduleId: pathClean, unknownRoute: null };
  }

  return { moduleId: 'mapper', unknownRoute: loc.pathname };
}

export function moduleToPath(
  id: ModuleId,
  baseUrl: string = import.meta.env.BASE_URL ?? '/'
): string {
  const base = normalizeBase(baseUrl);
  if (id === 'mapper') return base;
  return base === '/' ? `/${id}` : `${base}${id}`;
}

export function syncUrlToModule(id: ModuleId, replace = false): void {
  try {
    const target = moduleToPath(id);
    if (window.location.pathname === target && !window.location.search && !window.location.hash) {
      return;
    }
    if (replace) {
      window.history.replaceState({ module: id }, '', target);
    } else {
      window.history.pushState({ module: id }, '', target);
    }
  } catch {
    // Ignore history API restrictions in embedded/sandboxed contexts
  }
}
