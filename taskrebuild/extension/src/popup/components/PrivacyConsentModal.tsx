import React, { useState } from 'react';

export interface PrivacyConsentState {
  version: number;
  accepted: boolean;
  tabActivity: boolean;
  aiProcessing: boolean;
  updatedAt: string;
}

export const PRIVACY_CONSENT_STORAGE_KEY = 'privacy_consent_v1';

interface PrivacyConsentModalProps {
  isGate?: boolean;
  initialConsent?: PrivacyConsentState | null;
  onSave: (consent: PrivacyConsentState) => void;
  onClose?: () => void;
  onWithdrawAndSignOut?: () => void;
  onDeleteAccount?: () => Promise<void>;
}

export const PrivacyConsentModal: React.FC<PrivacyConsentModalProps> = ({
  isGate = false,
  initialConsent,
  onSave,
  onClose,
  onWithdrawAndSignOut,
  onDeleteAccount,
}) => {
  const [tabActivity, setTabActivity] = useState<boolean>(
    initialConsent?.tabActivity ?? true
  );
  const [aiProcessing, setAiProcessing] = useState<boolean>(
    initialConsent?.aiProcessing ?? true
  );
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string>('');

  const handleDeleteAccount = async () => {
    if (!onDeleteAccount) return;
    setIsDeleting(true);
    setDeleteError('');
    try {
      await onDeleteAccount();
    } catch (err: any) {
      setDeleteError(err?.message || 'Failed to delete account.');
      setIsDeleting(false);
    }
  };

  const handleAccept = () => {
    onSave({
      version: 1,
      accepted: true,
      tabActivity,
      aiProcessing,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div
      style={{
        position: isGate ? 'relative' : 'fixed',
        inset: isGate ? undefined : 0,
        background: isGate ? 'var(--bg-primary)' : 'rgba(2, 6, 23, 0.78)',
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: isGate ? '14px' : '12px',
        minHeight: isGate ? '100vh' : undefined,
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '420px',
          maxHeight: isGate ? undefined : '90vh',
          overflowY: 'auto',
          background: 'var(--bg-card)',
          border: '1px solid var(--border-color)',
          borderRadius: '12px',
          padding: '16px',
          color: 'var(--text-primary)',
          boxShadow: '0 16px 40px rgba(0, 0, 0, 0.4)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>
            🛡️ Privacy &amp; Data Consent
          </h3>
          {!isGate && onClose && (
            <button
              onClick={onClose}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-muted)',
                fontSize: '16px',
                cursor: 'pointer',
              }}
              aria-label="Close privacy settings"
            >
              ×
            </button>
          )}
        </div>

        <p style={{ fontSize: '11px', color: 'var(--text-secondary)', margin: '0 0 10px 0', lineHeight: 1.45 }}>
          TaskRebuild respects your privacy under the <strong>India DPDP Act (2023)</strong>,{' '}
          <strong>EU/UK GDPR</strong>, and <strong>US Privacy Laws (CCPA/CPRA)</strong>.
        </p>

        <div
          style={{
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-color)',
            borderRadius: '8px',
            padding: '10px',
            fontSize: '11px',
            color: 'var(--text-secondary)',
            lineHeight: 1.45,
            marginBottom: '12px',
          }}
        >
          <div style={{ marginBottom: '6px' }}>
            <strong style={{ color: 'var(--text-primary)' }}>What we collect:</strong> Account email/ID for
            authentication, plus tasks, URLs, and notes you choose to save.
          </div>
          <div style={{ marginBottom: '6px' }}>
            <strong style={{ color: 'var(--text-primary)' }}>No Sale of Data (CCPA/CPRA):</strong> We never sell
            or share your personal data for cross-context behavioral advertising.
          </div>
          <div>
            <strong style={{ color: 'var(--text-primary)' }}>Your Rights (DPDP / GDPR):</strong> You may export
            your data anytime, withdraw consent, or delete tasks and account data.
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' }}>
          <label
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px',
              padding: '8px',
              borderRadius: '8px',
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-color)',
              fontSize: '11px',
              opacity: 0.85,
            }}
          >
            <input type="checkbox" checked disabled style={{ marginTop: '2px' }} />
            <span>
              <strong style={{ color: 'var(--text-primary)' }}>Essential Storage (Required)</strong>
              <br />
              <span style={{ color: 'var(--text-muted)' }}>
                Authentication and saving tasks/resources you explicitly add.
              </span>
            </span>
          </label>

          <label
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px',
              padding: '8px',
              borderRadius: '8px',
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-color)',
              fontSize: '11px',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={tabActivity}
              onChange={(e) => setTabActivity(e.target.checked)}
              style={{ marginTop: '2px' }}
            />
            <span>
              <strong style={{ color: 'var(--text-primary)' }}>Active Task Tab Activity (Optional)</strong>
              <br />
              <span style={{ color: 'var(--text-muted)' }}>
                Log visited tab URLs/titles only while a task is marked Active.
              </span>
            </span>
          </label>

          <label
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px',
              padding: '8px',
              borderRadius: '8px',
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-color)',
              fontSize: '11px',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={aiProcessing}
              onChange={(e) => setAiProcessing(e.target.checked)}
              style={{ marginTop: '2px' }}
            />
            <span>
              <strong style={{ color: 'var(--text-primary)' }}>AI Analysis &amp; Knowledge Graph (Optional)</strong>
              <br />
              <span style={{ color: 'var(--text-muted)' }}>
                Process saved task resources to generate summaries, clusters, and graphs.
              </span>
            </span>
          </label>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <button
            onClick={handleAccept}
            style={{
              width: '100%',
              padding: '9px 12px',
              borderRadius: '8px',
              border: 'none',
              background: 'var(--accent-indigo)',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {isGate ? 'Accept & Continue' : 'Save Privacy Preferences'}
          </button>

          {!isGate && onWithdrawAndSignOut && (
            <button
              onClick={onWithdrawAndSignOut}
              disabled={isDeleting}
              style={{
                width: '100%',
                padding: '7px 12px',
                borderRadius: '8px',
                border: '1px solid rgba(244, 63, 94, 0.45)',
                background: 'rgba(244, 63, 94, 0.1)',
                color: '#f43f5e',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Withdraw Consent &amp; Sign Out
            </button>
          )}

          {!isGate && onDeleteAccount && (
            <div style={{ marginTop: '4px', paddingTop: '8px', borderTop: '1px solid var(--border-color)' }}>
              {!confirmDelete ? (
                <button
                  onClick={() => setConfirmDelete(true)}
                  style={{
                    width: '100%',
                    padding: '7px 12px',
                    borderRadius: '8px',
                    border: '1px solid rgba(239, 68, 68, 0.5)',
                    background: 'transparent',
                    color: '#ef4444',
                    fontSize: '11px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Delete Account &amp; All Data
                </button>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <p style={{ margin: 0, fontSize: '10px', color: '#f87171', lineHeight: 1.4 }}>
                    This permanently deletes your account, tasks, resources, graphs, and briefs. This cannot be undone.
                  </p>
                  {deleteError && (
                    <p style={{ margin: 0, fontSize: '10px', color: '#f43f5e' }}>{deleteError}</p>
                  )}
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      onClick={handleDeleteAccount}
                      disabled={isDeleting}
                      style={{
                        flex: 1,
                        padding: '7px 10px',
                        borderRadius: '6px',
                        border: 'none',
                        background: '#dc2626',
                        color: '#ffffff',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: isDeleting ? 'not-allowed' : 'pointer',
                      }}
                    >
                      {isDeleting ? 'Deleting...' : 'Confirm Permanent Deletion'}
                    </button>
                    <button
                      onClick={() => {
                        setConfirmDelete(false);
                        setDeleteError('');
                      }}
                      disabled={isDeleting}
                      style={{
                        padding: '7px 10px',
                        borderRadius: '6px',
                        border: '1px solid var(--border-color)',
                        background: 'var(--bg-primary)',
                        color: 'var(--text-secondary)',
                        fontSize: '11px',
                        cursor: 'pointer',
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
