import React, { useState, useEffect } from 'react';
import { createShareBrief, getShareBriefStatus, revokeShareBrief, getApiBaseUrl } from '../../lib/api';

interface ExportModalProps {
  task: any;
  resources: any[];
  activities: any[];
  aiAnalysis: any;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  task,
  resources,
  activities,
  aiAnalysis,
  onClose,
}) => {
  const [format, setFormat] = useState<'markdown' | 'json' | 'obsidian' | 'share'>('markdown');
  const [copied, setCopied] = useState(false);

  // Shareable Brief state
  const [shareLoading, setShareLoading] = useState(false);
  const [shareError, setShareError] = useState('');
  const [shareData, setShareData] = useState<any>(null);
  const [includeGraph, setIncludeGraph] = useState(true);
  const [includeActivity, setIncludeActivity] = useState(false);
  const [expiresInDays, setExpiresInDays] = useState<string>('');
  const [maxViews, setMaxViews] = useState<string>('');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [clearPasscode, setClearPasscode] = useState(false);
  const [shareLinkCopied, setShareLinkCopied] = useState(false);

  useEffect(() => {
    if (format !== 'share' || !task?.id) return;
    let cancelled = false;
    const loadStatus = async () => {
      setShareLoading(true);
      setShareError('');
      try {
        const res = await getShareBriefStatus(task.id);
        if (!cancelled) {
          if (res?.is_active) {
            setShareData(res);
            if (typeof res.include_graph === 'boolean') setIncludeGraph(res.include_graph);
            if (typeof res.include_activity === 'boolean') setIncludeActivity(res.include_activity);
            setMaxViews(res.max_views ? String(res.max_views) : '');
          } else {
            setShareData(null);
          }
        }
      } catch (e: any) {
        if (!cancelled) setShareError(e?.message || 'Failed to check share status.');
      } finally {
        if (!cancelled) setShareLoading(false);
      }
    };
    loadStatus();
    return () => {
      cancelled = true;
    };
  }, [format, task?.id]);

  const handlePublishShare = async () => {
    if (!task?.id) return;
    setShareLoading(true);
    setShareError('');
    try {
      const parsedDays = expiresInDays ? parseInt(expiresInDays, 10) : null;
      const parsedMaxViews = maxViews ? parseInt(maxViews, 10) : null;
      const res = await createShareBrief(task.id, {
        include_graph: includeGraph,
        include_activity: includeActivity,
        expires_in_days: parsedDays,
        passcode: passcodeInput.trim() || null,
        clear_passcode: clearPasscode,
        max_views: parsedMaxViews,
      });
      setShareData(res);
      setPasscodeInput('');
      setClearPasscode(false);
    } catch (e: any) {
      setShareError(e?.message || 'Failed to publish research brief.');
    } finally {
      setShareLoading(false);
    }
  };

  const handleRevokeShare = async () => {
    if (!task?.id) return;
    setShareLoading(true);
    setShareError('');
    try {
      await revokeShareBrief(task.id);
      setShareData(null);
    } catch (e: any) {
      setShareError(e?.message || 'Failed to revoke share link.');
    } finally {
      setShareLoading(false);
    }
  };

  const getPublicShareUrl = () => {
    if (!shareData?.share_token) return '';
    return shareData.share_url || `${getApiBaseUrl()}/brief/${shareData.share_token}`;
  };

  const handleCopyShareUrl = async () => {
    const url = getPublicShareUrl();
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const el = document.createElement('textarea');
      el.value = url;
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setShareLinkCopied(true);
    setTimeout(() => setShareLinkCopied(false), 2000);
  };

  const generateMarkdown = (isObsidian = false) => {
    const createdDate = new Date(task.created_at || Date.now()).toISOString().split('T')[0];
    const tags = (aiAnalysis?.result?.topics || []).map((t: any) => `#${String(t.name || t).replace(/\s+/g, '-')}`).join(' ');

    let doc = '';

    if (isObsidian) {
      // Serialize title safely in YAML frontmatter to escape quotes, backslashes, and newlines
      const safeTitle = JSON.stringify(task.name || 'Untitled Task');
      doc += `---\ntitle: ${safeTitle}\ndate: ${createdDate}\ntype: research-brief\nsource: TaskRebuild\n---\n\n`;
    }

    doc += `# ${task.name}\n\n`;
    doc += `> **Captured with TaskRebuild** — ${createdDate}\n\n`;

    if (tags) {
      doc += `**Topics:** ${tags}\n\n`;
    }

    // AI Executive Summary
    if (aiAnalysis?.result?.task_summary) {
      doc += `## Executive Summary\n\n${aiAnalysis.result.task_summary}\n\n`;
    }

    // Topics & Concepts
    if (aiAnalysis?.result?.topics && aiAnalysis.result.topics.length > 0) {
      doc += `## Extracted Topics\n\n`;
      aiAnalysis.result.topics.forEach((topic: any) => {
        const name = topic.name || topic;
        const confidence = topic.confidence ? ` *(Confidence: ${Math.round(topic.confidence * 100)}%)*` : '';
        doc += `- ${isObsidian ? `[[${name}]]` : `**${name}**`}${confidence}\n`;
      });
      doc += '\n';
    }

    // Curated Resources
    doc += `## Curated Resources (${resources.length})\n\n`;
    if (resources.length === 0) {
      doc += `*No web resources saved for this task.*\n\n`;
    } else {
      resources.forEach((r, idx) => {
        const title = r.title || 'Untitled Resource';
        doc += `${idx + 1}. [${title}](${r.url})\n`;
      });
      doc += '\n';
    }

    // Resource Analysis
    if (aiAnalysis?.result?.resource_analysis && aiAnalysis.result.resource_analysis.length > 0) {
      doc += `## Resource Insights & Relevance\n\n`;
      aiAnalysis.result.resource_analysis.forEach((ra: any) => {
        const res = resources.find((x) => x.id === ra.resource_id);
        const name = res ? res.title || res.url : ra.resource_id;
        doc += `### ${name}\n`;
        doc += `- **Relevance:** ${ra.relevance || 'Medium'}\n`;
        if (ra.reason) doc += `- **Key Insight:** ${ra.reason}\n`;
        doc += '\n';
      });
    }

    // Next Steps
    if (aiAnalysis?.result?.suggested_next_steps && aiAnalysis.result.suggested_next_steps.length > 0) {
      doc += `## Recommended Next Steps\n\n`;
      aiAnalysis.result.suggested_next_steps.forEach((step: string) => {
        doc += `- [ ] ${step}\n`;
      });
      doc += '\n';
    }

    // Activity Log
    if (activities.length > 0) {
      doc += `## Activity Timeline (${activities.length} events)\n\n`;
      activities.slice(0, 30).forEach((act) => {
        const dateObj = new Date(act.timestamp);
        // Format both date and time consistently in user's local timezone
        const year = dateObj.getFullYear();
        const month = String(dateObj.getMonth() + 1).padStart(2, '0');
        const day = String(dateObj.getDate()).padStart(2, '0');
        const dateStr = `${year}-${month}-${day}`;
        const timeStr = dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const eventLabel = act.event_type || 'event';
        let detail = '';
        if (act.url) {
          detail = `[${act.title || act.url}](${act.url})`;
        } else if (act.title) {
          detail = `"${act.title}"`;
        } else if (act.event_type === 'tab_closed') {
          detail = 'Tab closed';
        } else {
          detail = 'Activity recorded';
        }
        doc += `- \`${dateStr} ${timeStr}\` **${eventLabel}**: ${detail}\n`;
      });
      doc += '\n';
    }

    return doc;
  };

  const generateJSON = () => {
    return JSON.stringify(
      {
        task,
        summary: aiAnalysis?.result?.task_summary || null,
        topics: aiAnalysis?.result?.topics || [],
        suggested_next_steps: aiAnalysis?.result?.suggested_next_steps || [],
        resource_analysis: aiAnalysis?.result?.resource_analysis || [],
        resources: resources.map((r) => ({ id: r.id, title: r.title, url: r.url, created_at: r.created_at })),
        recent_activity: activities.map((a) => ({ type: a.event_type, title: a.title, url: a.url, time: a.timestamp })),
        exported_at: new Date().toISOString(),
      },
      null,
      2
    );
  };

  const getOutputText = () => {
    if (format === 'json') return generateJSON();
    if (format === 'obsidian') return generateMarkdown(true);
    return generateMarkdown(false);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(getOutputText());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const text = getOutputText();
    const extension = format === 'json' ? 'json' : 'md';
    const filename = `${task.name.replace(/[^a-z0-9_-]/gi, '_').toLowerCase()}-brief.${extension}`;
    const blob = new Blob([text], { type: format === 'json' ? 'application/json' : 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.65)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        padding: '16px',
      }}
    >
      <div
        style={{
          background: 'var(--bg-primary, #ffffff)',
          color: 'var(--text-primary, #1e293b)',
          borderRadius: '10px',
          width: '100%',
          maxWidth: '520px',
          maxHeight: '85vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.3)',
          border: '1px solid var(--border-color, #cbd5e1)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '12px 16px',
            borderBottom: '1px solid var(--border-color, #cbd5e1)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>Export Research Brief</h3>
            <p style={{ margin: 0, fontSize: '11px', color: 'var(--text-muted, #64748b)' }}>
              {task.name}
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              fontSize: '16px',
              cursor: 'pointer',
              color: 'var(--text-muted, #64748b)',
            }}
          >
            ✕
          </button>
        </div>

        {/* Format Selector */}
        <div style={{ padding: '10px 16px', background: 'var(--bg-subtle, #f8fafc)', borderBottom: '1px solid var(--border-subtle, #e2e8f0)', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {[
            { id: 'markdown', label: '📄 Markdown' },
            { id: 'obsidian', label: '🔮 Obsidian Note' },
            { id: 'json', label: '📦 JSON Data' },
            { id: 'share', label: '🔗 Share Link' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setFormat(item.id as any)}
              style={{
                padding: '4px 10px',
                fontSize: '11px',
                borderRadius: '4px',
                border: 'none',
                cursor: 'pointer',
                fontWeight: format === item.id ? 700 : 500,
                background: format === item.id ? 'var(--accent-indigo, #6366f1)' : 'transparent',
                color: format === item.id ? '#ffffff' : 'var(--text-secondary, #475569)',
              }}
            >
              {item.label}
            </button>
          ))}
        </div>

        {format === 'share' ? (
          <>
            <div style={{ padding: '14px 16px', flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary, #475569)', lineHeight: 1.45 }}>
                Publish a sanitized, read-only web snapshot of this task&apos;s research brief. Anyone with the link can view it without signing in.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '10px', background: 'var(--bg-subtle, #f8fafc)', borderRadius: '6px', border: '1px solid var(--border-subtle, #e2e8f0)' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={includeGraph}
                    onChange={(e) => setIncludeGraph(e.target.checked)}
                    disabled={shareLoading}
                  />
                  <span>Include Knowledge Graph diagram</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={includeActivity}
                    onChange={(e) => setIncludeActivity(e.target.checked)}
                    disabled={shareLoading}
                  />
                  <span>Include Activity Timeline (off by default for privacy)</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '12px' }}>
                  <span>Link Expiration</span>
                  <select
                    value={expiresInDays}
                    onChange={(e) => setExpiresInDays(e.target.value)}
                    disabled={shareLoading}
                    style={{
                      fontSize: '11px',
                      padding: '3px 8px',
                      borderRadius: '4px',
                      border: '1px solid var(--border-color, #cbd5e1)',
                      background: 'var(--bg-primary, #ffffff)',
                      color: 'var(--text-primary, #0f172a)',
                    }}
                  >
                    <option value="">Never expires</option>
                    <option value="7">7 days</option>
                    <option value="30">30 days</option>
                    <option value="90">90 days</option>
                  </select>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '12px' }}>
                  <span>Max Views</span>
                  <select
                    value={maxViews}
                    onChange={(e) => setMaxViews(e.target.value)}
                    disabled={shareLoading}
                    style={{
                      fontSize: '11px',
                      padding: '3px 8px',
                      borderRadius: '4px',
                      border: '1px solid var(--border-color, #cbd5e1)',
                      background: 'var(--bg-primary, #ffffff)',
                      color: 'var(--text-primary, #0f172a)',
                    }}
                  >
                    <option value="">Unlimited</option>
                    <option value="1">1 view (Burn after reading)</option>
                    <option value="5">5 views</option>
                    <option value="25">25 views</option>
                    <option value="100">100 views</option>
                  </select>
                </label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '12px' }}>
                    <span>Passcode {shareData?.has_passcode ? '🔒 (Active)' : '(Optional)'}</span>
                    <input
                      type="password"
                      value={passcodeInput}
                      onChange={(e) => {
                        setPasscodeInput(e.target.value);
                        if (e.target.value) setClearPasscode(false);
                      }}
                      placeholder={shareData?.has_passcode ? 'Enter new to change...' : 'Set access PIN...'}
                      disabled={shareLoading}
                      style={{
                        width: '150px',
                        fontSize: '11px',
                        padding: '4px 8px',
                        borderRadius: '4px',
                        border: '1px solid var(--border-color, #cbd5e1)',
                        background: 'var(--bg-primary, #ffffff)',
                        color: 'var(--text-primary, #0f172a)',
                      }}
                    />
                  </label>
                  {shareData?.has_passcode && !passcodeInput && (
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: 'var(--text-muted, #64748b)', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={clearPasscode}
                        onChange={(e) => setClearPasscode(e.target.checked)}
                        disabled={shareLoading}
                      />
                      <span>Remove passcode on next refresh</span>
                    </label>
                  )}
                </div>
              </div>

              {shareError && (
                <p style={{ margin: 0, fontSize: '11px', color: '#ef4444' }}>{shareError}</p>
              )}

              {shareLoading ? (
                <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted, #64748b)' }}>Syncing shareable brief...</p>
              ) : shareData?.share_token ? (
                <div style={{ padding: '12px', borderRadius: '6px', border: '1px solid var(--accent-indigo, #6366f1)', background: 'rgba(99, 102, 241, 0.06)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-indigo, #6366f1)' }}>
                      ● Live Read-Only Link
                    </span>
                    <span style={{ fontSize: '10px', color: 'var(--text-muted, #64748b)' }}>
                      {shareData.view_count ?? 0}{shareData.max_views ? ` / ${shareData.max_views}` : ''} views
                    </span>
                  </div>
                  <input
                    type="text"
                    readOnly
                    value={getPublicShareUrl()}
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                    style={{
                      width: '100%',
                      fontSize: '11px',
                      fontFamily: 'monospace',
                      padding: '6px 8px',
                      borderRadius: '4px',
                      border: '1px solid var(--border-color, #cbd5e1)',
                      background: 'var(--bg-primary, #ffffff)',
                      color: 'var(--text-primary, #0f172a)',
                      boxSizing: 'border-box',
                    }}
                  />
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <button
                      onClick={handleCopyShareUrl}
                      style={{
                        padding: '5px 10px',
                        fontSize: '11px',
                        fontWeight: 600,
                        borderRadius: '4px',
                        border: 'none',
                        cursor: 'pointer',
                        background: shareLinkCopied ? '#10b981' : 'var(--accent-indigo, #6366f1)',
                        color: '#ffffff',
                      }}
                    >
                      {shareLinkCopied ? '✓ Link Copied!' : 'Copy Link'}
                    </button>
                    <a
                      href={getPublicShareUrl()}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        padding: '5px 10px',
                        fontSize: '11px',
                        fontWeight: 600,
                        borderRadius: '4px',
                        border: '1px solid var(--border-color, #cbd5e1)',
                        textDecoration: 'none',
                        color: 'var(--text-primary, #0f172a)',
                        background: 'var(--bg-primary, #ffffff)',
                      }}
                    >
                      Open ↗
                    </a>
                    <button
                      onClick={handlePublishShare}
                      style={{
                        padding: '5px 10px',
                        fontSize: '11px',
                        borderRadius: '4px',
                        border: '1px solid var(--border-color, #cbd5e1)',
                        cursor: 'pointer',
                        background: 'transparent',
                        color: 'var(--text-secondary, #475569)',
                      }}
                    >
                      Refresh Snapshot
                    </button>
                    <button
                      onClick={handleRevokeShare}
                      style={{
                        padding: '5px 10px',
                        fontSize: '11px',
                        borderRadius: '4px',
                        border: '1px solid rgba(239, 68, 68, 0.4)',
                        cursor: 'pointer',
                        background: 'rgba(239, 68, 68, 0.08)',
                        color: '#ef4444',
                        marginLeft: 'auto',
                      }}
                    >
                      Revoke Link
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={handlePublishShare}
                  style={{
                    padding: '8px 14px',
                    fontSize: '12px',
                    fontWeight: 600,
                    borderRadius: '6px',
                    border: 'none',
                    cursor: 'pointer',
                    background: 'var(--accent-indigo, #6366f1)',
                    color: '#ffffff',
                    alignSelf: 'flex-start',
                  }}
                >
                  Publish Read-Only Link
                </button>
              )}
            </div>

            <div
              style={{
                padding: '12px 16px',
                borderTop: '1px solid var(--border-color, #cbd5e1)',
                display: 'flex',
                justifyContent: 'flex-end',
              }}
            >
              <button
                onClick={onClose}
                style={{
                  padding: '6px 12px',
                  fontSize: '12px',
                  background: 'transparent',
                  border: '1px solid var(--border-color, #cbd5e1)',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  color: 'var(--text-secondary, #475569)',
                }}
              >
                Close
              </button>
            </div>
          </>
        ) : (
          <>
        {/* Preview Code View */}
        <div style={{ padding: '12px 16px', flex: 1, overflowY: 'auto' }}>
          <textarea
            readOnly
            value={getOutputText()}
            style={{
              width: '100%',
              height: '240px',
              fontFamily: 'monospace',
              fontSize: '11px',
              lineHeight: 1.45,
              padding: '10px',
              borderRadius: '6px',
              border: '1px solid var(--border-color, #cbd5e1)',
              backgroundColor: 'var(--bg-card, #f1f5f9)',
              color: 'var(--text-primary, #0f172a)',
              resize: 'none',
              boxSizing: 'border-box',
            }}
          />
        </div>

        {/* Footer Actions */}
        <div
          style={{
            padding: '12px 16px',
            borderTop: '1px solid var(--border-color, #cbd5e1)',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '8px',
          }}
        >
          <button
            onClick={onClose}
            style={{
              padding: '6px 12px',
              fontSize: '12px',
              background: 'transparent',
              border: '1px solid var(--border-color, #cbd5e1)',
              borderRadius: '4px',
              cursor: 'pointer',
              color: 'var(--text-secondary, #475569)',
            }}
          >
            Close
          </button>
          <button
            onClick={handleCopy}
            style={{
              padding: '6px 14px',
              fontSize: '12px',
              background: copied ? 'var(--accent-emerald, #10b981)' : 'var(--bg-card, #e2e8f0)',
              color: copied ? '#ffffff' : 'var(--text-primary, #0f172a)',
              border: '1px solid var(--border-color, #cbd5e1)',
              borderRadius: '4px',
              cursor: 'pointer',
              fontWeight: 600,
            }}
          >
            {copied ? '✓ Copied!' : 'Copy to Clipboard'}
          </button>
          <button
            onClick={handleDownload}
            style={{
              padding: '6px 14px',
              fontSize: '12px',
              background: 'var(--accent-indigo, #6366f1)',
              color: '#ffffff',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontWeight: 600,
            }}
          >
            Download .{format === 'json' ? 'json' : 'md'}
          </button>
        </div>
          </>
        )}
      </div>
    </div>
  );
};
