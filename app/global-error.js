"use client";

export default function GlobalError({ reset }) {
  return (
    <html lang="en">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          display: "grid",
          placeItems: "center",
          minHeight: "100vh",
          margin: 0,
          textAlign: "center",
          padding: 24,
          background: "#FFFBFC",
          color: "#0C1D32",
        }}
      >
        <div>
          <h1 style={{ fontWeight: 400 }}>Something went wrong</h1>
          <p>Please try again.</p>
          <button
            onClick={() => reset()}
            style={{
              padding: "12px 24px",
              borderRadius: 14,
              border: "2px solid #0C1D32",
              background: "transparent",
              fontSize: 16,
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
