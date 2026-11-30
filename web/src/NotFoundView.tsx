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
  { id: 'd2', path: DIGIT_0, delayMs: 850 },
  { id: 'd3', path: DIGIT_4, delayMs: 1850 },
];

const STARS: { x: number; y: number; r: number; delay: string; dur: string }[] = [
  { x: 38, y: 22, r: 1.4, delay: '0s', dur: '3.6s' },
  { x: 145, y: 12, r: 1.0, delay: '1.1s', dur: '4.2s' },
  { x: 255, y: 152, r: 1.5, delay: '0.5s', dur: '3.8s' },
  { x: 360, y: 18, r: 1.1, delay: '1.7s', dur: '4.5s' },
  { x: 472, y: 145, r: 1.3, delay: '0.8s', dur: '3.4s' },
  { x: 525, y: 30, r: 1.6, delay: '1.4s', dur: '4.0s' },
  { x: 18, y: 138, r: 1.2, delay: '2.0s', dur: '3.9s' },
  { x: 315, y: 160, r: 1.0, delay: '0.3s', dur: '4.4s' },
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
    const parts: string[] = [
      `M ${firstCorner.exit[0].toFixed(2)} ${firstCorner.exit[1].toFixed(2)}`,
    ];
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
        @keyframes tr-float-soft {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-7px); }
        }
        @keyframes tr-twinkle {
          0%, 100% { opacity: 0.2; transform: scale(0.85); }
          50% { opacity: 0.85; transform: scale(1.25); }
        }
        @keyframes tr-aura-breathe {
          0%, 100% { opacity: 0.75; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.06); }
        }
        .tr-404-btn-primary {
          transition: transform 0.2s ease, box-shadow 0.2s ease, filter 0.2s ease;
        }
        .tr-404-btn-primary:hover {
          transform: translateY(-2px);
          filter: brightness(1.1);
          box-shadow: 0 12px 28px rgba(99, 102, 241, 0.5);
        }
        .tr-404-btn-secondary {
          transition: transform 0.2s ease, border-color 0.2s ease, color 0.2s ease, background 0.2s ease;
        }
        .tr-404-btn-secondary:hover {
          transform: translateY(-2px);
          border-color: rgba(56, 189, 248, 0.5);
          background: rgba(56, 189, 248, 0.08);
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
          padding: '36px 20px 64px',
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
            letterSpacing: '0.12em',
            color: '#a5f3fc',
            background: 'rgba(56, 189, 248, 0.08)',
            border: '1px solid rgba(56, 189, 248, 0.22)',
            borderRadius: '999px',
            padding: '5px 14px',
            marginBottom: '24px',
            backdropFilter: 'blur(8px)',
          }}
        >
          <span
            style={{
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              background: '#38bdf8',
              boxShadow: '0 0 10px #38bdf8',
            }}
          />
          ROUTE NOT INDEXED · 404
        </div>

        {/* Floating Curved 404 Aurora Constellation */}
        <div
          style={{
            position: 'relative',
            width: 'min(100%, 660px)',
            marginBottom: '34px',
            userSelect: 'none',
            animation: 'tr-float-soft 6s ease-in-out infinite',
          }}
        >
          {/* Multi-layer aurora aura */}
          <div
            style={{
              position: 'absolute',
              inset: '-24px -32px',
              background:
                'radial-gradient(ellipse at 32% 50%, rgba(56, 189, 248, 0.22), transparent 55%), radial-gradient(ellipse at 68% 50%, rgba(168, 85, 247, 0.20), transparent 55%)',
              filter: 'blur(26px)',
              pointerEvents: 'none',
              animation: 'tr-aura-breathe 5s ease-in-out infinite',
              zIndex: 0,
            }}
          />

          <svg
            viewBox={`-10 -10 ${GRID_SPAN * 3 + 72 + 20} ${GRID_SPAN + 20}`}
            style={{
              position: 'relative',
              zIndex: 1,
              width: '100%',
              height: 'auto',
              overflow: 'visible',
              display: 'block',
            }}
            aria-label="404"
          >
            <defs>
              <linearGradient id="tr-404-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#a5f3fc" />
                <stop offset="45%" stopColor="#38bdf8" />
                <stop offset="78%" stopColor="#818cf8" />
                <stop offset="100%" stopColor="#c084fc" />
              </linearGradient>
              <filter id="tr-404-glow" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="6" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Delicate twinkling background stars */}
            {STARS.map((s, idx) => (
              <circle
                key={`star-${idx}`}
                cx={s.x}
                cy={s.y}
                r={s.r}
                fill="#bae6fd"
                style={{
                  transformOrigin: `${s.x}px ${s.y}px`,
                  animation: `tr-twinkle ${s.dur} ease-in-out infinite`,
                  animationDelay: s.delay,
                }}
              />
            ))}

            {DIGITS.map((digit, dIdx) => {
              const offsetX = dIdx * (GRID_SPAN + 36);
              const isActive = drawnCount >= dIdx + 1;
              const len = pathLengthApprox(digit.path);
              const pathD = buildRoundedPath(digit.path, 22);

              return (
                <g key={digit.id} transform={`translate(${offsetX}, 0)`}>
                  {/* Wide Soft Ambient Bloom */}
                  <path
                    d={pathD}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth={28}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={isActive ? 0.22 : 0}
                    strokeDasharray={len}
                    strokeDashoffset={isActive ? 0 : len}
                    style={{
                      transition: `stroke-dashoffset 1.25s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.5s ease`,
                    }}
                  />

                  {/* Mid Halo */}
                  <path
                    d={pathD}
                    fill="none"
                    stroke="#818cf8"
                    strokeWidth={14}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={isActive ? 0.35 : 0}
                    strokeDasharray={len}
                    strokeDashoffset={isActive ? 0 : len}
                    style={{
                      transition: `stroke-dashoffset 1.25s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.5s ease`,
                    }}
                  />

                  {/* Crisp Luminous Core */}
                  <path
                    d={pathD}
                    fill="none"
                    stroke="url(#tr-404-grad)"
                    strokeWidth={8}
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
            maxWidth: '520px',
            width: '100%',
            background: 'linear-gradient(180deg, rgba(15, 23, 42, 0.72) 0%, rgba(10, 15, 32, 0.84) 100%)',
            border: '1px solid rgba(148, 163, 184, 0.16)',
            borderRadius: '24px',
            padding: '30px 28px',
            backdropFilter: 'blur(16px)',
            boxShadow: '0 24px 60px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
          }}
        >
          <h1
            style={{
              fontSize: 'clamp(26px, 4.5vw, 36px)',
              fontWeight: 700,
              lineHeight: 1.18,
              marginBottom: '10px',
              background: 'linear-gradient(135deg, #ffffff 0%, #bae6fd 55%, #c4b5fd 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}
          >
            This node isn&apos;t on the map.
          </h1>

          <p
            style={{
              fontSize: '14px',
              color: 'var(--text-secondary)',
              lineHeight: 1.65,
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
                color: '#7dd3fc',
                background: 'rgba(56, 189, 248, 0.07)',
                border: '1px solid rgba(56, 189, 248, 0.18)',
                borderRadius: '10px',
                padding: '6px 14px',
                marginBottom: '24px',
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
                padding: '11px 24px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                color: '#ffffff',
                textDecoration: 'none',
                fontSize: '13px',
                fontWeight: 600,
                boxShadow: '0 8px 24px rgba(99, 102, 241, 0.35)',
              }}
            >
              Back to Home
            </a>
            <a
              href="/docs"
              className="tr-404-btn-secondary"
              style={{
                display: 'inline-block',
                padding: '11px 24px',
                borderRadius: '10px',
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(148, 163, 184, 0.22)',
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
