"use client";

export function WorkspaceSkeleton() {
  return (
    <div className="template-frame skeleton-stage" aria-busy="true" aria-label="Loading workspace">
      <aside className="left-sidebar">
        <div className="sidebar-head">
          <span className="skeleton-block skeleton-brand" />
        </div>
        <div className="sidebar-label">WORKSPACE</div>
        <div className="skeleton-nav-list">
          {Array.from({ length: 5 }, (_, idx) => (
            <span key={idx} className="skeleton-block skeleton-nav-item" />
          ))}
        </div>
        <div className="sidebar-divider" />
        <div className="sidebar-label">YOUR PLATFORMS</div>
        <div className="skeleton-nav-list">
          {Array.from({ length: 3 }, (_, idx) => (
            <span key={idx} className="skeleton-block skeleton-nav-item" />
          ))}
        </div>
        <div className="sidebar-spacer" />
        <span className="skeleton-block skeleton-tip-card" />
        <span className="skeleton-block skeleton-user-pill" />
      </aside>

      <div className="template-main">
        <header className="template-topbar">
          <div className="topbar-left">
            <span className="skeleton-block skeleton-breadcrumb" />
          </div>
          <div className="top-actions">
            <span className="skeleton-block skeleton-search" />
            <span className="skeleton-block skeleton-pill" />
            <span className="skeleton-block skeleton-pill" />
          </div>
        </header>

        <section className="hero-bento-shell">
          <div className="hero-bento-grid">
            <div className="hero-portal-col">
              <div className="weekly-hero-board skeleton-panel-pad">
                <div className="skeleton-row-between">
                  <span className="skeleton-block skeleton-title-lg" />
                  <span className="skeleton-block skeleton-pill-sm" />
                </div>
                <div className="skeleton-stack-md">
                  {Array.from({ length: 5 }, (_, idx) => (
                    <span key={idx} className="skeleton-block skeleton-leader-row" />
                  ))}
                </div>
              </div>
              <span className="skeleton-block skeleton-dock" />
            </div>

            <div className="hero-right-col">
              <span className="skeleton-block skeleton-bento-tall" />
              <span className="skeleton-block skeleton-bento-mid" />
              <span className="skeleton-block skeleton-bento-strip" />
            </div>
          </div>
        </section>

        <div className="template-body">
          <div className="stats-grid">
            {Array.from({ length: 4 }, (_, idx) => (
              <div key={idx} className="panel skeleton-stat-card">
                <span className="skeleton-block skeleton-icon-sq" />
                <span className="skeleton-block skeleton-stat-num" />
                <span className="skeleton-block skeleton-line-sm" />
              </div>
            ))}
          </div>
          <div className="dashboard-grid main-grid">
            <span className="skeleton-block skeleton-chart-panel" />
            <span className="skeleton-block skeleton-chart-panel" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function HomeSkeleton() {
  return (
    <div className="home-frame skeleton-stage" aria-busy="true" aria-label="Loading home page">
      <header className="admin-topbar">
        <span className="skeleton-block skeleton-brand" />
        <div className="top-actions">
          <span className="skeleton-block skeleton-pill" />
          <span className="skeleton-block skeleton-pill" />
        </div>
      </header>
      <section className="home-hero-panel panel skeleton-home-hero">
        <span className="skeleton-block skeleton-pill-sm" />
        <span className="skeleton-block skeleton-hero-h1" />
        <span className="skeleton-block skeleton-hero-h1 short" />
        <span className="skeleton-block skeleton-line-md" />
        <div className="skeleton-home-actions">
          <span className="skeleton-block skeleton-cta" />
          <span className="skeleton-block skeleton-pill" />
        </div>
      </section>
      <section className="home-feature-grid">
        {Array.from({ length: 4 }, (_, idx) => (
          <div key={idx} className="panel skeleton-feature-card">
            <span className="skeleton-block skeleton-icon-sq" />
            <span className="skeleton-block skeleton-line-md" />
            <span className="skeleton-block skeleton-line-sm" />
          </div>
        ))}
      </section>
    </div>
  );
}

export function LeaderboardSkeleton() {
  return (
    <div className="lb-staircase-scroll" aria-busy="true" aria-label="Loading leaderboard">
      <div className="lb-staircase-track">
        {Array.from({ length: 5 }, (_, idx) => (
          <div key={idx} className="lb-stair-slot">
            <div
              className="lb-stair-card skeleton-lb-card"
              style={{ minHeight: `${Math.round(416 - idx * 20)}px` }}
            >
              <span className="skeleton-block skeleton-avatar-circle" />
              <span className="skeleton-block skeleton-line-md" />
              <span className="skeleton-block skeleton-pill-sm" />
              <span className="skeleton-block skeleton-score-box" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
