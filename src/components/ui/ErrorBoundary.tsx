import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let displayMessage = error.message || 'An unexpected application error occurred.';
    if (displayMessage.startsWith('{') && displayMessage.includes('"operationType"')) {
      try {
        const parsed = JSON.parse(displayMessage) as {
          error?: string;
          operationType?: string;
          path?: string;
        };
        displayMessage = `Access or sync error (${parsed.operationType ?? 'operation'} on ${parsed.path ?? 'workspace'}): ${parsed.error ?? 'Insufficient permissions.'}`;
      } catch {
        // Keep original message
      }
    }
    return { hasError: true, message: displayMessage };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-lg border border-red-500/30 bg-surface p-6 space-y-4 shadow-xl">
            <div className="flex items-center gap-3 text-red-500">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h1 className="font-display text-base font-semibold text-ink">
                FAIRRELIEF Session Error
              </h1>
            </div>
            <p className="text-xs text-muted leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.hash = '#/';
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Return to Safe Screen
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
