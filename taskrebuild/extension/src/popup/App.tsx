import React, { useState, useEffect } from 'react';
import { fetchApi, getTaskResources, createTaskResource, deleteTaskResource, getTaskActivity, analyzeTask, getTaskAIAnalyses, deleteTaskActivity, deleteTaskAIAnalysis, clearTaskActivity, deleteAccountData } from '../lib/api';
import { supabase } from '../lib/supabase';
import GraphTab from './components/GraphTab';
import LearningPathTab from './components/LearningPathTab';
import SearchTab from './components/SearchTab';
import ResumeSection from './components/ResumeSection';
import ResourceMonitor from './components/ResourceMonitor';
import Auth from './components/Auth';
import ClustersTab from './components/ClustersTab';
import KnowledgeTab from './components/KnowledgeTab';
import { AppLockScreen } from './components/AppLockScreen';
import { AppLockSettingsModal } from './components/AppLockSettingsModal';
import { ExportModal } from './components/ExportModal';
import {
  PrivacyConsentModal,
  PrivacyConsentState,
  PRIVACY_CONSENT_STORAGE_KEY,
} from './components/PrivacyConsentModal';

const App: React.FC = () => {
  const [session, setSession] = useState<any>(null);
  const [tasks, setTasks] = useState<any[]>([]);
  const [newTaskName, setNewTaskName] = useState('');
  const [selectedTask, setSelectedTask] = useState<any>(null);
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  
  const [resources, setResources] = useState<any[]>([]);
  const [activities, setActivities] = useState<any[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newUrl, setNewUrl] = useState('');
  const [newTitle, setNewTitle] = useState('');
  
  // Phase 4 AI State
  const [aiAnalysis, setAiAnalysis] = useState<any>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiError, setAiError] = useState('');
  const [taskDataLoading, setTaskDataLoading] = useState<boolean>(false);

  // Phase 3 Active Task State
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [activeTaskName, setActiveTaskName] = useState<string | null>(null);

  // App Lock Passcode & Biometric State
  const [lockSalt, setLockSalt] = useState<string | null>(null);
  const [lockHash, setLockHash] = useState<string | null>(null);
  const [lockBioId, setLockBioId] = useState<string | null>(null);
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const [lockChecked, setLockChecked] = useState<boolean>(false);
  const [showLockSettings, setShowLockSettings] = useState<boolean>(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('light');
  const [privacyConsent, setPrivacyConsent] = useState<PrivacyConsentState | null>(null);
  const [consentChecked, setConsentChecked] = useState<boolean>(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState<boolean>(false);

  useEffect(() => {
    // Force default to light mode unless explicitly set otherwise
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(['app_theme', PRIVACY_CONSENT_STORAGE_KEY], (res) => {
        if (res.app_theme === 'dark') {
          setTheme('dark');
          document.documentElement.setAttribute('data-theme', 'dark');
        } else {
          setTheme('light');
          document.documentElement.setAttribute('data-theme', 'light');
        }
        if (res[PRIVACY_CONSENT_STORAGE_KEY]?.accepted) {
          setPrivacyConsent(res[PRIVACY_CONSENT_STORAGE_KEY]);
        }
        setConsentChecked(true);
      });
    } else {
      document.documentElement.setAttribute('data-theme', 'light');
      setConsentChecked(true);
    }
  }, []);

  const handleSavePrivacyConsent = (consent: PrivacyConsentState) => {
    setPrivacyConsent(consent);
    setShowPrivacyModal(false);
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ [PRIVACY_CONSENT_STORAGE_KEY]: consent });
    }
  };

  const handleWithdrawConsent = () => {
    setPrivacyConsent(null);
    setShowPrivacyModal(false);
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.remove([PRIVACY_CONSENT_STORAGE_KEY]);
    }
    handleSignOut();
  };

  const handleDeleteAccount = async () => {
    await deleteAccountData();
    setPrivacyConsent(null);
    setShowPrivacyModal(false);
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.remove([
        PRIVACY_CONSENT_STORAGE_KEY,
        'app_lock_salt',
        'app_lock_hash',
        'app_lock_bio_id',
      ]);
    }
    handleSignOut();
  };

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    document.documentElement.setAttribute('data-theme', nextTheme);
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ app_theme: nextTheme });
    }
  };

  const handleSaveLock = (newSalt: string, newHash: string, newBioId?: string | null) => {
    setLockSalt(newSalt);
    setLockHash(newHash);
    if (newBioId !== undefined) {
      setLockBioId(newBioId);
    }
    setIsUnlocked(true);
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      const dataToSave: Record<string, any> = { app_lock_salt: newSalt, app_lock_hash: newHash };
      if (newBioId !== undefined) {
        if (newBioId) {
          dataToSave.app_lock_bio_id = newBioId;
        } else {
          chrome.storage.local.remove(['app_lock_bio_id']);
        }
      }
      chrome.storage.local.set(dataToSave);
    }
  };

  const handleDisableLock = () => {
    setLockSalt(null);
    setLockHash(null);
    setLockBioId(null);
    setIsUnlocked(true);
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.remove(['app_lock_salt', 'app_lock_hash', 'app_lock_bio_id']);
    }
  };

  const handleResetLockAndSignOut = async () => {
    setLockSalt(null);
    setLockHash(null);
    setLockBioId(null);
    setIsUnlocked(true);
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.remove(['app_lock_salt', 'app_lock_hash', 'app_lock_bio_id']);
    }
    await handleSignOut();
  };

  const handleLockNow = () => {
    if (lockHash) {
      setIsUnlocked(false);
    }
  };

  const selectTask = (task: any) => {
    // Clear previous task-scoped data immediately to prevent cross-task bleed
    setResources([]);
    setActivities([]);
    setAiAnalysis(null);
    setAiError('');
    setSelectedTask(task);
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      if (task && task.id) {
        chrome.storage.local.set({ selectedTaskId: task.id });
      } else {
        chrome.storage.local.remove(['selectedTaskId']);
      }
    }
  };

  useEffect(() => {
    // 1. First restore session from chrome.storage.local if available
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(['supabase-session', 'activeTaskId', 'activeTaskName', 'app_lock_salt', 'app_lock_hash', 'app_lock_bio_id'], async (result) => {
        const hasLockConfig = !!(result.app_lock_hash && result.app_lock_salt);
        if (hasLockConfig) {
          setLockSalt(result.app_lock_salt);
          setLockHash(result.app_lock_hash);
          if (result.app_lock_bio_id) {
            setLockBioId(result.app_lock_bio_id);
          }
          setIsUnlocked(false);
        } else {
          setIsUnlocked(true);
        }
        setLockChecked(true);
        const sessionString = result?.['supabase-session'];
        if (sessionString) {
          try {
            const parsedSession = typeof sessionString === 'string' ? JSON.parse(sessionString) : sessionString;
            if (parsedSession?.access_token && parsedSession?.refresh_token) {
              const { data, error } = await supabase.auth.setSession({
                access_token: parsedSession.access_token,
                refresh_token: parsedSession.refresh_token,
              });
              if (!error && data?.session) {
                setSession(data.session);
                chrome.storage.local.set({ 'supabase-session': JSON.stringify(data.session) });
                loadTasks();
              } else if (parsedSession) {
                setSession(parsedSession);
              }
            }
          } catch (e) {
            console.error('Failed to restore session from storage', e);
          }
        }
        if (result.activeTaskId) {
          setActiveTaskId(result.activeTaskId);
          setActiveTaskName(result.activeTaskName || null);
        }
      });
    }

    // 2. Check active session via Supabase
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        handleSessionSetup(session);
      }
    });

    // 3. Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        handleSessionSetup(session);
      }
    });

    return () => subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSessionSetup = (session: any, fromExplicitLogin: boolean = false) => {
    setSession(session);
    if (fromExplicitLogin) {
      setIsUnlocked(true);
    }
    if (session) {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ 'supabase-session': JSON.stringify(session) });
      }
      
      chrome.storage.local.get(['activeTaskId', 'activeTaskName'], (result) => {
        if (result.activeTaskId) {
          setActiveTaskId(result.activeTaskId);
          setActiveTaskName(result.activeTaskName);
        }
      });
      setTimeout(() => {
        loadTasks();
      }, 300);
    }
  };

  // Realtime subscription for tasks (scoped to current authenticated user)
  useEffect(() => {
    if (!session?.user?.id) return;
    const userId = session.user.id;

    const channel = supabase
      .channel(`realtime-user-tasks-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tasks',
          filter: `user_id=eq.${userId}`
        },
        (payload: any) => {
          if (payload.eventType === 'INSERT') {
            setTasks((prev) => {
              if (prev.some((t) => t.id === payload.new.id)) return prev;
              const updated = [payload.new, ...prev];
              if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
                chrome.storage.local.set({ cachedTasks: updated });
              }
              return updated;
            });
          } else if (payload.eventType === 'UPDATE') {
            setTasks((prev) => {
              const updated = prev.map((t) => (t.id === payload.new.id ? { ...t, ...payload.new } : t));
              if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
                chrome.storage.local.set({ cachedTasks: updated });
              }
              return updated;
            });
            setSelectedTask((prev: any) => (prev && prev.id === payload.new.id ? { ...prev, ...payload.new } : prev));
          } else if (payload.eventType === 'DELETE') {
            setTasks((prev) => {
              const updated = prev.filter((t) => t.id !== payload.old.id);
              if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
                chrome.storage.local.set({ cachedTasks: updated });
              }
              return updated;
            });
            setSelectedTask((prev: any) => (prev && prev.id === payload.old.id ? null : prev));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [session?.user?.id]);

  useEffect(() => {
    let isCancelled = false;
    if (selectedTask?.id) {
      const currentTaskId = selectedTask.id;
      setTaskDataLoading(true);
      setShowAddForm(false);
      setNewUrl('');
      setNewTitle('');

      Promise.all([
        getTaskResources(currentTaskId).catch(() => []),
        getTaskActivity(currentTaskId).catch(() => []),
        getTaskAIAnalyses(currentTaskId).catch(() => [])
      ]).then(([resData, actData, analyses]) => {
        if (isCancelled) return;
        setResources(Array.isArray(resData) ? resData : []);
        setActivities(Array.isArray(actData) ? actData : []);

        if (analyses && analyses.length > 0) {
          const match = analyses.find((a: any) => 
            a.analysis_type === 'full_task_analysis' || 
            (a.result && (a.result.task_summary !== undefined || a.result.topics !== undefined))
          ) || analyses[0];

          if (match && match.result && !match.result.markdown) {
            setAiAnalysis(match);
          } else {
            setAiAnalysis(null);
          }
        } else {
          setAiAnalysis(null);
        }
      }).finally(() => {
        if (!isCancelled) setTaskDataLoading(false);
      });
    } else {
      setTaskDataLoading(false);
    }

    return () => {
      isCancelled = true;
    };
  }, [selectedTask?.id]);

  // Realtime subscription for selected task resources and activity
  useEffect(() => {
    if (!selectedTask?.id || !session?.user?.id) return;
    const taskId = selectedTask.id;

    const channel = supabase
      .channel(`realtime-task-details-${taskId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'task_resources',
          filter: `task_id=eq.${taskId}`
        },
        (payload: any) => {
          if (payload.eventType === 'INSERT') {
            setResources((prev) => [payload.new, ...prev.filter((r) => r.id !== payload.new.id)]);
          } else if (payload.eventType === 'UPDATE') {
            setResources((prev) => prev.map((r) => (r.id === payload.new.id ? payload.new : r)));
          } else if (payload.eventType === 'DELETE') {
            setResources((prev) => prev.filter((r) => r.id !== payload.old.id));
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'task_activity',
          filter: `task_id=eq.${taskId}`
        },
        (payload: any) => {
          setActivities((prev) => [payload.new, ...prev.filter((a) => a.id !== payload.new.id)]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [selectedTask?.id, session?.user?.id]);


  const loadAiAnalyses = async (taskId: string) => {
    try {
      setAiError('');
      const analyses = await getTaskAIAnalyses(taskId);
      if (analyses && analyses.length > 0) {
        const match = analyses.find((a: any) => 
          a.analysis_type === 'full_task_analysis' || 
          (a.result && (a.result.task_summary !== undefined || a.result.topics !== undefined))
        ) || analyses[0];

        if (match && match.result && !match.result.markdown) {
          setAiAnalysis(match);
        } else {
          setAiAnalysis(null);
        }
      } else {
        setAiAnalysis(null);
      }
    } catch (e: any) {
      console.error(e);
      setAiError(e.message || 'Failed to load AI analysis');
    }
  };

  const loadTasks = async () => {
    try {
      const data = await fetchApi('/api/tasks');
      setTasks(data);

      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ cachedTasks: data });
        chrome.storage.local.get(['selectedTaskId'], (result) => {
          if (result && result.selectedTaskId && data && data.length > 0) {
            const found = data.find((t: any) => t.id === result.selectedTaskId);
            if (found) {
              setSelectedTask(found);
            }
          }
        });
      }
    } catch (e) {
      console.error(e);
    }
  };

  const loadResources = async (taskId: string) => {
    try {
      const data = await getTaskResources(taskId);
      setResources(data);
    } catch (e) {
      console.error(e);
    }
  };

  const loadActivity = async (taskId: string) => {
    try {
      const data = await getTaskActivity(taskId);
      setActivities(data);
    } catch (e) {
      console.error(e);
    }
  };
  
  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
    chrome.storage.local.remove(['activeTaskId', 'activeTaskName', 'selectedTaskId']);
    setActiveTaskId(null);
    setActiveTaskName(null);
    setSelectedTask(null);
  };

  const handleCreateTask = async () => {
    if (!newTaskName) return;
    try {
      await fetchApi('/api/tasks', {
        method: 'POST',
        body: JSON.stringify({ name: newTaskName })
      });
      setNewTaskName('');
      loadTasks();
    } catch (e) {
      console.error(e);
      alert('Failed to create task');
    }
  };

  const handleDeleteTask = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation(); 
    try {
      await fetchApi(`/api/tasks/${id}`, { method: 'DELETE' });
      if (selectedTask?.id === id) selectTask(null);
      if (activeTaskId === id) {
        chrome.storage.local.remove(['activeTaskId', 'activeTaskName']);
        setActiveTaskId(null);
        setActiveTaskName(null);
      }
      loadTasks();
    } catch (e) {
      console.error(e);
    }
  };

  const handleAddResource = async () => {
    if (!newUrl) return;
    try {
      await createTaskResource(selectedTask.id, { url: newUrl, title: newTitle });
      setShowAddForm(false);
      setNewUrl('');
      setNewTitle('');
      loadResources(selectedTask.id);
    } catch (e: any) {
      console.error(e);
      alert('Failed to add resource: ' + e.message);
    }
  };

  const handleDeleteResource = async (resourceId: string) => {
    try {
      await deleteTaskResource(selectedTask.id, resourceId);
      loadResources(selectedTask.id);
    } catch (e) {
      console.error(e);
    }
  };

  const handleAnalyzeTask = async () => {
    if (!selectedTask || isAnalyzing) return;
    setIsAnalyzing(true);
    setAiError('');
    try {
      if (aiAnalysis) {
        await deleteTaskAIAnalysis(selectedTask.id);
        setAiAnalysis(null);
      }
      const result = await analyzeTask(selectedTask.id);
      setAiAnalysis(result);
    } catch (e: any) {
      console.error(e);
      setAiError(e.message || 'AI analysis is temporarily unavailable.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDeleteActivity = async (activityId: string) => {
    try {
      await deleteTaskActivity(selectedTask.id, activityId);
      loadActivity(selectedTask.id);
    } catch (e) {
      console.error(e);
    }
  };

  const handleClearAllActivity = async () => {
    if (window.confirm("Are you sure you want to clear all activity for this task?")) {
      try {
        await clearTaskActivity(selectedTask.id);
        loadActivity(selectedTask.id);
      } catch (e) {
        console.error(e);
      }
    }
  };

  const handleDeleteAnalysis = async () => {
    try {
      await deleteTaskAIAnalysis(selectedTask.id);
      setAiAnalysis(null);
      loadAiAnalyses(selectedTask.id);
    } catch (e) {
      console.error(e);
    }
  };

  const handleAddCurrentTab = async () => {
    if (!chrome || !chrome.tabs) {
      alert("Chrome tabs API not available");
      return;
    }
    
    try {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs && tabs.length > 0) {
          const activeTab = tabs[0];
          setNewUrl(activeTab.url || '');
          setNewTitle(activeTab.title || '');
          setShowAddForm(true);
        }
      });
    } catch (e) {
      console.error(e);
      alert("Failed to get current tab");
    }
  };

  const toggleTaskActive = (task: any) => {
    if (activeTaskId === task.id) {
      // Stop tracking
      chrome.storage.local.remove(['activeTaskId', 'activeTaskName']);
      setActiveTaskId(null);
      setActiveTaskName(null);
    } else {
      // Start tracking
      chrome.storage.local.set({ activeTaskId: task.id, activeTaskName: task.name });
      setActiveTaskId(task.id);
      setActiveTaskName(task.name);
    }
  };

  if (!session) return <Auth onSession={(s) => handleSessionSetup(s, true)} />;

  // Wait until local lock config is read from storage
  if (!lockChecked) {
    return <div style={{ padding: '40px 20px', textAlign: 'center', color: '#64748b', fontSize: '13px' }}>Loading...</div>;
  }

  // App Lock Passcode Gate
  if (lockHash && lockSalt && !isUnlocked) {
    return (
      <AppLockScreen
        salt={lockSalt}
        expectedHash={lockHash}
        biometricCredentialId={lockBioId}
        onUnlock={() => setIsUnlocked(true)}
        onResetAccount={handleResetLockAndSignOut}
      />
    );
  }

  // Privacy & Data Consent Gate (DPDP / GDPR / US)
  if (!consentChecked) {
    return <div style={{ padding: '40px 20px', textAlign: 'center', color: '#64748b', fontSize: '13px' }}>Loading...</div>;
  }

  if (!privacyConsent?.accepted) {
    return (
      <PrivacyConsentModal
        isGate
        initialConsent={privacyConsent}
        onSave={handleSavePrivacyConsent}
      />
    );
  }

  if (selectedTask) {
    const isActive = activeTaskId === selectedTask.id;
    return (
      <div className="popup-container">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button className="back-btn" onClick={() => selectTask(null)}>← Back to tasks</button>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
            <button
              onClick={() => setShowExportModal(true)}
              disabled={taskDataLoading}
              style={{
                background: taskDataLoading ? 'var(--bg-card)' : 'var(--accent-indigo)',
                color: taskDataLoading ? 'var(--text-muted)' : '#ffffff',
                border: 'none',
                borderRadius: 'var(--radius-sm)',
                padding: '4px 10px',
                fontSize: '11px',
                fontWeight: 600,
                cursor: taskDataLoading ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}
              title={taskDataLoading ? 'Loading task data...' : 'Export Research Brief (Markdown, Obsidian, JSON)'}
            >
              📥 {taskDataLoading ? 'Loading...' : 'Export Brief'}
            </button>
            <button className="theme-toggle-btn" onClick={toggleTheme} title="Toggle Dark/Light Mode">
              {theme === 'dark' ? '☀️ Light' : '🌙 Dark'}
            </button>
          </div>
        </div>
        <h2>📁 {selectedTask.name}</h2>
        <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
          Created: {new Date(selectedTask.created_at).toLocaleDateString('en-US')}
        </p>
        
        <div style={{ marginBottom: '15px', padding: '12px', background: isActive ? 'var(--accent-emerald-subtle)' : 'var(--bg-card)', borderRadius: '8px', border: isActive ? '1px solid var(--accent-emerald)' : '1px solid var(--border-color)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <strong>Status: </strong> 
              {isActive ? (
                <span style={{ color: 'var(--accent-emerald)', fontWeight: 700 }}>● Active</span>
              ) : (
                <span style={{ color: 'var(--text-muted)' }}>Inactive</span>
              )}
            </div>
            <button 
              onClick={() => toggleTaskActive(selectedTask)}
              style={{ background: isActive ? 'var(--accent-rose)' : 'var(--accent-emerald)', color: '#ffffff', padding: '6px 12px', borderRadius: '6px' }}
            >
              {isActive ? 'Stop Task' : 'Start Task'}
            </button>
          </div>
          <p style={{ fontSize: '12px', marginTop: '6px', color: 'var(--text-muted)' }}>
            {isActive 
              ? "TaskRebuild is recording browser tab activity for this active task." 
              : "Browser activity is not being recorded."}
          </p>
        </div>

        <ResumeSection taskId={selectedTask.id} />
        
        <ResourceMonitor taskId={selectedTask.id} />

        <div className="task-resources" style={{ padding: '12px', background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h4 style={{ color: 'var(--text-primary)' }}>{resources.length} Resources</h4>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button onClick={() => setShowAddForm(true)} style={{ background: 'var(--bg-subtle)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', padding: '4px 8px', fontSize: '11px' }}>+ Add Link</button>
              <button onClick={handleAddCurrentTab} style={{ background: 'var(--accent-indigo)', color: '#ffffff', padding: '4px 8px', fontSize: '11px' }}>+ Current Tab</button>
            </div>
          </div>
          
          {showAddForm && (
            <div style={{ marginTop: '10px', padding: '10px', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', background: 'var(--bg-primary)' }}>
              <h5 style={{ color: 'var(--accent-cyan)' }}>Add Resource</h5>
              <div style={{ marginBottom: '6px' }}>
                <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)' }}>URL:</label>
                <input type="text" value={newUrl} onChange={e => setNewUrl(e.target.value)} style={{ width: '100%' }} />
              </div>
              <div style={{ marginBottom: '10px' }}>
                <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)' }}>Title:</label>
                <input type="text" value={newTitle} onChange={e => setNewTitle(e.target.value)} style={{ width: '100%' }} />
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button onClick={handleAddResource} style={{ background: 'var(--accent-cyan)', color: '#000000', padding: '4px 10px', fontSize: '12px' }}>Save</button>
                <button onClick={() => setShowAddForm(false)} style={{ background: 'transparent', color: 'var(--text-muted)', border: '1px solid var(--border-color)', padding: '4px 8px', fontSize: '12px' }}>Cancel</button>
              </div>
            </div>
          )}
          
          {resources.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '12px', marginTop: '8px' }}>No resources yet.</p>
          ) : (
            <ul style={{ listStyleType: 'none', padding: 0, marginTop: '10px' }}>
              {resources.map((res, idx) => (
                <li key={res.id} style={{ marginBottom: '8px', paddingBottom: '8px', borderBottom: '1px solid var(--border-subtle)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <strong style={{ color: 'var(--text-primary)', fontSize: '12px' }}>{idx + 1}. {res.title || 'Untitled'}</strong>
                      <br />
                      <a href={res.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: '11px', color: 'var(--accent-cyan)', wordBreak: 'break-all' }}>{res.url}</a>
                    </div>
                    <button onClick={() => handleDeleteResource(res.id)} style={{ color: 'var(--accent-rose)', background: 'transparent', border: 'none', cursor: 'pointer', fontSize: '11px', padding: '2px 6px' }}>Delete</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="task-activity" style={{ padding: '12px', background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <h4 style={{ margin: 0, color: 'var(--text-primary)' }}>Recent Activity ({activities.length})</h4>
            {activities.length > 0 && (
              <button onClick={handleClearAllActivity} style={{ fontSize: '10px', padding: '2px 6px', color: 'var(--accent-rose)', background: 'transparent', border: '1px solid var(--accent-rose)', borderRadius: '4px' }}>Clear All</button>
            )}
          </div>
          {activities.length === 0 ? (
            <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>No recorded activity yet.</p>
          ) : (
            <div style={{ maxHeight: '200px', overflowY: 'auto' }}>
              {Object.entries(activities.reduce((acc, act) => {
                const date = new Date(act.timestamp).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
                if (!acc[date]) acc[date] = [];
                acc[date].push(act);
                return acc;
              }, {} as Record<string, any[]>)).map(([dateStr, acts]) => (
                <div key={dateStr} style={{ marginBottom: '10px' }}>
                  <div style={{ fontWeight: 'bold', fontSize: '11px', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)', marginBottom: '5px' }}>{dateStr}</div>
                  <ul style={{ listStyleType: 'none', padding: 0, margin: 0 }}>
                    {(acts as any[]).map((act: any) => (
                      <li key={act.id} style={{ marginBottom: '5px', paddingBottom: '5px', borderBottom: '1px solid var(--border-subtle)', fontSize: '11px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <span style={{ background: 'var(--bg-subtle)', color: 'var(--accent-cyan)', padding: '2px 5px', borderRadius: '3px', marginRight: '6px', fontSize: '10px', fontWeight: 600 }}>
                            {String(act.event_type)}
                          </span>
                          {act.title ? <strong style={{ color: 'var(--text-primary)' }}>{String(act.title)}</strong> : <span style={{ wordBreak: 'break-all', color: 'var(--text-secondary)' }}>{act.url}</span>}
                        </div>
                        <button onClick={() => handleDeleteActivity(act.id)} style={{ padding: '2px 5px', fontSize: '10px', color: 'var(--text-muted)', background: 'transparent', border: 'none', cursor: 'pointer' }}>✕</button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
        
        <div className="task-ai-analysis" style={{ padding: '14px', background: 'var(--bg-card)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h4 style={{ margin: 0, color: 'var(--accent-purple)' }}>✨ AI Analysis</h4>
            <div style={{ display: 'flex', gap: '10px' }}>
                <button 
                  onClick={handleAnalyzeTask} 
                  disabled={isAnalyzing}
                  style={{ background: 'var(--accent-indigo)', color: 'white', padding: '5px 10px', fontSize: '11px' }}
                >
                  {aiAnalysis ? (isAnalyzing ? 'Refreshing...' : 'Refresh Analysis') : (isAnalyzing ? 'Analyzing...' : 'Analyze Task')}
                </button>
            </div>
          </div>
          
          {aiError && <p style={{ color: 'var(--accent-rose)', fontSize: '12px', marginTop: '10px' }}>{aiError}</p>}
          
          {aiAnalysis && aiAnalysis.result && (
            <div style={{ marginTop: '15px', fontSize: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ background: 'var(--accent-purple-subtle)', color: 'var(--accent-purple)', padding: '2px 6px', borderRadius: '10px', fontSize: '10px', fontWeight: 'bold' }}>AI-generated</span>
                <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleDeleteAnalysis(); }} style={{ padding: '2px 5px', fontSize: '10px', background: 'transparent', color: 'var(--accent-rose)', border: '1px solid var(--accent-rose)', borderRadius: '3px', cursor: 'pointer' }}>Delete</button>
              </div>
              
              {aiAnalysis.result.task_summary ? (
                <p style={{ fontStyle: 'italic', marginTop: '10px', color: 'var(--text-secondary)', lineHeight: '1.45' }}>"{aiAnalysis.result.task_summary}"</p>
              ) : (
                <p style={{ fontStyle: 'italic', marginTop: '10px', color: 'var(--text-muted)' }}>No summary generated yet. Click "Refresh Analysis" to analyze this task.</p>
              )}
              
              <h5 style={{ margin: '12px 0 5px 0', color: 'var(--text-primary)' }}>Topics</h5>
              {(!aiAnalysis.result.topics || aiAnalysis.result.topics.length === 0) ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '11px', margin: '0 0 10px 0' }}>No topics extracted yet.</p>
              ) : (
                <ul style={{ margin: '0 0 10px 0', paddingLeft: '20px', color: 'var(--text-secondary)' }}>
                  {aiAnalysis.result.topics.map((t: any, i: number) => (
                    <li key={i}>{String(t.name)} {t.confidence !== undefined && <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>({Math.round((t.confidence || 1) * 100)}%)</span>}</li>
                  ))}
                </ul>
              )}
              
              <h5 style={{ margin: '12px 0 5px 0', color: 'var(--text-primary)' }}>Resource Analysis</h5>
              {(!aiAnalysis.result.resource_analysis || aiAnalysis.result.resource_analysis.length === 0) ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '11px', margin: '0 0 10px 0' }}>No resources analyzed yet.</p>
              ) : (
                <ul style={{ margin: '0 0 10px 0', paddingLeft: '20px', color: 'var(--text-secondary)' }}>
                  {aiAnalysis.result.resource_analysis.map((r: any, i: number) => {
                    const res = resources.find(rx => rx.id === r.resource_id);
                    return (
                      <li key={i}>
                        <strong style={{ color: 'var(--text-primary)' }}>{String(res ? res.title || res.url : r.resource_id)}</strong> - <span style={{ color: 'var(--accent-cyan)' }}>{String(r.relevance)}</span>
                        <br/>
                        <span style={{ color: 'var(--text-muted)' }}>{String(r.reason)}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
              
              <h5 style={{ margin: '12px 0 5px 0', color: 'var(--text-primary)' }}>Suggested Next Steps</h5>
              {(!aiAnalysis.result.suggested_next_steps || aiAnalysis.result.suggested_next_steps.length === 0) ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '11px', margin: '0 0 10px 0' }}>No next steps available yet.</p>
              ) : (
                <ul style={{ margin: '0 0 10px 0', paddingLeft: '20px', color: 'var(--text-secondary)' }}>
                  {aiAnalysis.result.suggested_next_steps.map((step: string, i: number) => (
                    <li key={i}>{String(step)}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
        
        <SearchTab taskId={selectedTask.id} />
        <GraphTab taskId={selectedTask.id} />
        <ClustersTab taskId={selectedTask.id} />
        <LearningPathTab taskId={selectedTask.id} />
        <KnowledgeTab taskId={selectedTask.id} taskName={selectedTask.name} />

        <button className="delete-task-btn" onClick={(e) => handleDeleteTask(e, selectedTask.id)} style={{ marginTop: '20px' }}>Delete Task</button>

        {showExportModal && (
          <ExportModal
            task={selectedTask}
            resources={resources}
            activities={activities}
            aiAnalysis={aiAnalysis}
            onClose={() => setShowExportModal(false)}
          />
        )}
      </div>
    );
  }

  return (
    <div className="popup-container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1 style={{ margin: 0 }}>TaskRebuild</h1>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <button className="theme-toggle-btn" onClick={toggleTheme} title="Toggle Dark/Light Mode">
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>
          <button
            onClick={() => setShowPrivacyModal(true)}
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--radius-sm)',
              padding: '4px 8px',
              fontSize: '11px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              color: 'var(--text-secondary)'
            }}
            title="Privacy &amp; Consent Settings (DPDP / GDPR / US)"
          >
            <span>🛡️</span>
          </button>
          <button
            onClick={() => setShowLockSettings(true)}
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--radius-sm)',
              padding: '4px 8px',
              fontSize: '11px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              color: 'var(--text-secondary)'
            }}
            title="App Lock Settings"
          >
            <span>{lockHash ? '🔒 Lock' : '🔓 Password'}</span>
          </button>
          {lockHash && (
            <button
              onClick={handleLockNow}
              style={{
                background: 'var(--accent-indigo)',
                border: 'none',
                borderRadius: 'var(--radius-sm)',
                padding: '4px 8px',
                fontSize: '11px',
                cursor: 'pointer',
                color: '#ffffff',
                fontWeight: 600
              }}
              title="Lock Extension Now"
            >
              Lock Now
            </button>
          )}
        </div>
      </div>
      <p style={{ color: 'var(--text-muted)' }}>Signed in as: <br/><strong style={{ color: 'var(--text-primary)' }}>{session.user.email}</strong></p>
      
      <div style={{ padding: '12px', background: activeTaskId ? 'var(--accent-emerald-subtle)' : 'var(--bg-card)', borderRadius: 'var(--radius-md)', border: activeTaskId ? '1px solid var(--accent-emerald)' : '1px solid var(--border-color)', marginBottom: '15px', boxShadow: '0 2px 6px var(--shadow-color)' }}>
        <h4 style={{ margin: '0 0 5px 0' }}>Current Task</h4>
        {activeTaskId ? (
          <div>
            <span style={{ color: 'var(--accent-emerald)', fontWeight: 'bold' }}>● {activeTaskName}</span>
            <p style={{ fontSize: '11px', margin: '5px 0 0 0', color: 'var(--text-muted)' }}>Recording browser tab activity.</p>
            <button onClick={() => toggleTaskActive({ id: activeTaskId })} style={{ marginTop: '10px', background: 'var(--accent-rose)', color: 'white', fontSize: '12px', padding: '6px 12px', borderRadius: '4px' }}>Stop Task</button>
          </div>
        ) : (
          <div>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)' }}>No active task. Select a task to begin tracking.</p>
          </div>
        )}
      </div>
      
      <SearchTab onNavigateToTask={(tid) => {
        const t = tasks.find(x => x.id === tid);
        if (t) selectTask(t);
      }} />
      
      <KnowledgeTab />

      <GraphTab />

      <div className="tasks-section">
        <h3>My Tasks</h3>
        <ul className="task-list">
          {tasks.map(t => (
            <li key={t.id} onClick={() => selectTask(t)} style={{ cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>
                📁 {t.name}
                {t.id === activeTaskId && <span style={{ marginLeft: '5px', color: '#10b981', fontSize: '10px' }}>●</span>}
              </span>
              <button onClick={(e) => handleDeleteTask(e, t.id)}>x</button>
            </li>
          ))}
        </ul>
        <div className="new-task-form">
          <input 
            type="text" 
            placeholder="New Task Name" 
            value={newTaskName}
            onChange={e => setNewTaskName(e.target.value)}
          />
          <button className="new-task-btn" onClick={handleCreateTask}>+ New Task</button>
        </div>
      </div>

      <button className="sign-out-btn" onClick={handleSignOut}>Sign Out</button>

      {showLockSettings && (
        <AppLockSettingsModal
          hasLock={!!lockHash}
          salt={lockSalt || undefined}
          expectedHash={lockHash || undefined}
          biometricCredentialId={lockBioId}
          onClose={() => setShowLockSettings(false)}
          onSaveLock={handleSaveLock}
          onDisableLock={handleDisableLock}
        />
      )}

      {showPrivacyModal && (
        <PrivacyConsentModal
          initialConsent={privacyConsent}
          onSave={handleSavePrivacyConsent}
          onClose={() => setShowPrivacyModal(false)}
          onWithdrawAndSignOut={handleWithdrawConsent}
          onDeleteAccount={handleDeleteAccount}
        />
      )}
    </div>
  );
};

export default App;
