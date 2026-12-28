import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  ChevronRight,
  FolderKanban,
  Grid3x3,
  Info,
  LineChart,
  MapPin,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  RotateCw,
  Ruler,
  Save,
  Sigma,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import type { AreaUnit, ModuleId, NumberDisplayMode, ThemeMode } from '../../types/agrimatrix';
import { Tooltip } from '../ui/Tooltip';

interface NavItem {
  id: ModuleId;
  label: string;
  section: string;
  icon: React.FC<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'mapper', label: 'Field Mapper', section: 'Spatial Mapping', icon: MapPin },
  { id: 'transform', label: 'Transformation Studio', section: 'Spatial Mapping', icon: RotateCw },
  { id: 'analytics', label: 'Land Analytics', section: 'Spatial Mapping', icon: Ruler },
  { id: 'matrix', label: 'Matrix Laboratory', section: 'Linear Algebra Core', icon: Grid3x3 },
  { id: 'solver', label: 'Linear Equation Solver', section: 'Linear Algebra Core', icon: SlidersHorizontal },
  { id: 'orthogonality', label: 'Orthogonality & LS', section: 'Linear Algebra Core', icon: LineChart },
  { id: 'curriculum', label: 'LAE 10-Module Guide', section: 'Course & Overview', icon: BookOpen },
  { id: 'poly-solver', label: 'Poly & Reciprocal Solver', section: 'Course & Overview', icon: Sigma },
  { id: 'about', label: 'Project Overview', section: 'Course & Overview', icon: Info },
  { id: 'workspace', label: 'Project Workspace', section: 'Management', icon: FolderKanban },
];

interface AppShellProps {
  activeModule: ModuleId;
  onSelectModule: (id: ModuleId) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  displayMode: NumberDisplayMode;
  onChangeDisplayMode: (mode: NumberDisplayMode) => void;
  preferredUnit: AreaUnit;
  onChangePreferredUnit: (unit: AreaUnit) => void;
  projectName: string;
  hasUnsavedChanges: boolean;
  lastSavedText: string;
  onSaveProject: () => void;
  fieldAreaDisplay: string;
  fieldValid: boolean;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeModule,
  onSelectModule,
  theme,
  onToggleTheme,
  displayMode,
  onChangeDisplayMode,
  preferredUnit,
  onChangePreferredUnit,
  projectName,
  hasUnsavedChanges,
  lastSavedText,
  onSaveProject,
  fieldAreaDisplay,
  fieldValid,
  children,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeModule) ?? NAV_ITEMS[0]!;
  const sections = ['Spatial Mapping', 'Linear Algebra Core', 'Course & Overview', 'Management'];

  const handleSelect = (id: ModuleId) => {
    onSelectModule(id);
    setMobileOpen(false);
  };

  const sidebarContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col bg-[linear-gradient(180deg,var(--bg-sidebar)_0%,var(--bg-sidebar-deep)_100%)] text-[var(--text-sidebar)] select-none">
      {/* Brand header */}
      <div className="flex h-[54px] items-center justify-between border-b border-[var(--sidebar-border)] px-3.5">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <svg viewBox="0 0 28 28" className="h-8 w-8 shrink-0 drop-shadow-sm" aria-hidden="true">
            <rect
              x="1.5"
              y="1.5"
              width="25"
              height="25"
              rx="6.5"
              fill="rgba(255,255,255,0.08)"
              stroke="var(--accent-lime-bright)"
              strokeWidth="1.35"
            />
            <path
              d="M7 8H5.5V20H7M21 8H22.5V20H21"
              fill="none"
              stroke="var(--text-sidebar-muted)"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            <polygon
              points="9,18 12,9 19,12 17,19"
              fill="var(--poly-fill)"
              stroke="var(--accent-lime-bright)"
              strokeWidth="1.45"
              strokeLinejoin="round"
            />
            <circle cx="12" cy="9" r="1.5" fill="var(--accent-lime-bright)" />
            <circle cx="19" cy="12" r="1.5" fill="var(--accent-lime-bright)" />
          </svg>
          {(!collapsed || isMobile) && (
            <div className="min-w-0 leading-tight">
              <div className="truncate text-[14px] font-semibold tracking-tight text-white">
                AgriMatrix
              </div>
              <div className="truncate font-mono text-[9.5px] uppercase tracking-[0.11em] text-[var(--accent-lime-bright)]/90">
                Geospatial LAE Suite
              </div>
            </div>
          )}
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-[var(--text-sidebar-muted)] transition-colors hover:bg-[var(--bg-sidebar-hover)] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Navigation sections */}
      <nav aria-label="Primary modules" className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
        {sections.map((section) => {
          const items = NAV_ITEMS.filter((i) => i.section === section);
          return (
            <div key={section}>
              {(!collapsed || isMobile) && (
                <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.10em] text-[var(--text-sidebar-muted)]/85">
                  {section}
                </div>
              )}
              <ul className="space-y-1">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = item.id === activeModule;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleSelect(item.id)}
                        title={collapsed && !isMobile ? item.label : undefined}
                        aria-current={active ? 'page' : undefined}
                        className={`relative group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-all duration-150 ${
                          active
                            ? 'bg-[var(--bg-sidebar-active)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] ring-1 ring-white/[0.08]'
                            : 'text-[var(--text-sidebar-muted)] hover:bg-[var(--bg-sidebar-hover)] hover:text-white'
                        }`}
                      >
                        {active && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-1.5 left-0 w-[3px] rounded-r-full bg-[var(--accent-lime-bright)] shadow-[0_0_8px_rgba(132,204,22,0.6)]"
                          />
                        )}
                        <Icon
                          className={`h-[15px] w-[15px] shrink-0 transition-transform duration-150 ${
                            active
                              ? 'text-[var(--accent-lime-bright)]'
                              : 'text-[var(--text-sidebar-muted)] group-hover:translate-x-[1px] group-hover:text-white'
                          }`}
                        />
                        {(!collapsed || isMobile) && (
                          <span className="truncate">{item.label}</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {/* Mobile Preferences (visible inside drawer on small viewports) */}
      {isMobile && (
        <div className="border-t border-[var(--sidebar-border)] px-3 py-2.5 space-y-2 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-sidebar-muted)]">Number Mode</span>
            <select
              aria-label="Mobile number display mode"
              value={displayMode}
              onChange={(e) => onChangeDisplayMode(e.target.value as NumberDisplayMode)}
              className="rounded border border-[var(--sidebar-border)] bg-[var(--bg-sidebar-active)] px-2 py-1 font-mono text-[11px] text-white"
            >
              <option value="auto">Auto (Exact/≈)</option>
              <option value="exact">Exact p/q</option>
              <option value="decimal">Decimal ≈</option>
            </select>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-sidebar-muted)]">Area Unit</span>
            <select
              aria-label="Mobile preferred area unit"
              value={preferredUnit}
              onChange={(e) => onChangePreferredUnit(e.target.value as AreaUnit)}
              className="rounded border border-[var(--sidebar-border)] bg-[var(--bg-sidebar-active)] px-2 py-1 font-mono text-[11px] text-white"
            >
              <option value="ha">ha</option>
              <option value="m2">m²</option>
              <option value="ac">ac</option>
              <option value="km2">km²</option>
              <option value="ft2">ft²</option>
            </select>
          </div>
        </div>
      )}

      {/* Bottom parcel status summary */}
      {(!collapsed || isMobile) && (
        <div className="border-t border-[var(--sidebar-border)] p-3 text-[11px]">
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.04] p-2.5">
            <div className="flex items-center justify-between text-[var(--text-sidebar-muted)]">
              <span className="text-[9.5px] font-semibold uppercase tracking-[0.08em]">
                Active Parcel
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                  fieldValid
                    ? 'bg-emerald-500/15 text-[var(--accent-lime-bright)]'
                    : 'bg-amber-500/15 text-[var(--status-warn)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    fieldValid ? 'bg-[var(--accent-lime-bright)]' : 'bg-[var(--status-warn)]'
                  }`}
                />
                {fieldValid ? 'Valid' : 'Alert'}
              </span>
            </div>
            <div className="mt-1.5 truncate text-xs font-semibold text-white">{projectName}</div>
            <div className="mt-0.5 font-mono text-[12px] font-semibold text-[var(--accent-lime-bright)] tabular-nums">
              {fieldAreaDisplay}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-md focus:bg-[var(--brand-forest)] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      {/* Desktop Sidebar */}
      <aside
        data-no-print="true"
        className={`hidden lg:block shrink-0 border-r border-[var(--border-hairline)] transition-[width] duration-200 ${
          collapsed ? 'w-[60px]' : 'w-[244px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          data-no-print="true"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-[268px] max-w-[85vw] shadow-2xl">
            {sidebarContent(true)}
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col bg-[radial-gradient(ellipse_at_top_left,color-mix(in_srgb,var(--brand-emerald)_5%,transparent),transparent_55%)]">
        {/* Compact Top Nav */}
        <header
          data-no-print="true"
          className="sticky top-0 z-30 flex h-[50px] items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/92 px-3 backdrop-blur-md sm:px-5"
        >
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="ag-btn ag-btn-ghost !px-1.5 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="ag-btn ag-btn-ghost hidden !px-1.5 lg:inline-flex"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>

            {/* Breadcrumbs */}
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-xs">
              <button
                type="button"
                onClick={() => handleSelect('workspace')}
                className="hidden truncate font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] sm:inline"
              >
                AgriMatrix
              </button>
              <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] sm:inline" />
              <span className="hidden truncate text-[var(--text-muted)] md:inline">
                {currentNav.section}
              </span>
              <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] md:inline" />
              <span className="truncate font-semibold text-[var(--text-primary)]">
                {currentNav.label}
              </span>
            </nav>
          </div>

          {/* Right Controls */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onSaveProject}
              title={`Save workspace (${lastSavedText})`}
              className={`ag-btn ${
                hasUnsavedChanges
                  ? '!border-[var(--accent-lime)] !bg-[var(--accent-lime-soft)] !text-[var(--text-primary)]'
                  : 'ag-btn-secondary'
              }`}
            >
              <Save className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{hasUnsavedChanges ? 'Save*' : 'Saved'}</span>
            </button>

            {/* Exact vs Decimal Display Mode */}
            <div className="hidden items-center gap-1 sm:flex">
              <label htmlFor="num-mode-select" className="sr-only">
                Number display mode
              </label>
              <select
                id="num-mode-select"
                value={displayMode}
                onChange={(e) => onChangeDisplayMode(e.target.value as NumberDisplayMode)}
                className="ag-input h-[30px] px-2 font-mono text-[11px]"
                title="Exact fraction vs decimal numerical approximation display"
              >
                <option value="auto">Auto (Exact/≈)</option>
                <option value="exact">Exact p/q</option>
                <option value="decimal">Decimal ≈</option>
              </select>
              <Tooltip
                placement="bottom-end"
                content="Distinguishes exact rational results (p/q) from IEEE-754 floating-point approximations (≈)."
              />
            </div>

            {/* Preferred Area Unit */}
            <div className="flex items-center">
              <label htmlFor="unit-select" className="sr-only">
                Preferred area unit
              </label>
              <select
                id="unit-select"
                value={preferredUnit}
                onChange={(e) => onChangePreferredUnit(e.target.value as AreaUnit)}
                className="ag-input h-[30px] px-1.5 sm:px-2 font-mono text-[11px]"
                title="Preferred area display unit"
              >
                <option value="ha">ha</option>
                <option value="m2">m²</option>
                <option value="ac">ac</option>
                <option value="km2">km²</option>
                <option value="ft2">ft²</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              title="Print current engineering view"
              aria-label="Print current view"
              className="ag-btn ag-btn-secondary hidden !px-2 sm:inline-flex"
            >
              <Printer className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              title={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
              className="ag-btn ag-btn-secondary !px-2"
            >
              {theme === 'light' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            </button>
          </div>
        </header>

        {/* Workspace Content */}
        <main id="main-content" tabIndex={-1} className="min-w-0 w-full flex-1 px-3 py-4 outline-none sm:px-5 sm:py-4">
          <div className="mx-auto w-full min-w-0 max-w-[1440px]">{children}</div>
        </main>
      </div>
    </div>
  );
};
