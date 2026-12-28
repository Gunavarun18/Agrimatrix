import React from 'react';

export interface TelemetryMetric {
  label: string;
  value: React.ReactNode;
  unit?: string;
  detail?: React.ReactNode;
  icon?: React.ReactNode;
  accent?: 'default' | 'forest' | 'lime';
}

interface TelemetryStripProps {
  metrics: TelemetryMetric[];
  cols?: 3 | 4 | 5;
}

const COLS_CLASS: Record<3 | 4 | 5, string> = {
  3: 'sm:grid-cols-3',
  4: 'sm:grid-cols-2 lg:grid-cols-4',
  5: 'sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5',
};

/**
 * Responsive AgriTech KPI telemetry grid with crisp card elevation,
 * tasteful icon accents, and balanced hierarchy.
 */
export const TelemetryStrip: React.FC<TelemetryStripProps> = ({
  metrics,
  cols = 4,
}) => (
  <div className={`grid grid-cols-1 gap-3 ${COLS_CLASS[cols]}`}>
    {metrics.map((m, idx) => (
      <div
        key={idx}
        className="ag-kpi-card relative min-w-0 px-3.5 py-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="truncate text-[11px] font-medium text-[var(--text-muted)]">
            {m.label}
          </div>
          {m.icon && (
            <span
              aria-hidden="true"
              className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${
                m.accent === 'forest'
                  ? 'border-[color-mix(in_srgb,var(--brand-emerald)_28%,transparent)] bg-[var(--brand-sage-soft)] text-[var(--brand-forest)]'
                  : m.accent === 'lime'
                    ? 'border-[color-mix(in_srgb,var(--accent-lime)_28%,transparent)] bg-[var(--accent-lime-soft)] text-[var(--accent-lime)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--brand-sage)]'
              }`}
            >
              {m.icon}
            </span>
          )}
        </div>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span
            className={`truncate font-mono text-[18px] font-semibold leading-tight tabular-nums ${
              m.accent === 'forest'
                ? 'text-[var(--brand-forest)]'
                : m.accent === 'lime'
                  ? 'text-[var(--accent-lime)]'
                  : 'text-[var(--text-primary)]'
            }`}
          >
            {m.value}
          </span>
          {m.unit && (
            <span className="font-mono text-[11.5px] font-medium text-[var(--text-muted)]">
              {m.unit}
            </span>
          )}
        </div>
        {m.detail && (
          <div className="mt-1.5 truncate text-[11px] text-[var(--text-secondary)]">
            {m.detail}
          </div>
        )}
      </div>
    ))}
  </div>
);
