import React, { useId, useState } from 'react';
import { Info } from 'lucide-react';

interface TooltipProps {
  content: string;
  children?: React.ReactNode;
  className?: string;
  placement?: 'top' | 'bottom' | 'bottom-end';
}

export const Tooltip: React.FC<TooltipProps> = ({
  content,
  children,
  className = '',
  placement = 'bottom',
}) => {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const id = useId();
  const open = hovered || focused;

  const posClass =
    placement === 'top'
      ? 'bottom-full left-0 mb-1.5'
      : placement === 'bottom-end'
        ? 'top-full right-0 mt-1.5'
        : 'top-full left-0 mt-1.5';

  return (
    <span
      className={`relative inline-flex items-center ${className}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setHovered(false);
          setFocused(false);
        }
      }}
    >
      {children ?? (
        <button
          type="button"
          onClick={() => setFocused(true)}
          aria-label="Info"
          title={content}
          aria-describedby={open ? id : undefined}
          className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-lime-bright)]"
        >
          <Info className="h-3.5 w-3.5" />
        </button>
      )}
      {open && (
        <span
          id={id}
          role="tooltip"
          className={`pointer-events-none absolute z-50 w-56 rounded-md border border-[var(--border-strong)] bg-[var(--bg-sidebar)] px-2.5 py-1.5 text-[11px] font-normal leading-snug text-[var(--text-sidebar)] shadow-lg ${posClass}`}
        >
          {content}
        </span>
      )}
    </span>
  );
};
