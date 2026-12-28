import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { NumberDisplayMode, Rational } from '../../types/agrimatrix';
import { formatRational, formatScalar } from '../../engine/rational';
import { copyTextToClipboard } from '../../utils/storage';
import { Badge } from './Badge';

interface MatrixViewProps {
  matrix: number[][];
  exactMatrix?: Rational[][] | null;
  displayMode?: NumberDisplayMode;
  label?: string;
  highlightCols?: number[];
  decimals?: number;
  compact?: boolean;
  showCopy?: boolean;
}

export const MatrixView: React.FC<MatrixViewProps> = ({
  matrix,
  exactMatrix = null,
  displayMode = 'auto',
  label,
  highlightCols,
  decimals = 4,
  compact = false,
  showCopy = true,
}) => {
  const [copied, setCopied] = useState(false);

  if (matrix.length === 0 || (matrix[0]?.length ?? 0) === 0) {
    return <span className="text-xs text-[var(--text-muted)]">[ empty ]</span>;
  }

  const formatCell = (r: number, c: number) => {
    const val = matrix[r]![c]!;
    const ex = exactMatrix?.[r]?.[c] ?? null;
    if (displayMode === 'decimal') {
      return formatScalar(val, { decimals });
    }
    if (ex && (displayMode === 'exact' || displayMode === 'auto')) {
      return formatRational(ex);
    }
    return formatScalar(val, { decimals });
  };

  const handleCopyLatex = async () => {
    const rowsLatex = matrix
      .map((_, r) => matrix[r]!.map((__, c) => formatCell(r, c)).join(' & '))
      .join(' \\\\ ');
    const latex = `\\begin{bmatrix} ${rowsLatex} \\end{bmatrix}`;
    const ok = await copyTextToClipboard(latex);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  const isExactShown = exactMatrix !== null && displayMode !== 'decimal';

  return (
    <div className="inline-flex flex-col gap-1.5 max-w-full">
      {(label || showCopy) && (
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {label && <span className="font-mono text-xs font-medium text-[var(--text-secondary)]">{label}</span>}
            {isExactShown ? (
              <Badge tone="ok">Exact</Badge>
            ) : (
              <Badge tone="neutral">≈ Approx</Badge>
            )}
          </div>
          {showCopy && (
            <button
              type="button"
              onClick={handleCopyLatex}
              title="Copy matrix as LaTeX"
              className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              {copied ? <Check className="h-3 w-3 text-[var(--status-ok)]" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Copied' : 'LaTeX'}
            </button>
          )}
        </div>
      )}
      <div className="overflow-x-auto">
        <div className="inline-flex items-stretch rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-1.5">
          <div className="w-1.5 rounded-l border-y-2 border-l-2 border-[var(--text-secondary)]" />
          <table className="border-collapse">
            <tbody>
              {matrix.map((row, r) => (
                <tr key={r}>
                  {row.map((_, c) => {
                    const highlighted = highlightCols?.includes(c);
                    return (
                      <td
                        key={c}
                        className={`font-mono tabular-nums text-right ${
                          compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
                        } ${
                          highlighted
                            ? 'bg-[var(--accent-lime-soft)] font-semibold text-[var(--accent-lime)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {formatCell(r, c)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="w-1.5 rounded-r border-y-2 border-r-2 border-[var(--text-secondary)]" />
        </div>
      </div>
    </div>
  );
};
