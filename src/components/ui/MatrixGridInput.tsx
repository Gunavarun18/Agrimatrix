import React from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';

interface MatrixGridInputProps {
  title: string;
  matrix: string[][];
  onChange: (next: string[][]) => void;
  minDim?: number;
  maxDim?: number;
  fixedCols?: number;
  allowSquareOnly?: boolean;
  errorCells?: { row: number; col: number; message: string }[];
}

export const MatrixGridInput: React.FC<MatrixGridInputProps> = ({
  title,
  matrix,
  onChange,
  minDim = 1,
  maxDim = 6,
  fixedCols,
  allowSquareOnly = false,
  errorCells = [],
}) => {
  const rows = matrix.length;
  const cols = rows > 0 ? matrix[0]!.length : 0;

  const resize = (newRows: number, newCols: number) => {
    const rClamped = Math.max(minDim, Math.min(maxDim, newRows));
    const cClamped = fixedCols ?? Math.max(minDim, Math.min(maxDim, newCols));
    const next = Array.from({ length: rClamped }, (_, r) =>
      Array.from({ length: cClamped }, (__, c) => {
        if (r < rows && c < cols) return matrix[r]![c]!;
        return r === c ? '1' : '0';
      })
    );
    onChange(next);
  };

  const setIdentity = () => {
    const next = Array.from({ length: rows }, (_, r) =>
      Array.from({ length: cols }, (__, c) => (r === c ? '1' : '0'))
    );
    onChange(next);
  };

  const setZero = () => {
    const next = Array.from({ length: rows }, () => Array.from({ length: cols }, () => '0'));
    onChange(next);
  };

  const updateCell = (r: number, c: number, val: string) => {
    const next = matrix.map((row, ri) =>
      ri === r ? row.map((cell, ci) => (ci === c ? val : cell)) : [...row]
    );
    onChange(next);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-[var(--text-primary)]">{title}</span>
          <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
            {rows}×{cols}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {allowSquareOnly ? (
            <div className="inline-flex items-center rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
              <button
                type="button"
                onClick={() => resize(rows - 1, cols - 1)}
                disabled={rows <= minDim}
                title="Decrease dimension"
                aria-label="Decrease square dimension"
                className="px-1.5 py-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40"
              >
                <Minus className="h-3 w-3" />
              </button>
              <span className="px-1.5 font-mono text-[11px] text-[var(--text-secondary)]">n={rows}</span>
              <button
                type="button"
                onClick={() => resize(rows + 1, cols + 1)}
                disabled={rows >= maxDim}
                title="Increase dimension"
                aria-label="Increase square dimension"
                className="px-1.5 py-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <>
              <div className="inline-flex items-center rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
                <button
                  type="button"
                  onClick={() => resize(rows - 1, cols)}
                  disabled={rows <= minDim}
                  aria-label="Remove row"
                  className="px-1.5 py-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="px-1 font-mono text-[10px] text-[var(--text-muted)]">R:{rows}</span>
                <button
                  type="button"
                  onClick={() => resize(rows + 1, cols)}
                  disabled={rows >= maxDim}
                  aria-label="Add row"
                  className="px-1.5 py-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
              {fixedCols === undefined && (
                <div className="inline-flex items-center rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
                  <button
                    type="button"
                    onClick={() => resize(rows, cols - 1)}
                    disabled={cols <= minDim}
                    aria-label="Remove column"
                    className="px-1.5 py-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="px-1 font-mono text-[10px] text-[var(--text-muted)]">C:{cols}</span>
                  <button
                    type="button"
                    onClick={() => resize(rows, cols + 1)}
                    disabled={cols >= maxDim}
                    aria-label="Add column"
                    className="px-1.5 py-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              )}
            </>
          )}
          <button
            type="button"
            onClick={setIdentity}
            className="rounded border border-[var(--border-hairline)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            title="Fill Identity pattern"
          >
            I
          </button>
          <button
            type="button"
            onClick={setZero}
            className="inline-flex items-center gap-0.5 rounded border border-[var(--border-hairline)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            title="Zero matrix"
          >
            <RotateCcw className="h-2.5 w-2.5" />0
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div
          className="inline-grid gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-2"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(3.5rem, 1fr))` }}
        >
          {matrix.map((row, r) =>
            row.map((cell, c) => {
              const err = errorCells.find((e) => e.row === r && e.col === c);
              return (
                <input
                  key={`${r}-${c}`}
                  type="text"
                  value={cell}
                  onChange={(e) => updateCell(r, c, e.target.value)}
                  aria-label={`${title} row ${r + 1} column ${c + 1}`}
                  title={err ? err.message : `Entry (${r + 1}, ${c + 1}) — accepts numbers or p/q`}
                  className={`ag-input w-full min-w-[3.5rem] px-1.5 py-1 text-center font-mono text-xs tabular-nums ${
                    err ? 'border-[var(--status-err)] bg-[var(--status-err-bg)]' : ''
                  }`}
                />
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
