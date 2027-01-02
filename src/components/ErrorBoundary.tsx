import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryState {
  error: Error | null;
  componentStack: string;
}

/** Shows a visible, copyable message when rendering throws, so a crash is never a blank window. */
export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null, componentStack: "" };

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { error };
  }

  componentDidCatch(_error: Error, info: ErrorInfo) {
    this.setState({ componentStack: info.componentStack ?? "" });
  }

  render() {
    const { error, componentStack } = this.state;
    if (!error) return this.props.children;
    return (
      <div
        role="alert"
        style={{
          padding: 24,
          height: "100vh",
          overflow: "auto",
          boxSizing: "border-box",
          background: "var(--bg_primary)",
          color: "var(--text_primary)",
        }}
      >
        <h1 style={{ fontSize: "1.2rem", marginBottom: 12 }}>Something went wrong while drawing the window</h1>
        <pre style={{ whiteSpace: "pre-wrap", userSelect: "text", color: "var(--text_muted)" }}>
          {error.message}
          {"\n\n"}
          {error.stack}
          {componentStack}
        </pre>
      </div>
    );
  }
}
