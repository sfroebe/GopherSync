import { Component, type ReactNode, type ErrorInfo } from "react";
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("GopherSync rendering failed", error, info.componentStack);
  }
  render() {
    return this.state.failed ? (
      <main className="fatal">
        <h1>Something interrupted your calendar.</h1>
        <p>Reload the page to try again.</p>
        <button
          className="button primary"
          onClick={() => window.location.reload()}
        >
          Reload GopherSync
        </button>
      </main>
    ) : (
      this.props.children
    );
  }
}
