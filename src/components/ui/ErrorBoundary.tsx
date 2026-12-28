import React from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import { clearStoredWorkspace } from '../../utils/storage';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  scope?: 'app' | 'module';
  moduleName?: string;
  resetKey?: string;
  onReturnHome?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const msg = error instanceof Error ? error.message : 'An unexpected rendering error occurred.';
    return { hasError: true, errorMessage: msg };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && this.props.resetKey !== prevProps.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  private handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  private handleEmergencyReset = () => {
    clearStoredWorkspace();
    window.location.assign('/');
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isAppScope = this.props.scope === 'app';

    return (
      <div
        role="alert"
        className={
          isAppScope
            ? 'flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] p-6 text-[var(--text-primary)]'
            : 'my-4 rounded-lg border border-[var(--status-err)]/40 bg-[var(--status-err-bg)] p-5 text-[var(--text-primary)]'
        }
      >
        <div className={isAppScope ? 'ag-card max-w-lg p-6 shadow-lg space-y-4' : 'space-y-3'}>
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-err)]" />
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-[var(--status-err)]">
                {isAppScope
                  ? 'AgriMatrix Encountered an Unexpected Error'
                  : `Unable to render ${this.props.moduleName ?? 'this module'}`}
              </h2>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {this.state.errorMessage}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button type="button" onClick={this.handleRetry} className="ag-btn ag-btn-secondary">
              <RotateCcw className="h-3.5 w-3.5" /> Try Recovering View
            </button>
            {this.props.onReturnHome && (
              <button
                type="button"
                onClick={() => {
                  this.handleRetry();
                  this.props.onReturnHome?.();
                }}
                className="ag-btn ag-btn-primary"
              >
                <Home className="h-3.5 w-3.5" /> Return to Field Mapper
              </button>
            )}
            {isAppScope && (
              <button
                type="button"
                onClick={this.handleEmergencyReset}
                className="ag-btn ag-btn-danger"
              >
                Reset Local Storage &amp; Reload
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
