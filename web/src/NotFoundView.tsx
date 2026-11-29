import React from 'react';

export const NotFoundView: React.FC = () => {
  const attemptedPath =
    typeof window !== 'undefined' ? window.location.pathname : '';

  return (
    <>
      <div className="ambient-glow" />
      <header className="navbar">
        <div className="container nav-content">
          <a href="/" className="logo" style={{ textDecoration: 'none', color: 'inherit' }}>
            TaskRebuild
          </a>
        </div>
      </header>

      <main
        className="container"
        style={{
          minHeight: 'calc(100vh - 140px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '48px 20px',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '520px',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: '16px',
            padding: '40px 32px',
            textAlign: 'center',
            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.35)',
          }}
        >
          <div
            style={{
              display: 'inline-block',
              fontFamily: 'var(--font-mono)',
              fontSize: '13px',
              fontWeight: 700,
              letterSpacing: '0.08em',
              color: 'var(--accent-cyan)',
              background: 'rgba(56, 189, 248, 0.12)',
              border: '1px solid rgba(56, 189, 248, 0.3)',
              borderRadius: '999px',
              padding: '4px 12px',
              marginBottom: '16px',
            }}
          >
            ERROR 404
          </div>

          <h1
            style={{
              fontSize: '28px',
              lineHeight: 1.2,
              marginBottom: '12px',
              color: 'var(--text-primary)',
            }}
          >
            Page Not Found
          </h1>

          <p
            style={{
              fontSize: '14px',
              color: 'var(--text-secondary)',
              lineHeight: 1.6,
              marginBottom: '20px',
            }}
          >
            The page or shared research brief you&apos;re looking for doesn&apos;t exist, was moved, or has been revoked.
          </p>

          {attemptedPath && (
            <div
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '12px',
                color: 'var(--text-muted)',
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid var(--border-color)',
                borderRadius: '8px',
                padding: '8px 12px',
                marginBottom: '24px',
                wordBreak: 'break-all',
              }}
            >
              {attemptedPath}
            </div>
          )}

          <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <a
              href="/"
              style={{
                display: 'inline-block',
                padding: '10px 20px',
                borderRadius: '8px',
                background: 'var(--accent-indigo)',
                color: '#ffffff',
                textDecoration: 'none',
                fontSize: '13px',
                fontWeight: 600,
              }}
            >
              Back to Home
            </a>
            <a
              href="/docs"
              style={{
                display: 'inline-block',
                padding: '10px 20px',
                borderRadius: '8px',
                background: 'transparent',
                border: '1px solid var(--border-color)',
                color: 'var(--text-secondary)',
                textDecoration: 'none',
                fontSize: '13px',
                fontWeight: 600,
              }}
            >
              API Docs
            </a>
          </div>
        </div>
      </main>
    </>
  );
};
