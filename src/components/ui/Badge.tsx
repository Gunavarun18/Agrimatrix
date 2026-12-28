import React from 'react';

type BadgeTone = 'neutral' | 'forest' | 'lime' | 'ok' | 'warn' | 'err';

interface BadgeProps {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}

const TONE_MAP: Record<BadgeTone, string> = {
  neutral: 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)]',
  forest: 'bg-[var(--brand-sage-soft)] text-[var(--brand-forest)] border-[var(--border-strong)]',
  lime: 'bg-[var(--accent-lime-soft)] text-[var(--accent-lime)] border-[color-mix(in_srgb,var(--accent-lime)_35%,transparent)]',
  ok: 'bg-[var(--status-ok-bg)] text-[var(--status-ok)] border-[color-mix(in_srgb,var(--status-ok)_30%,transparent)]',
  warn: 'bg-[var(--status-warn-bg)] text-[var(--status-warn)] border-[color-mix(in_srgb,var(--status-warn)_30%,transparent)]',
  err: 'bg-[var(--status-err-bg)] text-[var(--status-err)] border-[color-mix(in_srgb,var(--status-err)_30%,transparent)]',
};

export const Badge: React.FC<BadgeProps> = ({ tone = 'neutral', children, className = '' }) => (
  <span
    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-tight ${TONE_MAP[tone]} ${className}`}
  >
    {children}
  </span>
);
