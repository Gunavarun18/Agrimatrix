import React, { useState } from 'react';
import { ArrowRight, BookOpen, Calculator, CheckCircle2, Play } from 'lucide-react';
import type { ModuleId } from '../types/agrimatrix';
import { LAE_COURSE_MODULES } from '../data/presets';
import { VerifiedWorkedExamples } from '../components/lae/VerifiedWorkedExamples';
import { Badge } from '../components/ui/Badge';
import { ModuleHeader } from '../components/ui/ModuleHeader';
import { PanelCard } from '../components/ui/PanelCard';

interface LAECurriculumModuleProps {
  onOpenModule: (target: ModuleId) => void;
  onLaunchExample: (moduleNumber: number) => void;
}

export const LAECurriculumModule: React.FC<LAECurriculumModuleProps> = ({
  onOpenModule,
  onLaunchExample,
}) => {
  const [activeTab, setActiveTab] = useState<'map' | 'examples'>('map');
  const [selectedNum, setSelectedNum] = useState(1);
  const active = LAE_COURSE_MODULES.find((m) => m.number === selectedNum) ?? LAE_COURSE_MODULES[0]!;

  const handleLaunchFromExamples = (moduleNumber: number) => {
    setSelectedNum(moduleNumber);
    onLaunchExample(moduleNumber);
  };

  return (
    <div className="space-y-4">
      <ModuleHeader
        category="Course Integration · Modules 1–10"
        title="Linear Algebra Essentials (LAE) — Curriculum Map & Worked Examples"
        subtitle="Every LAE topic mapped to verified formulas, agricultural demonstrations, live-computed worked examples, and interactive AgriMatrix views."
        actions={
          <>
            <div className="ag-tabs" role="tablist" aria-label="Curriculum views">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'map'}
                onClick={() => setActiveTab('map')}
                className={`ag-tab ${activeTab === 'map' ? 'ag-tab-active' : ''}`}
              >
                Modules &amp; Topic Map
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'examples'}
                onClick={() => setActiveTab('examples')}
                className={`ag-tab ${activeTab === 'examples' ? 'ag-tab-active' : ''}`}
              >
                Verified Worked Examples
              </button>
            </div>
            <button
              type="button"
              onClick={() => onOpenModule('poly-solver')}
              className="ag-btn ag-btn-secondary"
            >
              <Calculator className="h-3.5 w-3.5 text-[var(--accent-lime)]" />
              Open Poly &amp; Reciprocal Solver
            </button>
          </>
        }
      />

      {activeTab === 'examples' ? (
        <VerifiedWorkedExamples
          onLaunchModuleExample={handleLaunchFromExamples}
          onOpenModule={onOpenModule}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Grouped 10-Module Index */}
        <div className="min-w-0 lg:col-span-5">
          <div className="ag-card divide-y divide-[var(--border-hairline)] overflow-hidden">
            {LAE_COURSE_MODULES.map((mod) => {
              const isSelected = mod.number === active.number;
              return (
                <button
                  key={mod.number}
                  type="button"
                  onClick={() => setSelectedNum(mod.number)}
                  className={`relative flex w-full items-start gap-3 px-3.5 py-2.5 text-left transition-colors ${
                    isSelected
                      ? 'bg-[var(--accent-lime-soft)]/50'
                      : 'hover:bg-[var(--bg-subtle)]/70'
                  }`}
                >
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-0 left-0 w-[3px] bg-[var(--accent-lime)]"
                    />
                  )}
                  <span
                    className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-[11px] font-semibold ${
                      isSelected
                        ? 'bg-[var(--brand-forest)] text-white'
                        : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {mod.number}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      {mod.title}
                    </div>
                    <div className="mt-0.5 line-clamp-1 text-[11px] text-[var(--text-muted)]">
                      {mod.agApplication}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Detailed Worked Example & Formula Card */}
        <div className="min-w-0 lg:col-span-7">
          <PanelCard
            title={`Module ${active.number}: ${active.title}`}
            subtitle={active.agApplication}
            actions={
              <button
                type="button"
                onClick={() => onLaunchExample(active.number)}
                className="ag-btn ag-btn-primary"
              >
                {active.targetModuleLabel} <ArrowRight className="h-3.5 w-3.5" />
              </button>
            }
          >
            <div className="space-y-4">
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                  <BookOpen className="h-3.5 w-3.5 text-[var(--brand-forest)]" />
                  Core Formulas &amp; Identities
                </div>
                <div className="flex flex-wrap gap-2">
                  {active.keyFormulas.map((f) => (
                    <span
                      key={f}
                      className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1 font-mono text-xs text-[var(--text-primary)]"
                    >
                      {f}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--brand-forest)]">
                    Worked Example: {active.workedExampleTitle}
                  </span>
                  <Badge tone="ok">
                    <CheckCircle2 className="h-3 w-3" /> Verified
                  </Badge>
                </div>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {active.workedExampleSummary}
                </p>
                <ol className="list-decimal space-y-1 pl-4 text-xs text-[var(--text-secondary)]">
                  {active.steps.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ol>
              </div>

              <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-secondary)]">
                <strong>Algebraic Equations Note:</strong> Polynomial roots and reciprocal equations
                are handled in the dedicated{' '}
                <button
                  type="button"
                  onClick={() => onOpenModule('poly-solver')}
                  className="font-semibold text-[var(--brand-forest)] underline underline-offset-2"
                >
                  Polynomial &amp; Reciprocal Equations Solver
                </button>{' '}
                with step-by-step substitution derivations, rather than forcing unrelated agricultural calculations.
              </div>
            </div>
          </PanelCard>
        </div>
      </div>

      {/* Concise 10-Module Course Topic Mapping Table */}
      <PanelCard
        title="Course-Module-to-Application Cross-Reference"
        subtitle="Complete mapping across all ten Linear Algebra Essentials syllabus modules"
        actions={
          <button
            type="button"
            onClick={() => setActiveTab('examples')}
            className="ag-btn ag-btn-sm ag-btn-secondary"
          >
            View All Live Worked Examples <ArrowRight className="h-3 w-3" />
          </button>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-2 pr-3 font-semibold">Module</th>
                <th className="py-2 px-3 font-semibold">Syllabus Topic</th>
                <th className="py-2 px-3 font-semibold">Primary Formula</th>
                <th className="py-2 px-3 font-semibold">Interactive Lab</th>
                <th className="py-2 pl-3 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {LAE_COURSE_MODULES.map((mod) => (
                <tr key={mod.number} className="hover:bg-[var(--bg-elevated)]/70">
                  <td className="py-2 pr-3 font-mono font-semibold text-[var(--brand-forest)] whitespace-nowrap">
                    Mod {mod.number}
                  </td>
                  <td className="py-2 px-3 font-medium text-[var(--text-primary)]">
                    <div>{mod.title}</div>
                    <div className="text-[11px] font-normal text-[var(--text-muted)]">
                      {mod.agApplication}
                    </div>
                  </td>
                  <td className="py-2 px-3 font-mono text-[11px] text-[var(--text-secondary)]">
                    {mod.keyFormulas[0]}
                  </td>
                  <td className="py-2 px-3 text-[var(--text-secondary)] whitespace-nowrap">
                    {mod.targetModuleLabel.replace(/^Open( in)? /i, '')}
                  </td>
                  <td className="py-2 pl-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onLaunchExample(mod.number)}
                      aria-label={`Launch Module ${mod.number} example`}
                      className="ag-btn ag-btn-sm ag-btn-secondary"
                    >
                      <Play className="h-3 w-3 text-[var(--accent-lime)]" /> Launch
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PanelCard>
        </>
      )}
    </div>
  );
};
