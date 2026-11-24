'use client';

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en-IN">
      <body style={{ fontFamily: 'system-ui, sans-serif', padding: 24, background: '#F8FAFF', color: '#172033' }}>
        <h1 style={{ fontSize: 22 }}>Something went wrong on our side</h1>
        <p>Your progress is safe. Please try again in a minute.</p>
        <button onClick={reset} style={{ minHeight: 44, padding: '0 20px', borderRadius: 10, background: '#5B36D1', color: '#fff', border: 0, fontWeight: 600 }}>Try again</button>
      </body>
    </html>
  );
}
