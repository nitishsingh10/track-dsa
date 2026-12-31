"use client";

import type { ReactNode } from "react";
import { resolveSkeletonVariant, type SkeletonVariant } from "@/lib/workspace-view";

const VIEW_LABELS: Record<SkeletonVariant, string> = {
  pending: "Loading workspace",
  overview: "Loading overview dashboard",
  leaderboard: "Loading leaderboard",
  topics: "Loading topics",
  questions: "Loading questions",
  profile: "Loading profile",
};

function WorkspaceShellSkeleton({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="template-frame skeleton-stage" aria-busy="true" aria-label={label}>
      <aside className="left-sidebar" aria-hidden="true">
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
        <header className="template-topbar" aria-hidden="true">
          <div className="topbar-left">
            <span className="skeleton-block skeleton-breadcrumb" />
          </div>
          <div className="top-actions">
            <span className="skeleton-block skeleton-search" />
            <span className="skeleton-block skeleton-pill" />
            <span className="skeleton-block skeleton-pill" />
          </div>
        </header>

        {children}
      </div>
    </div>
  );
}

function PendingSkeletonContent() {
  return (
    <div className="template-body view-frame is-subview" aria-hidden="true">
      <div className="skeleton-pending-stage">
        <span className="skeleton-block skeleton-title-lg" />
        <span className="skeleton-block skeleton-line-sm" style={{ maxWidth: 280 }} />
        <span className="skeleton-block skeleton-pending-card" />
      </div>
    </div>
  );
}

function OverviewSkeletonContent() {
  return (
    <>
      <section className="hero-bento-shell" aria-hidden="true">
        <div className="hero-bento-grid">
          <div className="hero-portal-col">
            <div className="weekly-hero-board skeleton-panel-pad">
              <div className="skeleton-row-between">
                <span className="skeleton-block skeleton-title-lg" />
                <span className="skeleton-block skeleton-pill-sm" />
              </div>
              <div className="skeleton-stack-md">
                {Array.from({ length: 4 }, (_, idx) => (
                  <span key={idx} className="skeleton-block skeleton-leader-row" />
                ))}
              </div>
            </div>
          </div>

          <div className="hero-right-col">
            <span className="skeleton-block skeleton-bento-mid" />
            <span className="skeleton-block skeleton-bento-tall" />
          </div>
        </div>
      </section>

      <div className="template-body" aria-hidden="true">
        <div className="stats-grid">
          {Array.from({ length: 4 }, (_, idx) => (
            <div key={idx} className="panel skeleton-stat-card">
              <span className="skeleton-block skeleton-icon-sq" />
              <span className="skeleton-block skeleton-stat-num" />
              <span className="skeleton-block skeleton-line-sm" />
            </div>
          ))}
        </div>
        <span className="skeleton-block skeleton-chart-panel" />
      </div>
    </>
  );
}

function LeaderboardSkeletonContent() {
  return (
    <div className="template-body view-frame is-subview" aria-hidden="true">
      <div className="lb-stage skeleton-lb-stage">
        {/* Heading + Weekly / All-Time toggle */}
        <section className="panel skeleton-panel-pad">
          <div className="skeleton-row-between skeleton-wrap">
            <div className="skeleton-stack-sm">
              <span className="skeleton-block skeleton-kicker" />
              <span className="skeleton-block skeleton-title-lg" />
              <span className="skeleton-block skeleton-line-sm" style={{ width: 260, maxWidth: "100%" }} />
            </div>
            <div className="skeleton-toggle-group">
              <span className="skeleton-block skeleton-pill" />
              <span className="skeleton-block skeleton-pill" />
            </div>
          </div>

          {/* Live refresh status strip */}
          <div className="skeleton-lb-status">
            <span className="skeleton-block skeleton-pill-sm" />
            <span className="skeleton-block skeleton-line-sm" style={{ width: 170 }} />
          </div>

          {/* Week navigation */}
          <div className="skeleton-lb-week-nav">
            <span className="skeleton-block skeleton-icon-sq" />
            <span className="skeleton-block skeleton-week-pill" />
            <span className="skeleton-block skeleton-icon-sq" />
          </div>
        </section>

        {/* Horizontal staircase scorecards (4-card fit grid) */}
        <LeaderboardSkeleton />

        {/* Daily Workload Target section placeholder */}
        <section className="panel skeleton-panel-pad skeleton-target-card">
          <div className="skeleton-row-between skeleton-wrap">
            <div className="skeleton-stack-sm">
              <span className="skeleton-block skeleton-kicker" />
              <span className="skeleton-block skeleton-line-md" style={{ width: 210 }} />
            </div>
            <span className="skeleton-block skeleton-pill" />
          </div>
          <div className="skeleton-target-row">
            <span className="skeleton-block skeleton-target-input" />
            <span className="skeleton-block skeleton-pill" />
          </div>
          <span className="skeleton-block skeleton-line-sm" style={{ maxWidth: 340 }} />
        </section>
      </div>
    </div>
  );
}

function TopicsSkeletonContent() {
  return (
    <div className="template-body view-frame is-subview" aria-hidden="true">
      <div className="skeleton-stack-lg">
        <div className="panel skeleton-topic-banner">
          <div className="skeleton-row-between skeleton-wrap">
            <div className="skeleton-stack-sm">
              <span className="skeleton-block skeleton-kicker" />
              <span className="skeleton-block skeleton-title-lg" />
            </div>
            <span className="skeleton-block skeleton-pill-sm" />
          </div>
          <span className="skeleton-block skeleton-progress-bar" />
        </div>

        <div className="skeleton-topic-filters">
          <span className="skeleton-block skeleton-filter-pill" />
          <span className="skeleton-block skeleton-filter-pill" />
          <span className="skeleton-block skeleton-filter-pill" />
          <span className="skeleton-block skeleton-filter-pill" />
          <span className="skeleton-block skeleton-search-flex" />
        </div>

        <div className="topics-grid">
          {Array.from({ length: 6 }, (_, idx) => (
            <div key={idx} className="panel skeleton-topic-card">
              <div className="skeleton-row-between">
                <span className="skeleton-block skeleton-icon-sq" />
                <span className="skeleton-block skeleton-pill-sm" style={{ width: 64 }} />
              </div>
              <span className="skeleton-block skeleton-line-md" style={{ width: "68%" }} />
              <span className="skeleton-block skeleton-line-sm" style={{ width: "48%" }} />
              <span className="skeleton-block skeleton-progress-bar" />
              <span className="skeleton-block skeleton-line-sm" style={{ width: "80%" }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function QuestionsSkeletonContent() {
  return (
    <div className="template-body view-frame is-subview" aria-hidden="true">
      <div className="skeleton-stack-lg">
        <div className="skeleton-stack-sm">
          <span className="skeleton-block skeleton-kicker" />
          <span className="skeleton-block skeleton-title-lg" />
          <span className="skeleton-block skeleton-line-sm" style={{ maxWidth: 320 }} />
        </div>

        <section className="panel questions-panel">
          <div className="question-toolbar">
            <div className="skeleton-toggle-group">
              <span className="skeleton-block skeleton-pill" />
              <span className="skeleton-block skeleton-pill" />
              <span className="skeleton-block skeleton-pill" />
            </div>
            <div className="skeleton-toggle-group">
              <span className="skeleton-block skeleton-search" />
              <span className="skeleton-block skeleton-pill" />
            </div>
          </div>
          <div className="skeleton-table-body">
            {Array.from({ length: 8 }, (_, idx) => (
              <span key={idx} className="skeleton-block skeleton-table-row" />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function ProfileSkeletonContent() {
  return (
    <div className="template-body view-frame is-subview" aria-hidden="true">
      <div className="skeleton-stack-lg">
        <section className="panel skeleton-profile-hero">
          <span className="skeleton-block skeleton-avatar-circle" />
          <div className="skeleton-stack-sm" style={{ flex: 1, minWidth: 180 }}>
            <span className="skeleton-block skeleton-title-lg" style={{ width: 200 }} />
            <span className="skeleton-block skeleton-line-sm" style={{ width: "70%", maxWidth: 340 }} />
            <span className="skeleton-block skeleton-pill-sm" />
          </div>
          <div className="skeleton-profile-stats">
            <span className="skeleton-block skeleton-stat-num" />
            <span className="skeleton-block skeleton-stat-num" />
          </div>
        </section>

        <div className="skeleton-toggle-group">
          <span className="skeleton-block skeleton-pill" />
          <span className="skeleton-block skeleton-pill" />
          <span className="skeleton-block skeleton-pill" />
        </div>

        <span className="skeleton-block skeleton-chart-panel" />
        <span className="skeleton-block skeleton-chart-panel" style={{ height: 180 }} />
      </div>
    </div>
  );
}

export function WorkspaceSkeleton({
  view = "overview",
}: {
  view?: SkeletonVariant;
}) {
  const variant = resolveSkeletonVariant(view);
  return (
    <WorkspaceShellSkeleton label={VIEW_LABELS[variant]}>
      {variant === "leaderboard" ? (
        <LeaderboardSkeletonContent />
      ) : variant === "topics" ? (
        <TopicsSkeletonContent />
      ) : variant === "questions" ? (
        <QuestionsSkeletonContent />
      ) : variant === "profile" ? (
        <ProfileSkeletonContent />
      ) : variant === "overview" ? (
        <OverviewSkeletonContent />
      ) : (
        <PendingSkeletonContent />
      )}
    </WorkspaceShellSkeleton>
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
    <div className="lb-staircase-scroll" aria-busy="true" aria-label="Loading leaderboard scorecards">
      <div
        className="lb-staircase-track is-fit-grid"
        style={{ "--lb-count": 4 } as React.CSSProperties}
      >
        {Array.from({ length: 4 }, (_, idx) => (
          <div key={idx} className="lb-stair-slot">
            <div
              className="lb-stair-card skeleton-lb-card"
              style={{ minHeight: `${Math.round(396 - idx * 22)}px` }}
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
