import React from "react";

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error, info) {
    // Nowhere else this goes right now — at minimum it's visible in the
    // browser console instead of vanishing along with a white screen.
    console.error("GetMech crashed:", error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: "100vh", display: "flex", flexDirection: "column",
          alignItems: "center", justifyContent: "center", padding: 24,
          fontFamily: "system-ui, sans-serif", textAlign: "center", background: "#F7FBF9",
        }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>🔧</div>
          <h1 style={{ fontSize: 20, fontWeight: 800, color: "#22312C", marginBottom: 8 }}>
            Something went wrong
          </h1>
          <p style={{ color: "#6B7280", marginBottom: 20, maxWidth: 360 }}>
            GetMech hit an unexpected error. Reloading usually fixes it — your account and data are safe.
          </p>
          <button
            onClick={() => window.location.reload()}
            style={{
              background: "#1B7A5E", color: "white", border: "none",
              borderRadius: 12, padding: "12px 24px", fontWeight: 700, cursor: "pointer",
            }}
          >
            Reload GetMech
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
