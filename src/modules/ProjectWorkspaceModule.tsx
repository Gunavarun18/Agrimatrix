import React, { useRef, useState } from 'react';
import {
  Copy,
  Download,
  FolderPlus,
  Printer,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import type { WorkspaceProject } from '../types/agrimatrix';
import { analyzePolygon } from '../engine/geometry';
import { downloadTextFile, validateImportedProjectJson } from '../utils/storage';
import { Badge } from '../components/ui/Badge';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { ModuleHeader } from '../components/ui/ModuleHeader';
import { PanelCard } from '../components/ui/PanelCard';

interface ProjectWorkspaceModuleProps {
  projects: WorkspaceProject[];
  activeProject: WorkspaceProject;
  onSelectProject: (id: string) => void;
  onCreateProject: (name: string) => void;
  onRenameActive: (name: string, description: string) => void;
  onDuplicateActive: () => void;
  onDeleteProject: (id: string) => void;
  onResetAll: () => void;
  onImportProject: (project: WorkspaceProject) => void;
}

export const ProjectWorkspaceModule: React.FC<ProjectWorkspaceModuleProps> = ({
  projects,
  activeProject,
  onSelectProject,
  onCreateProject,
  onRenameActive,
  onDuplicateActive,
  onDeleteProject,
  onResetAll,
  onImportProject,
}) => {
  const [newName, setNewName] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreateProject(trimmed);
    setNewName('');
  };

  const handleExportProject = (proj: WorkspaceProject) => {
    downloadTextFile(
      `${proj.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'agrimatrix'}-project.json`,
      JSON.stringify(proj, null, 2),
      'application/json'
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    setImportSuccess(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = validateImportedProjectJson(text);
      if (res.error || !res.project) {
        setImportError(res.error ?? 'Unknown import error.');
      } else {
        onImportProject(res.project);
        setImportSuccess(`Imported "${res.project.name}" cleanly.`);
      }
    } catch {
      setImportError('Failed to read selected file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-4">
      <ModuleHeader
        category="Workspace Management"
        title="Project Workspace &amp; Local Storage Persistence"
        subtitle="Manage saved surveys, export/import validated JSON project files, and print clean engineering sheets."
        actions={
          <>
            <button
              type="button"
              onClick={() => window.print()}
              className="ag-btn ag-btn-secondary"
            >
              <Printer className="h-3.5 w-3.5" /> Printable Report
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="ag-btn ag-btn-secondary"
            >
              <Upload className="h-3.5 w-3.5" /> Import JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => handleExportProject(activeProject)}
              className="ag-btn ag-btn-primary"
            >
              <Download className="h-3.5 w-3.5" /> Export Active JSON
            </button>
          </>
        }
      />

      {importError && (
        <div
          role="alert"
          className="rounded-md border border-[var(--status-err)]/40 bg-[var(--status-err-bg)] px-4 py-2.5 text-xs text-[var(--status-err)]"
        >
          {importError}
        </div>
      )}
      {importSuccess && (
        <div className="rounded-md border border-[var(--status-ok)]/40 bg-[var(--status-ok-bg)] px-4 py-2.5 text-xs text-[var(--status-ok)]">
          {importSuccess}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <PanelCard
          title="Active Project Metadata"
          subtitle={`Last updated: ${new Date(activeProject.updatedAt).toLocaleString()}`}
          actions={
            <button
              type="button"
              onClick={onDuplicateActive}
              className="ag-btn ag-btn-secondary ag-btn-sm"
            >
              <Copy className="h-3 w-3" /> Duplicate
            </button>
          }
          className="lg:col-span-5"
        >
          <div className="space-y-3">
            <div>
              <label
                htmlFor="active-project-title"
                className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
              >
                Project Title
              </label>
              <input
                id="active-project-title"
                type="text"
                value={activeProject.name}
                onChange={(e) => onRenameActive(e.target.value, activeProject.description)}
                className={`ag-input w-full px-2.5 py-1.5 text-xs ${
                  !activeProject.name.trim()
                    ? '!border-[var(--status-err)] !bg-[var(--status-err-bg)]'
                    : ''
                }`}
              />
              {!activeProject.name.trim() && (
                <div className="mt-1 text-[10.5px] text-[var(--status-err)]">
                  Project title should not be empty.
                </div>
              )}
            </div>
            <div>
              <label
                htmlFor="active-project-desc"
                className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
              >
                Survey Description / Notes
              </label>
              <textarea
                id="active-project-desc"
                rows={3}
                value={activeProject.description}
                onChange={(e) => onRenameActive(activeProject.name, e.target.value)}
                className="ag-input w-full px-2.5 py-1.5 text-xs"
              />
            </div>

            <form onSubmit={handleCreate} className="border-t border-[var(--border-hairline)] pt-3">
              <label
                htmlFor="new-project-name"
                className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
              >
                Create New Project
              </label>
              <div className="flex gap-2">
                <input
                  id="new-project-name"
                  type="text"
                  placeholder="e.g., South Terrace Drip Plan"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="ag-input flex-1 px-2.5 py-1.5 text-xs"
                />
                <button type="submit" disabled={!newName.trim()} className="ag-btn ag-btn-primary">
                  <FolderPlus className="h-3.5 w-3.5" /> Create
                </button>
              </div>
            </form>

            <div className="flex justify-end border-t border-[var(--border-hairline)] pt-3">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                className="ag-btn ag-btn-danger ag-btn-sm"
              >
                <RotateCcw className="h-3 w-3" /> Factory Reset Workspace
              </button>
            </div>
          </div>
        </PanelCard>

        <PanelCard
          title={`Saved Projects (${projects.length})`}
          subtitle="Persisted automatically in browser localStorage"
          className="lg:col-span-7"
        >
          <div className="divide-y divide-[var(--border-hairline)] rounded-md border border-[var(--border-hairline)] overflow-hidden">
            {projects.map((p) => {
              const isActive = p.id === activeProject.id;
              const stats = analyzePolygon(p.field.vertices, p.field.coordScaleMeters, p.field.holes);
              return (
                <div
                  key={p.id}
                  className={`flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 ${
                    isActive ? 'bg-[var(--accent-lime-soft)]/40' : 'bg-[var(--bg-elevated)]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                        {p.name}
                      </span>
                      {isActive && <Badge tone="lime">Active</Badge>}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {p.field.name} · {p.field.vertices.length} vertices
                      {stats.holeCount > 0 ? ` · ${stats.holeCount} holes` : ''} ·{' '}
                      <span className="font-mono">{stats.conversions.ha.toFixed(3)} ha</span> ·{' '}
                      {p.transforms.length} transform step(s)
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {!isActive && (
                      <button
                        type="button"
                        onClick={() => onSelectProject(p.id)}
                        className="ag-btn ag-btn-secondary ag-btn-sm"
                      >
                        Load
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleExportProject(p)}
                      title="Export JSON"
                      aria-label={`Export ${p.name}`}
                      className="ag-btn ag-btn-secondary ag-btn-sm !px-1.5"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={projects.length <= 1}
                      onClick={() => setDeleteTargetId(p.id)}
                      title="Delete project"
                      aria-label={`Delete ${p.name}`}
                      className="ag-btn ag-btn-secondary ag-btn-sm !px-1.5 hover:!border-[var(--status-err)] hover:!bg-[var(--status-err-bg)] hover:!text-[var(--status-err)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </PanelCard>
      </div>

      <ConfirmModal
        open={deleteTargetId !== null}
        title="Delete Saved Project"
        message="Permanently delete this project from browser storage? Consider exporting it as JSON first if you want a backup."
        confirmLabel="Delete Project"
        onConfirm={() => {
          if (deleteTargetId) onDeleteProject(deleteTargetId);
          setDeleteTargetId(null);
        }}
        onCancel={() => setDeleteTargetId(null)}
      />

      <ConfirmModal
        open={confirmResetOpen}
        title="Factory Reset Entire Workspace"
        message="This removes all custom projects from local storage and restores the default North Pivot Wheat Survey workspace."
        confirmLabel="Reset Everything"
        onConfirm={() => {
          onResetAll();
          setConfirmResetOpen(false);
        }}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
};
