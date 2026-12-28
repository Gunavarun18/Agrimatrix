import React from 'react';

interface ModuleHeaderProps {
  title: React.ReactNode;
  subtitle: React.ReactNode;
  category?: string;
  actions?: React.ReactNode;
}

/**
 * Clean editorial workbench header strip without redundant outer card chrome.
 */
export const ModuleHeader: React.FC<ModuleHeaderProps> = ({
  title,
  subtitle,
  category,
  actions,
}) => (
  <div className="flex flex-col gap-2.5 border-b border-[var(--border-hairline)] pb-3 sm:flex-row sm:items-end sm:justify-between">
    <div className="min-w-0">
      {category && (
        <div className="mb-1 inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[var(--accent-lime)]">
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-full bg-[var(--brand-emerald)]"
          />
          {category}
        </div>
      )}
      <h1 className="text-[19px] font-semibold leading-tight tracking-[-0.015em] text-[var(--text-primary)] sm:text-[21px]">
        {title}
      </h1>
      <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[var(--text-muted)]">{subtitle}</p>
    </div>
    {actions && (
      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{actions}</div>
    )}
  </div>
);
