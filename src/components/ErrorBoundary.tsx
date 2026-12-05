import { Component, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-bg-light px-6 py-12 text-center">
          <div className="max-w-md rounded-xs border border-border-dark border-t-2 border-t-primary bg-white p-8 shadow-[6px_6px_0px_#155EEF]">
            <h1 className="text-xl font-bold text-dark">The Softnest Technologies</h1>
            <p className="mt-2 text-sm text-text-secondary">
              Something went wrong while loading this page. Please reload to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 cursor-pointer rounded-xs border border-primary-dark bg-primary px-5 py-2.5 text-sm font-semibold text-white"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
