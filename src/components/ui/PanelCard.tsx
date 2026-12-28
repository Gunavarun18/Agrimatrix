import React from 'react';
import { Tooltip } from './Tooltip';

interface PanelCardProps {
  title: string;
  subtitle?: string;
  tooltip?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  noPadding?: boolean;
}

export const PanelCard: React.FC<PanelCardProps> = ({
  title,
  subtitle,
  tooltip,
  actions,
  children,
  className = '',
  noPadding = false,
}) => (
  <section className={`ag-card flex w-full min-w-0 flex-col overflow-hidden ${className}`}>
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[linear-gradient(to_bottom,var(--bg-elevated),var(--bg-surface))] px-4 py-2.5">
      <div className="min-w-0 flex-1 basis-48">
        <div className="flex min-w-0 items-center gap-1.5">
          <h2 className="truncate text-[13.5px] font-semibold tracking-tight text-[var(--text-primary)]">
            {title}
          </h2>
          {tooltip && <Tooltip content={tooltip} />}
        </div>
        {subtitle && (
          <p className="mt-0.5 break-words text-[11px] leading-snug text-[var(--text-muted)]">
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex max-w-full flex-wrap items-center gap-1.5">{actions}</div>}
    </header>
    <div className={noPadding ? 'min-w-0 w-full' : 'min-w-0 w-full p-3.5'}>{children}</div>
  </section>
);
