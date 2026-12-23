import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { extractFriendlyErrorMessage } from '../lib/firebase';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: extractFriendlyErrorMessage(error),
    };
  }

  public componentDidCatch(_error: Error, _errorInfo: ErrorInfo) {
    console.error('CampusQueue encountered an unexpected view error.');
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FFF8EC] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-8 text-center">
            <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-bold text-[#14142B] mb-2">Something interrupted this view</h1>
            <p className="text-sm text-[#4A4A68] mb-6 leading-relaxed">
              {this.state.message || 'An unexpected error occurred while syncing queue data.'}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#14142B] text-[#FFF8EC] text-sm font-semibold hover:bg-[#232346] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Reload CampusQueue
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
