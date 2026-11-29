import React, { useEffect, useState } from 'react';

type Point = [number, number]; // [col 0..4, row 0..4]

const GRID_SIZE = 5;
const CELL = 32;
const PAD = 16;
const GRID_SPAN = (GRID_SIZE - 1) * CELL + PAD * 2; // 160

const toXY = ([c, r]: Point): [number, number] => [PAD + c * CELL, PAD + r * CELL];

const DIGIT_4: Point[] = [
  [3, 4],
  [3, 0],
  [0, 3],
  [4, 3],
];

const DIGIT_0: Point[] = [
  [1, 0],
  [3, 0],
  [4, 1],
  [4, 3],
  [3, 4],
  [1, 4],
  [0, 3],
  [0, 1],
  [1, 0],
];

const DIGITS: { id: string; path: Point[]; delayMs: number }[] = [
  { id: 'd1', path: DIGIT_4, delayMs: 0 },
  { id: 'd2', path: DIGIT_0, delayMs: 900 },
  { id: 'd3', path: DIGIT_4, delayMs: 1950 },
];

const pathLengthApprox = (pts: Point[]): number => {
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = toXY(pts[i - 1]);
    const [x2, y2] = toXY(pts[i]);
    total += Math.hypot(x2 - x1, y2 - y1);
  }
  return Math.ceil(total);
};

export const NotFoundView: React.FC = () => {
  const attemptedPath =
    typeof window !== 'undefined' ? window.location.pathname : '';
  const [replayKey, setReplayKey] = useState(0);
  const [drawnCount, setDrawnCount] = useState(0);

  useEffect(() => {
    setDrawnCount(0);
    const timers = DIGITS.map((d, idx) =>
      window.setTimeout(() => {
        setDrawnCount((prev) => Math.max(prev, idx + 1));
      }, d.delayMs + 50)
    );
    return () => timers.forEach((t) => clearTimeout(t));
  }, [replayKey]);

  const handleReplay = () => {
    setReplayKey((k) => k + 1);
  };

  return (
    <>
      <style>{`
        @keyframes tr-pulse-ring {
          0% { transform: scale(0.8); opacity: 0.75; }
          100% { transform: scale(2.1); opacity: 0; }
        }
        .tr-404-grid-wrap:hover .tr-404-replay-hint {
          opacity: 1;
        }
      `}</style>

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
          minHeight: 'calc(100vh - 120px)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '40px 20px 64px',
          textAlign: 'center',
        }}
      >
        {/* Animated 404 Constellation / Node Pattern */}
        <div
          key={replayKey}
          className="tr-404-grid-wrap"
          onClick={handleReplay}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') handleReplay();
          }}
          title="Click to replay 404 trace"
          style={{
            cursor: 'pointer',
            width: 'min(100%, 660px)',
            marginBottom: '28px',
            userSelect: 'none',
          }}
        >
          <svg
            viewBox={`0 0 ${GRID_SPAN * 3 + 72} ${GRID_SPAN}`}
            style={{ width: '100%', height: 'auto', overflow: 'visible', display: 'block' }}
            aria-label="404"
          >
            <defs>
              <linearGradient id="tr-404-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#818cf8" />
              </linearGradient>
              <filter id="tr-404-glow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {DIGITS.map((digit, dIdx) => {
              const offsetX = dIdx * (GRID_SPAN + 36);
              const isActive = drawnCount >= dIdx + 1;
              const len = pathLengthApprox(digit.path);
              const pointsStr = digit.path
                .map((p) => {
                  const [x, y] = toXY(p);
                  return `${x},${y}`;
                })
                .join(' ');
              const litSet = new Set(digit.path.map(([c, r]) => `${c},${r}`));

              return (
                <g key={digit.id} transform={`translate(${offsetX}, 0)`}>
                  {/* 5x5 Node Grid */}
                  {Array.from({ length: GRID_SIZE }).map((_, r) =>
                    Array.from({ length: GRID_SIZE }).map((__, c) => {
                      const [cx, cy] = toXY([c, r]);
                      const isLit = isActive && litSet.has(`${c},${r}`);
                      return (
                        <g key={`${c}-${r}`}>
                          {isLit && (
                            <circle
                              cx={cx}
                              cy={cy}
                              r={7}
                              fill="none"
                              stroke="#38bdf8"
                              strokeWidth={1.5}
                                style={{
                                transformOrigin: `${cx}px ${cy}px`,
                                animation: 'tr-pulse-ring 2.6s ease-out infinite',
                                animationDelay: `${(c + r) * 0.14}s`,
                              }}
                            />
                          )}
                          <circle
                            cx={cx}
                            cy={cy}
                            r={isLit ? 5 : 3}
                            fill={isLit ? '#38bdf8' : '#334155'}
                            opacity={isLit ? 1 : 0.45}
                            style={{ transition: 'all 0.35s ease' }}
                          />
                        </g>
                      );
                    })
                  )}

                  {/* Soft Glow Trace */}
                  <polyline
                    points={pointsStr}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth={14}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={isActive ? 0.16 : 0}
                    strokeDasharray={len}
                    strokeDashoffset={isActive ? 0 : len}
                    style={{
                      transition: `stroke-dashoffset 1.25s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.45s ease`,
                    }}
                  />

                  {/* Crisp Foreground Trace */}
                  <polyline
                    points={pointsStr}
                    fill="none"
                    stroke="url(#tr-404-grad)"
                    strokeWidth={5.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    filter="url(#tr-404-glow)"
                    strokeDasharray={len}
                    strokeDashoffset={isActive ? 0 : len}
                    style={{
                      transition: `stroke-dashoffset 1.25s cubic-bezier(0.22, 1, 0.36, 1)`,
                    }}
                  />
                </g>
              );
            })}
          </svg>
          <div
            className="tr-404-replay-hint"
            style={{
              marginTop: '10px',
              fontSize: '11px',
              color: 'var(--text-muted)',
              opacity: 0.6,
              transition: 'opacity 0.2s ease',
            }}
          >
            Click pattern to replay
          </div>
        </div>

        {/* Copy & Actions */}
        <div style={{ maxWidth: '560px', width: '100%' }}>
          <h1
            style={{
              fontSize: 'clamp(28px, 5vw, 44px)',
              fontWeight: 700,
              lineHeight: 1.15,
              marginBottom: '12px',
              color: 'var(--text-primary)',
            }}
          >
            This node isn&apos;t on the map.
          </h1>

          <p
            style={{
              fontSize: '15px',
              color: 'var(--text-secondary)',
              lineHeight: 1.6,
              marginBottom: '18px',
            }}
          >
            The page or shared research brief you&apos;re looking for doesn&apos;t exist, was moved, or has been revoked.
          </p>

          {attemptedPath && (
            <div
              style={{
                display: 'inline-block',
                fontFamily: 'var(--font-mono)',
                fontSize: '12px',
                color: 'var(--accent-cyan)',
                background: 'rgba(56, 189, 248, 0.08)',
                border: '1px solid rgba(56, 189, 248, 0.25)',
                borderRadius: '8px',
                padding: '6px 12px',
                marginBottom: '26px',
                wordBreak: 'break-all',
              }}
            >
              {attemptedPath}
            </div>
          )}

          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <a
              href="/"
              style={{
                display: 'inline-block',
                padding: '10px 22px',
                borderRadius: '8px',
                background: 'var(--accent-indigo)',
                color: '#ffffff',
                textDecoration: 'none',
                fontSize: '13px',
                fontWeight: 600,
                boxShadow: '0 6px 20px rgba(99, 102, 241, 0.35)',
              }}
            >
              Back to Home
            </a>
            <a
              href="/docs"
              style={{
                display: 'inline-block',
                padding: '10px 22px',
                borderRadius: '8px',
                background: 'var(--bg-card)',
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
