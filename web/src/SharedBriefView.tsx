import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { NotFoundView } from './NotFoundView';

const ArchitectureDiagram = lazy(() =>
  import('./ArchitectureDiagram').then((m) => ({ default: m.ArchitectureDiagram }))
);

interface BriefTopic {
  name: string;
  confidence?: number | null;
}

interface BriefResource {
  title: string;
  url: string;
}

interface BriefResourceAnalysis {
  resource_name: string;
  relevance: string;
  reason: string;
}

interface BriefGraphNode {
  id: string;
  label: string;
  node_type: string;
  description?: string;
}

interface BriefGraphEdge {
  source: string;
  target: string;
  relationship_type: string;
}

interface BriefActivity {
  event_type: string;
  title?: string;
  url?: string;
  timestamp: string;
}

interface PublicBriefResponse {
  requires_passcode?: boolean;
  title: string;
  view_count: number;
  max_views?: number | null;
  created_at: string;
  updated_at?: string;
  expires_at?: string | null;
  payload: {
    task_name: string;
    task_created_at?: string;
    summary?: string;
    topics?: BriefTopic[];
    resources?: BriefResource[];
    resource_analysis?: BriefResourceAnalysis[];
    suggested_next_steps?: string[];
    graph?: {
      nodes: BriefGraphNode[];
      edges: BriefGraphEdge[];
    } | null;
    activities?: BriefActivity[];
  };
}

interface SharedBriefViewProps {
  token: string;
}

const safeHttpUrl = (url?: string): string => {
  if (!url) return '';
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    // ignore invalid URLs
  }
  return '';
};

const sanitizeMermaidLabel = (text: string): string => {
  return String(text || 'Node')
    .replace(/["`<>[\]{}()#;]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48);
};

export const SharedBriefView: React.FC<SharedBriefViewProps> = ({ token }) => {
  const [brief, setBrief] = useState<PublicBriefResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedMd, setCopiedMd] = useState(false);
  const [requiresPasscode, setRequiresPasscode] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      setRequiresPasscode(false);
      try {
        const apiBase = (import.meta as any).env?.VITE_API_BASE_URL || '';
        const res = await fetch(`${apiBase}/api/public/briefs/${encodeURIComponent(token)}`);
        if (!res.ok) {
          if (res.status === 404) {
            throw new Error('This research brief link is invalid, expired, or has been revoked.');
          }
          if (res.status === 429) {
            throw new Error('Too many requests. Please wait a moment and try again.');
          }
          throw new Error('Failed to load shared research brief.');
        }
        const data: PublicBriefResponse = await res.json();
        if (!cancelled) {
          if (data.requires_passcode) {
            setRequiresPasscode(true);
          } else {
            setBrief(data);
          }
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || 'Unable to load research brief.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcode.trim()) return;
    setUnlocking(true);
    setUnlockError(null);
    try {
      const apiBase = (import.meta as any).env?.VITE_API_BASE_URL || '';
      const res = await fetch(`${apiBase}/api/public/briefs/${encodeURIComponent(token)}/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcode.trim() }),
      });
      if (!res.ok) {
        if (res.status === 403) throw new Error('Incorrect passcode.');
        if (res.status === 429) throw new Error('Too many attempts. Please wait a minute.');
        if (res.status === 404) throw new Error('This research brief has expired or been revoked.');
        throw new Error('Failed to unlock research brief.');
      }
      const data: PublicBriefResponse = await res.json();
      setBrief(data);
      setRequiresPasscode(false);
      setPasscode('');
    } catch (err: any) {
      setUnlockError(err?.message || 'Unable to unlock.');
    } finally {
      setUnlocking(false);
    }
  };

  const mermaidChart = useMemo(() => {
    const graph = brief?.payload?.graph;
    if (!graph || !graph.nodes || graph.nodes.length === 0) return '';

    const idMap = new Map<string, string>();
    const lines: string[] = ['flowchart LR'];

    graph.nodes.forEach((node, idx) => {
      const safeId = `n${idx}`;
      idMap.set(node.id, safeId);
      const label = sanitizeMermaidLabel(node.label);
      lines.push(`  ${safeId}["${label}"]`);
    });

    (graph.edges || []).forEach((edge) => {
      const src = idMap.get(edge.source);
      const tgt = idMap.get(edge.target);
      if (!src || !tgt || src === tgt) return;
      const rel = sanitizeMermaidLabel(edge.relationship_type || 'related');
      lines.push(`  ${src} -->|"${rel}"| ${tgt}`);
    });

    return lines.join('\n');
  }, [brief]);

  if (loading) {
    return (
      <div className="container" style={{ padding: '80px 20px', maxWidth: '880px', margin: '0 auto', textAlign: 'center' }}>
        <div className="ambient-glow" />
        <p style={{ color: 'var(--text-secondary)', fontSize: '15px' }}>Loading shared research brief...</p>
      </div>
    );
  }

  if (requiresPasscode) {
    return (
      <>
        <div className="ambient-glow" />
        <header className="navbar">
          <div className="container nav-content">
            <a href="/" className="logo" style={{ textDecoration: 'none', color: 'inherit' }}>
              TaskRebuild
            </a>
            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              Protected Research Brief
            </span>
          </div>
        </header>

        <main
          className="container"
          style={{
            minHeight: 'calc(100vh - 140px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '40px 20px',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '420px',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '16px',
              padding: '32px 28px',
              boxShadow: '0 20px 50px rgba(0, 0, 0, 0.45)',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                width: '48px',
                height: '48px',
                margin: '0 auto 16px',
                borderRadius: '12px',
                background: 'rgba(99, 102, 241, 0.14)',
                border: '1px solid rgba(99, 102, 241, 0.35)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '22px',
              }}
              aria-hidden="true"
            >
              🔒
            </div>

            <h2 style={{ marginBottom: '8px', color: 'var(--text-primary)', fontSize: '20px', fontWeight: 700 }}>
              Protected Research Brief
            </h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '22px', fontSize: '13px', lineHeight: 1.5 }}>
              The author locked this brief with an access passcode. Enter it below to continue.
            </p>

            <form onSubmit={handleUnlock} style={{ display: 'flex', flexDirection: 'column', gap: '12px', textAlign: 'left' }}>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input
                  type={showPasscode ? 'text' : 'password'}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter access passcode..."
                  aria-label="Access passcode"
                  autoFocus
                  style={{
                    width: '100%',
                    padding: '11px 56px 11px 14px',
                    borderRadius: '10px',
                    border: `1px solid ${unlockError ? 'rgba(244, 63, 94, 0.6)' : 'var(--border-color)'}`,
                    background: 'var(--bg-primary)',
                    color: 'var(--text-primary)',
                    fontSize: '14px',
                    outline: 'none',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((prev) => !prev)}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-secondary)',
                    fontSize: '11px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    padding: '4px 6px',
                  }}
                >
                  {showPasscode ? 'Hide' : 'Show'}
                </button>
              </div>

              {unlockError && (
                <div
                  role="alert"
                  style={{
                    padding: '8px 12px',
                    borderRadius: '8px',
                    background: 'rgba(244, 63, 94, 0.12)',
                    border: '1px solid rgba(244, 63, 94, 0.35)',
                    color: '#fda4af',
                    fontSize: '12px',
                  }}
                >
                  {unlockError}
                </div>
              )}

              <button
                type="submit"
                disabled={unlocking || !passcode.trim()}
                style={{
                  width: '100%',
                  padding: '11px 16px',
                  borderRadius: '10px',
                  border: 'none',
                  background: unlocking || !passcode.trim() ? 'rgba(99, 102, 241, 0.45)' : 'var(--accent-indigo)',
                  color: '#ffffff',
                  fontSize: '14px',
                  fontWeight: 600,
                  cursor: unlocking || !passcode.trim() ? 'not-allowed' : 'pointer',
                }}
              >
                {unlocking ? 'Unlocking...' : 'Unlock Brief'}
              </button>
            </form>
          </div>

          <a
            href="/"
            style={{
              marginTop: '18px',
              fontSize: '12px',
              color: 'var(--text-muted)',
              textDecoration: 'none',
            }}
          >
            ← Back to TaskRebuild
          </a>
        </main>
      </>
    );
  }

  if (error || !brief) {
    return <NotFoundView />;
  }

  const { payload } = brief;
  const formattedDate = new Date(brief.updated_at || brief.created_at).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const formattedExpiry = brief.expires_at
    ? new Date(brief.expires_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
    : null;

  const handleCopyMarkdown = async () => {
    const lines: string[] = [`# ${payload.task_name || brief.title}`, ''];
    if (payload.summary) {
      lines.push('## Executive Summary', '', payload.summary, '');
    }
    if (payload.resources && payload.resources.length > 0) {
      lines.push(`## Curated Resources (${payload.resources.length})`, '');
      payload.resources.forEach((r, i) => {
        const href = safeHttpUrl(r.url);
        lines.push(`${i + 1}. [${r.title || 'Untitled Resource'}](${href || r.url})`);
      });
      lines.push('');
    }
    if (payload.suggested_next_steps && payload.suggested_next_steps.length > 0) {
      lines.push('## Recommended Next Steps', '');
      payload.suggested_next_steps.forEach((s) => lines.push(`- [ ] ${s}`));
      lines.push('');
    }
    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <>
      <div className="ambient-glow" />
      <header className="navbar">
        <div className="container nav-content">
          <a href="/" className="logo" style={{ textDecoration: 'none', color: 'inherit' }}>
            TaskRebuild
          </a>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12px', color: 'var(--text-muted)' }}>
            <span>Read-Only Research Brief</span>
            <span>•</span>
            <span>
              {brief.view_count}{brief.max_views ? ` / ${brief.max_views}` : ''} views
            </span>
            {brief.max_views && brief.view_count >= brief.max_views && (
              <span style={{ color: '#f59e0b', fontWeight: 600 }}>
                (Final view — link closed)
              </span>
            )}
            <button
              onClick={handleCopyMarkdown}
              style={{
                padding: '4px 10px',
                fontSize: '11px',
                borderRadius: '6px',
                border: '1px solid var(--border-color)',
                background: copiedMd ? 'var(--accent-emerald)' : 'var(--bg-card)',
                color: copiedMd ? '#ffffff' : 'var(--text-primary)',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              {copiedMd ? '✓ Copied MD' : 'Copy Markdown'}
            </button>
            <button
              onClick={() => window.print()}
              style={{
                padding: '4px 10px',
                fontSize: '11px',
                borderRadius: '6px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-card)',
                color: 'var(--text-primary)',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              Print / PDF
            </button>
          </div>
        </div>
      </header>

      <main className="container" style={{ maxWidth: '880px', margin: '0 auto', padding: '36px 20px 80px' }}>
        {/* Title & Metadata */}
        <div style={{ marginBottom: '28px', borderBottom: '1px solid var(--border-color)', paddingBottom: '20px' }}>
          <div style={{ fontSize: '12px', color: 'var(--accent-cyan)', fontWeight: 600, marginBottom: '8px' }}>
            PUBLISHED SNAPSHOT · {formattedDate}
            {formattedExpiry && <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}> · Expires {formattedExpiry}</span>}
          </div>
          <h1 style={{ fontSize: '30px', lineHeight: 1.25, marginBottom: '14px', color: 'var(--text-primary)' }}>
            {payload.task_name || brief.title}
          </h1>

          {payload.topics && payload.topics.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {payload.topics.map((topic, i) => (
                <span
                  key={i}
                  style={{
                    fontSize: '12px',
                    padding: '4px 10px',
                    borderRadius: '999px',
                    background: 'rgba(99, 102, 241, 0.14)',
                    border: '1px solid rgba(99, 102, 241, 0.35)',
                    color: '#c7d2fe',
                  }}
                >
                  #{topic.name}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Executive Summary */}
        {payload.summary && (
          <section style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '20px', marginBottom: '20px' }}>
            <h2 style={{ fontSize: '16px', marginBottom: '10px', color: 'var(--accent-cyan)' }}>Executive Summary</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '14px', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>
              {payload.summary}
            </p>
          </section>
        )}

        {/* Curated Resources */}
        <section style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '20px', marginBottom: '20px' }}>
          <h2 style={{ fontSize: '16px', marginBottom: '12px', color: 'var(--text-primary)' }}>
            Curated Resources ({payload.resources?.length || 0})
          </h2>
          {!payload.resources || payload.resources.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>No resources included in this brief.</p>
          ) : (
            <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {payload.resources.map((res, idx) => {
                const safeHref = safeHttpUrl(res.url);
                return (
                  <li key={idx} style={{ padding: '10px 12px', borderRadius: '8px', background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-color)' }}>
                    <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '2px' }}>
                      {idx + 1}. {res.title || 'Untitled Resource'}
                    </div>
                    {safeHref ? (
                      <a
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ fontSize: '12px', color: 'var(--accent-cyan)', wordBreak: 'break-all' }}
                      >
                        {safeHref}
                      </a>
                    ) : (
                      <span style={{ fontSize: '12px', color: 'var(--text-muted)', wordBreak: 'break-all' }}>
                        {res.url}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Resource Insights */}
        {payload.resource_analysis && payload.resource_analysis.length > 0 && (
          <section style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '20px', marginBottom: '20px' }}>
            <h2 style={{ fontSize: '16px', marginBottom: '12px', color: 'var(--text-primary)' }}>Resource Insights</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {payload.resource_analysis.map((ra, idx) => (
                <div key={idx} style={{ paddingLeft: '12px', borderLeft: '3px solid var(--accent-indigo)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                    <strong style={{ fontSize: '13px', color: 'var(--text-primary)' }}>{ra.resource_name}</strong>
                    <span style={{ fontSize: '11px', color: 'var(--accent-emerald)', fontWeight: 600 }}>
                      {ra.relevance}
                    </span>
                  </div>
                  {ra.reason && <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>{ra.reason}</p>}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Suggested Next Steps */}
        {payload.suggested_next_steps && payload.suggested_next_steps.length > 0 && (
          <section style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '20px', marginBottom: '20px' }}>
            <h2 style={{ fontSize: '16px', marginBottom: '12px', color: 'var(--text-primary)' }}>Recommended Next Steps</h2>
            <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {payload.suggested_next_steps.map((step, idx) => (
                <li key={idx} style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'flex', gap: '8px' }}>
                  <span style={{ color: 'var(--accent-emerald)' }}>☐</span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Knowledge Graph */}
        {mermaidChart && (
          <section style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '20px', marginBottom: '20px' }}>
            <h2 style={{ fontSize: '16px', marginBottom: '12px', color: 'var(--text-primary)' }}>
              Knowledge Graph ({payload.graph?.nodes.length || 0} nodes)
            </h2>
            <Suspense fallback={<p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>Rendering graph...</p>}>
              <ArchitectureDiagram chartDefinition={mermaidChart} />
            </Suspense>
          </section>
        )}

        {/* Optional Activity Timeline */}
        {payload.activities && payload.activities.length > 0 && (
          <section style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '20px', marginBottom: '20px' }}>
            <h2 style={{ fontSize: '16px', marginBottom: '12px', color: 'var(--text-primary)' }}>
              Activity Timeline ({payload.activities.length} events)
            </h2>
            <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {payload.activities.map((act, idx) => (
                <li key={idx} style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between', gap: '12px', borderBottom: '1px solid var(--border-color)', paddingBottom: '6px' }}>
                  <span>
                    <strong style={{ color: 'var(--accent-cyan)', marginRight: '6px' }}>[{act.event_type}]</strong>
                    {act.title || act.url || 'Browser event'}
                  </span>
                  <span style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                    {act.timestamp ? new Date(act.timestamp).toLocaleString() : ''}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </>
  );
};
