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

const buildRoundedPath = (pts: Point[], radius = 22): string => {
  if (pts.length < 2) return '';
  const coords = pts.map(toXY);
  const isClosed =
    coords[0][0] === coords[coords.length - 1][0] &&
    coords[0][1] === coords[coords.length - 1][1];

  const cornerSegment = (
    prev: [number, number],
    curr: [number, number],
    next: [number, number]
  ): { enter: [number, number]; exit: [number, number] } => {
    const dx1 = curr[0] - prev[0];
    const dy1 = curr[1] - prev[1];
    const len1 = Math.hypot(dx1, dy1) || 1;
    const dx2 = next[0] - curr[0];
    const dy2 = next[1] - curr[1];
    const len2 = Math.hypot(dx2, dy2) || 1;
    const r = Math.min(radius, len1 * 0.48, len2 * 0.48);
    return {
      enter: [curr[0] - (dx1 / len1) * r, curr[1] - (dy1 / len1) * r],
      exit: [curr[0] + (dx2 / len2) * r, curr[1] + (dy2 / len2) * r],
    };
  };

  if (isClosed && coords.length >= 4) {
    const loopPts = coords.slice(0, -1);
    const n = loopPts.length;
    const firstCorner = cornerSegment(loopPts[n - 1], loopPts[0], loopPts[1]);
    const parts: string[] = [`M ${firstCorner.exit[0].toFixed(2)} ${firstCorner.exit[1].toFixed(2)}`];
    for (let i = 1; i <= n; i++) {
      const prev = loopPts[(i - 1) % n];
      const curr = loopPts[i % n];
      const next = loopPts[(i + 1) % n];
      const { enter, exit } = cornerSegment(prev, curr, next);
      parts.push(
        `L ${enter[0].toFixed(2)} ${enter[1].toFixed(2)}`,
        `Q ${curr[0].toFixed(2)} ${curr[1].toFixed(2)} ${exit[0].toFixed(2)} ${exit[1].toFixed(2)}`
      );
    }
    return parts.join(' ');
  }

  const parts: string[] = [`M ${coords[0][0].toFixed(2)} ${coords[0][1].toFixed(2)}`];
  for (let i = 1; i < coords.length - 1; i++) {
    const { enter, exit } = cornerSegment(coords[i - 1], coords[i], coords[i + 1]);
    parts.push(
      `L ${enter[0].toFixed(2)} ${enter[1].toFixed(2)}`,
      `Q ${coords[i][0].toFixed(2)} ${coords[i][1].toFixed(2)} ${exit[0].toFixed(2)} ${exit[1].toFixed(2)}`
    );
  }
  const last = coords[coords.length - 1];
  parts.push(`L ${last[0].toFixed(2)} ${last[1].toFixed(2)}`);
  return parts.join(' ');
};

export const NotFoundView: React.FC = () => {
  const attemptedPath =
    typeof window !== 'undefined' ? window.location.pathname : '';
  const [drawnCount, setDrawnCount] = useState(0);

  useEffect(() => {
    setDrawnCount(0);
    const timers = DIGITS.map((d, idx) =>
      window.setTimeout(() => {
        setDrawnCount((prev) => Math.max(prev, idx + 1));
      }, d.delayMs + 50)
    );
    return () => timers.forEach((t) => clearTimeout(t));
  }, []);

  return (
    <>
      <style>{`
        @keyframes tr-pulse-ring {
          0% { transform: scale(0.85); opacity: 0.7; }
          100% { transform: scale(2.2); opacity: 0; }
        }
        @keyframes tr-float-soft {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-6px); }
        }
        .tr-404-dot-hover:hover {
          r: 6;
          fill: #a5f3fc;
          opacity: 1;
        }
        .tr-404-btn-primary {
          transition: transform 0.18s ease, box-shadow 0.18s ease, filter 0.18s ease;
        }
        .tr-404-btn-primary:hover {
          transform: translateY(-1px);
          filter: brightness(1.08);
          box-shadow: 0 10px 26px rgba(99, 102, 241, 0.45);
        }
        .tr-404-btn-secondary {
          transition: transform 0.18s ease, border-color 0.18s ease, color 0.18s ease;
        }
        .tr-404-btn-secondary:hover {
          transform: translateY(-1px);
          border-color: rgba(56, 189, 248, 0.45);
          color: #f8fafc;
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
        {/* Status Pill */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            fontFamily: 'var(--font-mono)',
            fontSize: '11px',
            fontWeight: 600,
            letterSpacing: '0.1em',
            color: 'var(--accent-cyan)',
            background: 'rgba(56, 189, 248, 0.08)',
            border: '1px solid rgba(56, 189, 248, 0.24)',
            borderRadius: '999px',
            padding: '5px 14px',
            marginBottom: '26px',
          }}
        >
          <span
            style={{
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              background: '#38bdf8',
              boxShadow: '0 0 8px #38bdf8',
            }}
          />
          ROUTE NOT INDEXED · 404
        </div>

        {/* Animated 404 Constellation / Node Pattern */}
        <div
          style={{
            position: 'relative',
            width: 'min(100%, 700px)',
            marginBottom: '32px',
            userSelect: 'none',
            animation: 'tr-float-soft 6s ease-in-out infinite',
          }}
        >
          {/* Ambient radial aura behind 404 */}
          <div
            style={{
              position: 'absolute',
              inset: '-18px -24px',
              background:
                'radial-gradient(ellipse at 50% 50%, rgba(56, 189, 248, 0.22), rgba(99, 102, 241, 0.14) 48%, transparent 74%)',
              filter: 'blur(18px)',
              pointerEvents: 'none',
              zIndex: 0,
            }}
          />
          <svg
            viewBox={`-14 -14 ${GRID_SPAN * 3 + 72 + 28} ${GRID_SPAN + 28}`}
            style={{ position: 'relative', zIndex: 1, width: '100%', height: 'auto', overflow: 'visible', display: 'block' }}
            aria-label="404"
          >
            <defs>
              <linearGradient id="tr-404-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#67e8f9" />
                <stop offset="50%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#a855f7" />
              </linearGradient>
              <filter id="tr-404-glow" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="7" result="blur" />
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
              const pathD = buildRoundedPath(digit.path, 22);
              const litOrder = new Map<string, number>();
              digit.path.forEach(([c, r], stepIdx) => {
                const key = `${c},${r}`;
                if (!litOrder.has(key)) litOrder.set(key, stepIdx);
              });

              return (
                <g key={digit.id} transform={`translate(${offsetX}, 0)`}>
                  {/* Elevated Digit Tile Backdrop */}
                  <rect
                    x={-6}
                    y={-6}
                    width={GRID_SPAN + 12}
                    height={GRID_SPAN + 12}
                    rx={30}
                    fill="rgba(14, 19, 38, 0.78)"
                    stroke={isActive ? 'rgba(56, 189, 248, 0.34)' : 'rgba(51, 65, 85, 0.35)'}
                    strokeWidth={1.2}
                    style={{ transition: 'stroke 0.45s ease' }}
                  />

                  {/* Subtle constellation grid hairlines */}
                  {Array.from({ length: GRID_SIZE }).map((_, idx) => {
                    const pos = PAD + idx * CELL;
                    const end = PAD + (GRID_SIZE - 1) * CELL;
                    return (
                      <g key={`grid-${idx}`} opacity={0.12}>
                        <line x1={PAD} y1={pos} x2={end} y2={pos} stroke="#475569" strokeWidth={0.75} strokeDasharray="2 4" />
                        <line x1={pos} y1={PAD} x2={pos} y2={end} stroke="#475569" strokeWidth={0.75} strokeDasharray="2 4" />
                      </g>
                    );
                  })}

                  {/* 5x5 Node Grid */}
                  {Array.from({ length: GRID_SIZE }).map((_, r) =>
                    Array.from({ length: GRID_SIZE }).map((__, c) => {
                      const [cx, cy] = toXY([c, r]);
                      const stepOrder = litOrder.get(`${c},${r}`);
                      const isLit = isActive && stepOrder !== undefined;
                      const nodeDelay = stepOrder !== undefined ? `${stepOrder * 110}ms` : '0ms';
                      return (
                        <g key={`${c}-${r}`}>
                          {isLit && (
                            <circle
                              cx={cx}
                              cy={cy}
                              r={7}
                              fill="none"
                              stroke="#38bdf8"
                              strokeWidth={1.4}
                              style={{
                                transformOrigin: `${cx}px ${cy}px`,
                                animation: 'tr-pulse-ring 2.6s ease-out infinite',
                                animationDelay: `${(c + r) * 0.14}s`,
                              }}
                            />
                          )}
                          <circle
                            className="tr-404-dot-hover"
                            cx={cx}
                            cy={cy}
                            r={isLit ? 6 : 3}
                            fill={isLit ? '#e0f2fe' : '#334155'}
                            stroke={isLit ? '#38bdf8' : 'none'}
                            strokeWidth={isLit ? 2 : 0}
                            opacity={isLit ? 1 : 0.48}
                            style={{
                              transition: 'all 0.4s ease',
                              transitionDelay: isLit ? nodeDelay : '0ms',
                            }}
                          />
                        </g>
                      );
                    })
                  )}

                  {/* Soft Glow Trace */}
                  <path
                    d={pathD}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth={22}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={isActive ? 0.32 : 0}
                    strokeDasharray={len}
                    strokeDashoffset={isActive ? 0 : len}
                    style={{
                      transition: `stroke-dashoffset 1.25s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.45s ease`,
                    }}
                  />

                  {/* Crisp Foreground Trace */}
                  <path
                    d={pathD}
                    fill="none"
                    stroke="url(#tr-404-grad)"
                    strokeWidth={7.5}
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
        </div>

        {/* Copy & Actions Card */}
        <div
          style={{
            maxWidth: '540px',
            width: '100%',
            background: 'rgba(14, 19, 38, 0.72)',
            border: '1px solid var(--border-color)',
            borderRadius: '24px',
            padding: '28px 26px',
            backdropFilter: 'blur(12px)',
            boxShadow: '0 20px 48px rgba(0, 0, 0, 0.35)',
          }}
        >
          <h1
            style={{
              fontSize: 'clamp(26px, 4.5vw, 38px)',
              fontWeight: 700,
              lineHeight: 1.15,
              marginBottom: '10px',
              color: 'var(--text-primary)',
            }}
          >
            This node isn&apos;t on the map.
          </h1>

          <p
            style={{
              fontSize: '14px',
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
                marginBottom: '22px',
                wordBreak: 'break-all',
              }}
            >
              {attemptedPath}
            </div>
          )}

          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <a
              href="/"
              className="tr-404-btn-primary"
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
              className="tr-404-btn-secondary"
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
