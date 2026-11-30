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
  [1.2, 0.35],
  [2.8, 0.35],
  [3.65, 1.2],
  [3.65, 2.8],
  [2.8, 3.65],
  [1.2, 3.65],
  [0.35, 2.8],
  [0.35, 1.2],
  [1.2, 0.35],
];

const DIGITS: { id: string; path: Point[]; delayMs: number }[] = [
  { id: 'd1', path: DIGIT_4, delayMs: 0 },
  { id: 'd2', path: DIGIT_0, delayMs: 850 },
  { id: 'd3', path: DIGIT_4, delayMs: 1850 },
];

const STARS: { x: number; y: number; r: number; delay: string; dur: string }[] = [
  { x: 24, y: 18, r: 1.4, delay: '0s', dur: '3.6s' },
  { x: 145, y: 8, r: 1.0, delay: '1.1s', dur: '4.2s' },
  { x: 258, y: 158, r: 1.6, delay: '0.5s', dur: '3.8s' },
  { x: 365, y: 14, r: 1.1, delay: '1.7s', dur: '4.5s' },
  { x: 472, y: 150, r: 1.4, delay: '0.8s', dur: '3.4s' },
  { x: 535, y: 26, r: 1.7, delay: '1.4s', dur: '4.0s' },
  { x: 12, y: 144, r: 1.2, delay: '2.0s', dur: '3.9s' },
  { x: 312, y: 168, r: 1.0, delay: '0.3s', dur: '4.4s' },
  { x: 96, y: 156, r: 1.2, delay: '1.2s', dur: '3.7s' },
  { x: 430, y: 12, r: 1.3, delay: '0.7s', dur: '4.1s' },
  { x: -24, y: 68, r: 1.1, delay: '0.9s', dur: '4.3s' },
  { x: 576, y: 92, r: 1.3, delay: '1.6s', dur: '3.5s' },
];

const SPARKLE_GLINTS: { x: number; y: number; scale: number; color: string; delay: string; dur: string }[] = [
  { x: -12, y: 22, scale: 1.1, color: '#a5f3fc', delay: '0.2s', dur: '3.8s' },
  { x: 196, y: -12, scale: 0.9, color: '#e9d5ff', delay: '1.3s', dur: '4.4s' },
  { x: 382, y: 174, scale: 1.15, color: '#7dd3fc', delay: '0.7s', dur: '4.0s' },
  { x: 560, y: 16, scale: 1.0, color: '#f0abfc', delay: '1.9s', dur: '3.6s' },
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
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const [spotlight, setSpotlight] = useState({ x: 50, y: 40 });
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  useEffect(() => {
    setDrawnCount(0);
    const timers = DIGITS.map((d, idx) =>
      window.setTimeout(() => {
        setDrawnCount((prev) => Math.max(prev, idx + 1));
      }, d.delayMs + 50)
    );
    return () => timers.forEach((t) => clearTimeout(t));
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const { innerWidth, innerHeight } = window;
    const w = innerWidth || 1;
    const h = innerHeight || 1;
    const nx = e.clientX / w - 0.5;
    const ny = e.clientY / h - 0.5;
    setParallax({ x: nx * 16, y: ny * 12 });
    setSpotlight({ x: (e.clientX / w) * 100, y: (e.clientY / h) * 100 });
    setTilt({ rx: -ny * 4.5, ry: nx * 5.5 });
  };

  return (
    <>
      <style>{`
        @keyframes tr-float-soft {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-8px); }
        }
        @keyframes tr-twinkle {
          0%, 100% { opacity: 0.2; transform: scale(0.85); }
          50% { opacity: 0.95; transform: scale(1.35); }
        }
        @keyframes tr-glint {
          0%, 100% { opacity: 0.25; transform: scale(0.7) rotate(0deg); }
          50% { opacity: 1; transform: scale(1.2) rotate(12deg); }
        }
        @keyframes tr-aura-breathe {
          0%, 100% { opacity: 0.72; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.08); }
        }
        @keyframes tr-nebula-drift {
          0%, 100% { transform: translate3d(-2%, -1%, 0) scale(1); }
          50% { transform: translate3d(2%, 2%, 0) scale(1.06); }
        }
        @keyframes tr-orbit-spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes tr-fade-up {
          from { opacity: 0; transform: translateY(14px); }
          to { opacity: 1; transform: translateY(0px); }
        }
        @keyframes tr-shooting-star {
          0% { transform: translate3d(-120px, -60px, 0) rotate(24deg); opacity: 0; }
          8% { opacity: 0.92; }
          26% { transform: translate3d(440px, 190px, 0) rotate(24deg); opacity: 0; }
          100% { transform: translate3d(440px, 190px, 0) rotate(24deg); opacity: 0; }
        }
        .tr-404-btn-primary {
          transition: transform 0.2s ease, box-shadow 0.2s ease, filter 0.2s ease;
        }
        .tr-404-btn-primary:hover {
          transform: translateY(-2px);
          filter: brightness(1.1);
          box-shadow: 0 14px 36px rgba(99, 102, 241, 0.58);
        }
        .tr-404-btn-secondary {
          transition: transform 0.2s ease, border-color 0.2s ease, color 0.2s ease, background 0.2s ease;
        }
        .tr-404-btn-secondary:hover {
          transform: translateY(-2px);
          border-color: rgba(56, 189, 248, 0.55);
          background: rgba(56, 189, 248, 0.1);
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
        onMouseMove={handleMouseMove}
        style={{
          minHeight: 'calc(100vh - 120px)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '32px 20px 64px',
          textAlign: 'center',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* Drifting cosmic nebula backdrop */}
        <div
          style={{
            position: 'fixed',
            inset: '-15%',
            background:
              'radial-gradient(600px circle at 25% 28%, rgba(56, 189, 248, 0.08), transparent 60%), radial-gradient(650px circle at 75% 70%, rgba(168, 85, 247, 0.08), transparent 60%)',
            pointerEvents: 'none',
            animation: 'tr-nebula-drift 16s ease-in-out infinite',
            zIndex: 0,
          }}
        />

        {/* Interactive soft cursor spotlight */}
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: `radial-gradient(500px circle at ${spotlight.x}% ${spotlight.y}%, rgba(56, 189, 248, 0.085), transparent 65%)`,
            pointerEvents: 'none',
            zIndex: 0,
          }}
        />

        {/* Occasional delicate shooting stars */}
        <div
          style={{
            position: 'absolute',
            top: '12%',
            left: '8%',
            width: '140px',
            height: '2px',
            background: 'linear-gradient(90deg, transparent, rgba(186, 230, 253, 0.9), #ffffff)',
            borderRadius: '999px',
            filter: 'drop-shadow(0 0 6px #38bdf8)',
            pointerEvents: 'none',
            animation: 'tr-shooting-star 7s ease-in-out infinite',
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: '26%',
            left: '50%',
            width: '100px',
            height: '1.5px',
            background: 'linear-gradient(90deg, transparent, rgba(216, 180, 254, 0.85), #ffffff)',
            borderRadius: '999px',
            filter: 'drop-shadow(0 0 6px #a855f7)',
            pointerEvents: 'none',
            animation: 'tr-shooting-star 9.5s ease-in-out 3.2s infinite',
          }}
        />

        {/* Status Pill */}
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            fontFamily: 'var(--font-mono)',
            fontSize: '11px',
            fontWeight: 600,
            letterSpacing: '0.14em',
            color: '#a5f3fc',
            background: 'rgba(56, 189, 248, 0.08)',
            border: '1px solid rgba(56, 189, 248, 0.25)',
            borderRadius: '999px',
            padding: '5px 15px',
            marginBottom: '26px',
            backdropFilter: 'blur(8px)',
            boxShadow: '0 0 24px rgba(56, 189, 248, 0.12)',
            animation: 'tr-fade-up 0.6s ease-out both',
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
            zIndex: 1,
            width: 'min(100%, 660px)',
            marginBottom: '36px',
            userSelect: 'none',
            animation: 'tr-float-soft 6s ease-in-out infinite',
          }}
        >
          {/* Multi-layer aurora aura with subtle mouse parallax */}
          <div
            style={{
              position: 'absolute',
              inset: '-36px -44px',
              background:
                'radial-gradient(ellipse at 28% 48%, rgba(56, 189, 248, 0.28), transparent 54%), radial-gradient(ellipse at 72% 52%, rgba(168, 85, 247, 0.26), transparent 54%)',
              filter: 'blur(32px)',
              pointerEvents: 'none',
              transform: `translate3d(${parallax.x * 0.65}px, ${parallax.y * 0.65}px, 0)`,
              transition: 'transform 0.25s ease-out',
              animation: 'tr-aura-breathe 5.5s ease-in-out infinite',
              zIndex: 0,
            }}
          />

          <svg
            viewBox={`-16 -16 ${GRID_SPAN * 3 + 72 + 32} ${GRID_SPAN + 32}`}
            style={{
              position: 'relative',
              zIndex: 1,
              width: '100%',
              height: 'auto',
              overflow: 'visible',
              display: 'block',
              transform: `translate3d(${parallax.x * -0.35}px, ${parallax.y * -0.35}px, 0)`,
              transition: 'transform 0.25s ease-out',
            }}
            aria-label="404"
          >
            <defs>
              <linearGradient id="tr-404-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#f0f9ff" />
                <stop offset="30%" stopColor="#38bdf8" />
                <stop offset="68%" stopColor="#818cf8" />
                <stop offset="100%" stopColor="#e879f9" />
              </linearGradient>
              <filter id="tr-404-glow" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="6.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Tilted 3D astrolabe orbital rings */}
            <g
              transform={`translate(${(GRID_SPAN * 3 + 72) / 2}, ${GRID_SPAN / 2})`}
              opacity={0.28}
            >
              <g transform="rotate(-14)">
                <ellipse
                  rx={258}
                  ry={98}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth={0.9}
                  strokeDasharray="4 8"
                  style={{
                    transformOrigin: '0px 0px',
                    animation: 'tr-orbit-spin 65s linear infinite',
                  }}
                />
              </g>
              <g transform="rotate(14)">
                <ellipse
                  rx={208}
                  ry={72}
                  fill="none"
                  stroke="#a855f7"
                  strokeWidth={0.85}
                  strokeDasharray="2 10"
                  style={{
                    transformOrigin: '0px 0px',
                    animation: 'tr-orbit-spin 48s linear infinite reverse',
                  }}
                />
              </g>
            </g>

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

            {/* Four-point diamond star glints */}
            {SPARKLE_GLINTS.map((g, idx) => (
              <g
                key={`glint-${idx}`}
                transform={`translate(${g.x}, ${g.y}) scale(${g.scale})`}
              >
                <path
                  d="M 0 -6 Q 0 0 6 0 Q 0 0 0 6 Q 0 0 -6 0 Q 0 0 0 -6 Z"
                  fill={g.color}
                  style={{
                    transformOrigin: '0px 0px',
                    animation: `tr-glint ${g.dur} ease-in-out infinite`,
                    animationDelay: g.delay,
                  }}
                />
              </g>
            ))}

            {DIGITS.map((digit, dIdx) => {
              const offsetX = dIdx * (GRID_SPAN + 36);
              const isActive = drawnCount >= dIdx + 1;
              const len = pathLengthApprox(digit.path);
              const pathD = buildRoundedPath(digit.path, 22);
              const motionDur = `${4.5 + dIdx * 0.7}s`;

              return (
                <g key={digit.id} transform={`translate(${offsetX}, 0)`}>
                  {/* Wide Soft Ambient Bloom */}
                  <path
                    d={pathD}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth={32}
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
                    strokeWidth={15}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={isActive ? 0.38 : 0}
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
                    strokeWidth={8.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    filter="url(#tr-404-glow)"
                    strokeDasharray={len}
                    strokeDashoffset={isActive ? 0 : len}
                    style={{
                      transition: `stroke-dashoffset 1.25s cubic-bezier(0.22, 1, 0.36, 1)`,
                    }}
                  />

                  {/* Double-layered luminous comet spark gliding along each digit */}
                  {isActive && (
                    <>
                      <circle r={9} fill="#38bdf8" opacity={0.35}>
                        <animateMotion
                          dur={motionDur}
                          repeatCount="indefinite"
                          path={pathD}
                        />
                      </circle>
                      <circle r={4} fill="#ffffff" filter="url(#tr-404-glow)" opacity={0.95}>
                        <animateMotion
                          dur={motionDur}
                          repeatCount="indefinite"
                          path={pathD}
                        />
                      </circle>
                    </>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Gradient-sheen Glass Card with subtle 3D tilt */}
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            maxWidth: '520px',
            width: '100%',
            padding: '1px',
            borderRadius: '25px',
            background:
              'linear-gradient(135deg, rgba(56, 189, 248, 0.36) 0%, rgba(148, 163, 184, 0.14) 45%, rgba(192, 132, 252, 0.32) 100%)',
            boxShadow: '0 26px 68px rgba(0, 0, 0, 0.52)',
            transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
            transition: 'transform 0.22s ease-out',
            animation: 'tr-fade-up 0.75s ease-out 0.15s both',
          }}
        >
          <div
            style={{
              background:
                'linear-gradient(180deg, rgba(13, 19, 38, 0.9) 0%, rgba(8, 12, 26, 0.96) 100%)',
              borderRadius: '24px',
              padding: '32px 28px',
              backdropFilter: 'blur(20px)',
              boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.08)',
            }}
          >
            <h1
              style={{
                fontSize: 'clamp(26px, 4.5vw, 36px)',
                fontWeight: 700,
                lineHeight: 1.18,
                marginBottom: '10px',
                background: 'linear-gradient(135deg, #ffffff 0%, #bae6fd 52%, #e9d5ff 100%)',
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
                  border: '1px solid rgba(56, 189, 248, 0.2)',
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
                  boxShadow: '0 8px 24px rgba(99, 102, 241, 0.38)',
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
        </div>
      </main>
    </>
  );
};
