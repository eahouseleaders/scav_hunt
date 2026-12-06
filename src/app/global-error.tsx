"use client";

/** Last-resort boundary (the root layout itself failed). Plain HTML, no app styles. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: 32, textAlign: "center" }}>
        <h1 style={{ color: "#001F30" }}>Something went wrong</h1>
        <p>Please contact your house leader to resolve the issue.</p>
        <button onClick={reset} style={{ padding: "12px 20px", fontWeight: 700, background: "#E60000", color: "#fff", border: 0, borderRadius: 6, cursor: "pointer" }}>Try again</button>
        {error.digest && <p style={{ color: "#888", fontSize: 12 }}>Reference: {error.digest}</p>}
      </body>
    </html>
  );
}
