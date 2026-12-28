import React, { useEffect, useMemo, useState } from 'react';
import {
  LAE_COURSE_MODULES,
  MATRIX_PRESETS,
  REGRESSION_PRESETS,
  SAMPLE_FIELDS,
  SOLVER_PRESETS,
  createDefaultTransformStep,
  createInitialWorkspaceProject,
} from './data/presets';
import type {
  AreaUnit,
  ModuleId,
  NumberDisplayMode,
  ThemeMode,
  WorkspaceProject,
} from './types/agrimatrix';
import { AREA_UNIT_LABELS, analyzePolygon, getAreaInUnit } from './engine/geometry';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { resolveModuleFromLocation, syncUrlToModule } from './utils/routing';
import {
  loadNumberDisplayMode,
  loadThemePreference,
  loadWorkspaceState,
  saveNumberDisplayMode,
  saveThemePreference,
  saveWorkspaceState,
} from './utils/storage';
import { AppShell } from './components/layout/AppShell';
import { FieldMapperModule } from './modules/FieldMapperModule';
import { TransformationStudioModule } from './modules/TransformationStudioModule';
import { LandAnalyticsModule } from './modules/LandAnalyticsModule';
import { MatrixLabModule } from './modules/MatrixLabModule';
import { LinearSolverModule } from './modules/LinearSolverModule';
import { OrthogonalityLeastSquaresModule } from './modules/OrthogonalityLeastSquaresModule';
import { LAECurriculumModule } from './modules/LAECurriculumModule';
import { PolyReciprocalModule } from './modules/PolyReciprocalModule';
import { ProjectInfoModule } from './modules/ProjectInfoModule';
import { ProjectWorkspaceModule } from './modules/ProjectWorkspaceModule';

export const App: React.FC = () => {
  const initialLoad = useMemo(() => loadWorkspaceState(), []);
  const initialRoute = useMemo(() => resolveModuleFromLocation(), []);
  const [projects, setProjects] = useState<WorkspaceProject[]>(initialLoad.state.projects);
  const [activeProjectId, setActiveProjectId] = useState<string>(initialLoad.state.activeProjectId);
  const [recoveryWarning, setRecoveryWarning] = useState<string | null>(initialLoad.recoveryWarning);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [unknownRouteWarning, setUnknownRouteWarning] = useState<string | null>(
    initialRoute.unknownRoute
      ? `Route "${initialRoute.unknownRoute}" was not found — loaded Field Mapper instead.`
      : null
  );

  const [activeModule, setActiveModule] = useState<ModuleId>(initialRoute.moduleId);
  const [orthoInitialSubTab, setOrthoInitialSubTab] = useState<'gs' | 'proj' | 'ls'>('ls');
  const [orthoLaunchNonce, setOrthoLaunchNonce] = useState(0);
  const [workspaceGeneration, setWorkspaceGeneration] = useState(0);
  const [theme, setTheme] = useState<ThemeMode>(() => loadThemePreference());
  const [displayMode, setDisplayMode] = useState<NumberDisplayMode>(() => loadNumberDisplayMode());
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const selectModule = (id: ModuleId) => {
    setUnknownRouteWarning(null);
    setActiveModule(id);
    syncUrlToModule(id, false);
  };

  useEffect(() => {
    const handlePopState = () => {
      const resolved = resolveModuleFromLocation();
      setActiveModule(resolved.moduleId);
      setUnknownRouteWarning(
        resolved.unknownRoute
          ? `Route "${resolved.unknownRoute}" was not found — loaded Field Mapper instead.`
          : null
      );
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0]!,
    [projects, activeProjectId]
  );

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveThemePreference(theme);
  }, [theme]);

  useEffect(() => {
    saveNumberDisplayMode(displayMode);
  }, [displayMode]);

  // Persist workspace automatically and surface quota/write failures cleanly
  useEffect(() => {
    const ok = saveWorkspaceState({ activeProjectId, projects });
    if (!ok) {
      setStorageWarning(
        'Could not save workspace to browser localStorage (quota exceeded or storage blocked). Export JSON to preserve your work.'
      );
    } else {
      setStorageWarning(null);
    }
  }, [activeProjectId, projects]);

  const updateActiveProject = (updater: (prev: WorkspaceProject) => WorkspaceProject) => {
    setProjects((prevList) =>
      prevList.map((p) =>
        p.id === activeProject.id
          ? { ...updater(p), updatedAt: new Date().toISOString() }
          : p
      )
    );
    setHasUnsavedChanges(true);
  };

  const handleSaveProject = () => {
    const stamped = projects.map((p) =>
      p.id === activeProject.id ? { ...p, updatedAt: new Date().toISOString() } : p
    );
    setProjects(stamped);
    saveWorkspaceState({ activeProjectId, projects: stamped });
    setHasUnsavedChanges(false);
  };

  const fieldStats = useMemo(
    () => analyzePolygon(activeProject.field.vertices, activeProject.field.coordScaleMeters),
    [activeProject.field.vertices, activeProject.field.coordScaleMeters]
  );

  const areaPrefVal = getAreaInUnit(fieldStats.conversions, activeProject.preferredAreaUnit);
  const areaPrefSym = AREA_UNIT_LABELS[activeProject.preferredAreaUnit].symbol;

  const handleLaunchCurriculumExample = (moduleNumber: number) => {
    const mod = LAE_COURSE_MODULES.find((m) => m.number === moduleNumber);
    if (!mod) return;
    switch (moduleNumber) {
      case 1:
        updateActiveProject((p) => ({
          ...p,
          matrixLab: {
            ...p.matrixLab,
            matrixA: MATRIX_PRESETS[0]!.A.map((r) => [...r]),
            matrixB: MATRIX_PRESETS[0]!.B.map((r) => [...r]),
          },
        }));
        break;
      case 2:
        updateActiveProject((p) => ({
          ...p,
          linearSolver: {
            matrixA: SOLVER_PRESETS[0]!.A.map((r) => [...r]),
            vectorB: [...SOLVER_PRESETS[0]!.b],
            method: 'gauss-jordan',
          },
        }));
        break;
      case 3:
        updateActiveProject((p) => ({
          ...p,
          field: structuredClone(SAMPLE_FIELDS[0]!),
        }));
        break;
      case 4:
        updateActiveProject((p) => ({
          ...p,
          matrixLab: {
            ...p.matrixLab,
            matrixA: MATRIX_PRESETS[1]!.A.map((r) => [...r]),
          },
        }));
        break;
      case 5:
        updateActiveProject((p) => ({
          ...p,
          transforms: [
            { ...createDefaultTransformStep('rotation', 'cur1'), angleDeg: 30 },
            { ...createDefaultTransformStep('scale', 'cur2'), sx: 1.5, sy: 0.8 },
          ],
        }));
        break;
      case 7:
        setOrthoInitialSubTab('gs');
        setOrthoLaunchNonce((n) => n + 1);
        break;
      case 8:
        setOrthoInitialSubTab('proj');
        setOrthoLaunchNonce((n) => n + 1);
        break;
      case 9:
      case 10:
        setOrthoInitialSubTab('ls');
        setOrthoLaunchNonce((n) => n + 1);
        updateActiveProject((p) => ({
          ...p,
          orthogonality: {
            ...p.orthogonality,
            regressionPoints: REGRESSION_PRESETS[0]!.points.map((pt) => ({ ...pt })),
            regressionDegree: 2,
          },
        }));
        break;
    }
    selectModule(mod.targetModuleId);
  };

  return (
    <AppShell
      activeModule={activeModule}
      onSelectModule={selectModule}
      theme={theme}
      onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
      displayMode={displayMode}
      onChangeDisplayMode={setDisplayMode}
      preferredUnit={activeProject.preferredAreaUnit}
      onChangePreferredUnit={(unit: AreaUnit) =>
        updateActiveProject((p) => ({ ...p, preferredAreaUnit: unit }))
      }
      projectName={activeProject.name}
      hasUnsavedChanges={hasUnsavedChanges}
      lastSavedText={new Date(activeProject.updatedAt).toLocaleTimeString()}
      onSaveProject={handleSaveProject}
      fieldAreaDisplay={`${areaPrefVal.toFixed(4)} ${areaPrefSym}`}
      fieldValid={fieldStats.isValid}
    >
      {(recoveryWarning || storageWarning || unknownRouteWarning) && (
        <div
          role="alert"
          className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--status-warn)]/40 bg-[var(--status-warn-bg)] px-4 py-2.5 text-xs text-[var(--status-warn)]"
        >
          <span>{storageWarning ?? unknownRouteWarning ?? recoveryWarning}</span>
          <button
            type="button"
            onClick={() => {
              setRecoveryWarning(null);
              setStorageWarning(null);
              setUnknownRouteWarning(null);
              if (unknownRouteWarning) syncUrlToModule(activeModule, true);
            }}
            className="font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <ErrorBoundary
        scope="module"
        moduleName={activeModule}
        resetKey={`${activeModule}-${activeProject.id}-${workspaceGeneration}`}
        onReturnHome={() => selectModule('mapper')}
      >
        {activeModule === 'mapper' && (
        <FieldMapperModule
          key={`${activeProject.id}-${workspaceGeneration}`}
          field={activeProject.field}
          preferredUnit={activeProject.preferredAreaUnit}
          displayMode={displayMode}
          onChangeField={(nextField) => updateActiveProject((p) => ({ ...p, field: nextField }))}
        />
      )}

      {activeModule === 'transform' && (
        <TransformationStudioModule
          key={`${activeProject.id}-${workspaceGeneration}`}
          field={activeProject.field}
          transforms={activeProject.transforms}
          preferredUnit={activeProject.preferredAreaUnit}
          displayMode={displayMode}
          onChangeTransforms={(nextTr) =>
            updateActiveProject((p) => ({ ...p, transforms: nextTr }))
          }
          onCommitTransformedField={(nextVerts) =>
            updateActiveProject((p) => ({
              ...p,
              field: { ...p.field, vertices: nextVerts },
            }))
          }
        />
      )}

      {activeModule === 'analytics' && (
        <LandAnalyticsModule
          key={`${activeProject.id}-${workspaceGeneration}`}
          field={activeProject.field}
          transforms={activeProject.transforms}
          preferredUnit={activeProject.preferredAreaUnit}
          displayMode={displayMode}
        />
      )}

      {activeModule === 'matrix' && (
        <MatrixLabModule
          key={`${activeProject.id}-${workspaceGeneration}`}
          state={activeProject.matrixLab}
          displayMode={displayMode}
          onChange={(nextLab) => updateActiveProject((p) => ({ ...p, matrixLab: nextLab }))}
        />
      )}

      {activeModule === 'solver' && (
        <LinearSolverModule
          key={`${activeProject.id}-${workspaceGeneration}`}
          state={activeProject.linearSolver}
          displayMode={displayMode}
          onChange={(nextSolver) =>
            updateActiveProject((p) => ({ ...p, linearSolver: nextSolver }))
          }
          onSendToLeastSquares={() => {
            setOrthoInitialSubTab('ls');
            setOrthoLaunchNonce((n) => n + 1);
            selectModule('orthogonality');
          }}
        />
      )}

      {activeModule === 'orthogonality' && (
        <OrthogonalityLeastSquaresModule
          key={`${activeProject.id}-${workspaceGeneration}-${orthoInitialSubTab}-${orthoLaunchNonce}`}
          state={activeProject.orthogonality}
          displayMode={displayMode}
          onChange={(nextOrtho) =>
            updateActiveProject((p) => ({ ...p, orthogonality: nextOrtho }))
          }
          initialSubTab={orthoInitialSubTab}
        />
      )}

      {activeModule === 'curriculum' && (
        <LAECurriculumModule
          onOpenModule={selectModule}
          onLaunchExample={handleLaunchCurriculumExample}
        />
      )}

      {activeModule === 'poly-solver' && (
        <PolyReciprocalModule
          key={`${activeProject.id}-${workspaceGeneration}`}
          state={activeProject.polyReciprocal}
          onChange={(nextPoly) =>
            updateActiveProject((p) => ({ ...p, polyReciprocal: nextPoly }))
          }
        />
      )}

      {activeModule === 'about' && <ProjectInfoModule onOpenModule={selectModule} />}

      {activeModule === 'workspace' && (
        <ProjectWorkspaceModule
          projects={projects}
          activeProject={activeProject}
          onSelectProject={(id) => {
            setActiveProjectId(id);
            setHasUnsavedChanges(false);
          }}
          onCreateProject={(name) => {
            const fresh = createInitialWorkspaceProject(String(Date.now()));
            fresh.name = name;
            setProjects((prev) => [fresh, ...prev]);
            setActiveProjectId(fresh.id);
            setHasUnsavedChanges(false);
          }}
          onRenameActive={(name, description) =>
            updateActiveProject((p) => ({ ...p, name, description }))
          }
          onDuplicateActive={() => {
            const clone: WorkspaceProject = {
              ...structuredClone(activeProject),
              id: `proj-${Date.now()}`,
              name: `${activeProject.name} (Copy)`,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            };
            setProjects((prev) => [clone, ...prev]);
            setActiveProjectId(clone.id);
            setHasUnsavedChanges(false);
          }}
          onDeleteProject={(id) => {
            if (projects.length <= 1) return;
            const nextList = projects.filter((p) => p.id !== id);
            setProjects(nextList);
            if (activeProjectId === id) {
              setActiveProjectId(nextList[0]!.id);
              setHasUnsavedChanges(false);
            }
          }}
          onResetAll={() => {
            const def = createInitialWorkspaceProject('default');
            setProjects([def]);
            setActiveProjectId(def.id);
            setWorkspaceGeneration((g) => g + 1);
            setHasUnsavedChanges(false);
          }}
          onImportProject={(proj) => {
            setProjects((prev) => [proj, ...prev]);
            setActiveProjectId(proj.id);
            setHasUnsavedChanges(false);
          }}
        />
      )}
      </ErrorBoundary>
    </AppShell>
  );
};

export default App;
