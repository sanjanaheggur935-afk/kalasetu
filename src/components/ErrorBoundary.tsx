import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('KalaSetu UI ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F2E9] text-[#242421] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#FBF8F2] border border-[#242421]/15 p-8">
            <p className="text-xs font-mono tracking-widest text-[#5C2B20] uppercase mb-2">KalaSetu Recovery</p>
            <h1 className="text-3xl font-serif-display text-[#242421] mb-3">Something paused in the gallery</h1>
            <p className="text-sm text-[#242421]/80 mb-6">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#183C32] text-[#F7F2E9] text-sm font-medium hover:bg-[#112C24] transition-colors"
            >
              Reload KalaSetu
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
