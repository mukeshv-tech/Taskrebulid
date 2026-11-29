import React, { Suspense, lazy } from 'react';
import { NotFoundView } from './NotFoundView';

const SharedBriefView = lazy(() =>
  import('./SharedBriefView').then((m) => ({ default: m.SharedBriefView }))
);

export const App: React.FC = () => {
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  const briefMatch = pathname.match(/^\/brief\/([A-Za-z0-9_-]+)\/?$/);

  if (briefMatch && briefMatch[1]) {
    return (
      <Suspense
        fallback={
          <div className="container" style={{ padding: '80px 20px', textAlign: 'center', color: 'var(--text-secondary)' }}>
            Loading shared research brief...
          </div>
        }
      >
        <SharedBriefView token={briefMatch[1]} />
      </Suspense>
    );
  }

  if (pathname !== '/' && pathname !== '/index.html') {
    return <NotFoundView />;
  }

  return (
    <>
      <div className="ambient-glow" />
      <div className="ambient-glow-bottom" />

      {/* Navigation */}
      <header className="container">
        <nav className="navbar">
          <div className="logo">
            <span>TaskRebuild</span>
            <span className="logo-badge">v2.0</span>
          </div>
          <ul className="nav-links">
            <li><a href="#features">Features</a></li>
            <li><a href="#architecture">Architecture</a></li>
            <li><a href="https://taskrebulid.onrender.com/docs" target="_blank" rel="noreferrer">API docs</a></li>
            <li>
              <a
                href="https://github.com/mukeshv-tech/Taskrebulid"
                target="_blank"
                rel="noreferrer"
                className="btn-secondary"
              >
                GitHub
              </a>
            </li>
          </ul>
        </nav>
      </header>

      {/* Hero Section */}
      <section className="container hero">
        <div className="hero-tag">
          Research tracker and note library
        </div>
        <h1>
          Save browser research to a <br />
          searchable <span>node graph</span>
        </h1>
        <p>
          TaskRebuild logs open tabs by task, groups related links, builds relationship graphs, and keeps notes queryable after you close the browser.
        </p>

        <div className="hero-actions">
          <a
            href="https://github.com/mukeshv-tech/Taskrebulid/tree/main/taskrebuild/extension"
            target="_blank"
            rel="noreferrer"
            className="btn-primary"
          >
            Install extension
          </a>
          <a
            href="https://taskrebulid.onrender.com/docs"
            target="_blank"
            rel="noreferrer"
            className="btn-secondary"
          >
            API docs
          </a>
        </div>
      </section>

      {/* Feature Grid */}
      <section id="features" className="container features-section">
        <div className="section-title">
          <h2>Features</h2>
          <p>Tools to collect, index, and query web research.</p>
        </div>

        <div className="feature-grid">
          <div className="feature-card">
            <h3>Notes</h3>
            <p>Save notes and page excerpts tied to your active task.</p>
          </div>

          <div className="feature-card">
            <h3>Graph</h3>
            <p>Map tasks, pages, and concepts into nodes and edges using Gemini 3.1 Pro.</p>
          </div>

          <div className="feature-card">
            <h3>Hybrid search</h3>
            <p>Combines 3,072-dimension pgvector embeddings with PostgreSQL trigram search via reciprocal rank fusion.</p>
          </div>

          <div className="feature-card">
            <h3>Markdown paths</h3>
            <p>Exports graph relationships as ordered Markdown files with prerequisites.</p>
          </div>

          <div className="feature-card">
            <h3>URL health check</h3>
            <p>Runs scheduled checks on saved links for 404 responses and TLS errors.</p>
          </div>

          <div className="feature-card">
            <h3>Per-user isolation</h3>
            <p>PostgreSQL row-level security scopes all table queries to your Supabase auth id.</p>
          </div>
        </div>
      </section>

      {/* Architecture Section */}
      <section id="architecture" className="architecture-section">
        <div className="container">
          <div className="section-title">
            <h2>Architecture</h2>
            <p>Data moves from the browser extension to FastAPI, then persists in PostgreSQL.</p>
          </div>

          <div className="arch-boxes">
            <div className="arch-box">
              <h4>Browser extension</h4>
              <p>React 18 interface with background service worker tab listeners.</p>
            </div>

            <div className="arch-arrow">→</div>

            <div className="arch-box">
              <h4>FastAPI service</h4>
              <p>Async API for search indexing, graph generation, and AI routing.</p>
            </div>

            <div className="arch-arrow">→</div>

            <div className="arch-box">
              <h4>PostgreSQL</h4>
              <p>Supabase database with pgvector, trigrams, and row-level security.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer>
        <div className="container">
          <p>© 2026 TaskRebuild. MIT License.</p>
          <p style={{ marginTop: '6px' }}>
            Built with React, FastAPI, Supabase, and Gemini. Hosted on <a href="https://taskrebulid.onrender.com/docs" target="_blank" rel="noreferrer">Render</a>.
          </p>
        </div>
      </footer>
    </>
  );
};

export default App;
