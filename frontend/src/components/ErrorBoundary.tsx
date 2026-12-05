import { Component, ErrorInfo, ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, errorMessage: "" };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error?.message || "Visualization error" };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error captured cleanly by boundary fallback UI
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="glass-panel p-6 flex flex-col items-center justify-center text-center min-h-[220px] space-y-3">
          <AlertTriangle className="w-7 h-7 text-[#E5AD43]" />
          <div className="text-sm font-display font-bold text-[#172B43]">
            {this.props.fallbackTitle || "Component Recovery Mode"}
          </div>
          <p className="text-xs text-[#536579] max-w-md">{this.state.errorMessage}</p>
          <button
            onClick={() => {
              if (/Cannot read properties of undefined|Failed to fetch dynamically imported module|ChunkLoadError|Stale chunk/i.test(this.state.errorMessage)) {
                window.location.reload();
              } else {
                this.setState({ hasError: false, errorMessage: "" });
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#2878C7] text-white text-xs font-semibold"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reload Component
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
