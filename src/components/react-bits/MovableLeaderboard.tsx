"use client";

import {
  AlertTriangle,
  ArrowUpRight,
  Award,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Coffee,
  HelpCircle,
  RefreshCw,
  Trophy,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { computeAllTimeScore, getWeekBoundsIST, SCORE_WEIGHTS } from "@/lib/scoring";
import type { RefreshStatusSummary } from "@/lib/platform-batch-sync";
import DailyTargetPanel from "@/components/ui/DailyTargetPanel";

export type LeaderboardMember = {
  id?: string;
  display_name: string;
  leetcode_username?: string;
  solved_count: number;
  solved_this_week?: number;
  easy_count?: number;
  medium_count?: number;
  hard_count?: number;
  weekly_easy?: number;
  weekly_medium?: number;
  weekly_hard?: number;
  missing_difficulty_count?: number;
  streak?: number;
  score?: number;
  weekly_score?: number;
  rank?: number;
  initials?: string;
  accent?: string;
};

type WeeklyRankingItem = {
  id: string;
  display_name: string;
  leetcode_username: string;
  gfg_username: string;
  hasPlatformConnected: boolean;
  weeklyPoints: number;
  completedDays: number;
  evaluatedDays: number;
  missedDays: number;
  missedActualWorkload: number;
  missedTargetWorkload: number;
  missedCompletionPct: number | null;
  rank: number;
  hasConsequence: boolean;
  syncIncomplete: boolean;
  activeTargetToday: number | null;
  pendingTargetTomorrow: number | null;
  dailyBreakdown: {
    date: string;
    target: number | null;
    actual: number;
    weeklyPoint: 0 | 1;
    status: "met" | "missed" | "pending" | "no_target" | "sync_incomplete" | "no_platform";
  }[];
};

type WeekOption = {
  weekStart: string;
  weekEnd: string;
  isCurrent: boolean;
};

type BoardPeriod = "all-time" | "weekly";

interface MovableLeaderboardProps {
  members: LeaderboardMember[];
  currentUsername?: string;
  isSignedIn?: boolean;
  refreshStatus?: RefreshStatusSummary | null;
  refreshTick?: number;
  isRefreshing?: boolean;
  onRefreshLeaderboard?: () => void;
  onInspectMember: (member: LeaderboardMember) => void;
}

function memberInitials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "DS"
  );
}

export function computeMemberScore(member: LeaderboardMember): number {
  return member.score ?? computeAllTimeScore(member);
}

function formatTimestampIST(iso?: string | null) {
  if (!iso) return "Never";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

function formatWeekRange(weekStart: string, weekEnd: string) {
  const fmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
  return `${fmt.format(new Date(`${weekStart}T12:00:00Z`))} – ${fmt.format(new Date(`${weekEnd}T12:00:00Z`))}`;
}

export default function MovableLeaderboard({
  members,
  currentUsername,
  isSignedIn = false,
  refreshStatus,
  refreshTick = 0,
  isRefreshing = false,
  onRefreshLeaderboard,
  onInspectMember,
}: MovableLeaderboardProps) {
  const [boardPeriod, setBoardPeriod] = useState<BoardPeriod>("all-time");
  const [showScoreInfo, setShowScoreInfo] = useState(false);

  // Weekly consistency state (independent from All-Time overall points)
  const currentBounds = useMemo(() => getWeekBoundsIST(), []);
  const [selectedWeekStart, setSelectedWeekStart] = useState<string>(currentBounds.weekStart);
  const [availableWeeks, setAvailableWeeks] = useState<WeekOption[]>([
    { weekStart: currentBounds.weekStart, weekEnd: currentBounds.weekEnd, isCurrent: true },
  ]);
  const [weeklyData, setWeeklyData] = useState<WeeklyRankingItem[] | null>(null);
  const [weeklyLoading, setWeeklyLoading] = useState(false);
  const [weeklyRefreshStatus, setWeeklyRefreshStatus] = useState<RefreshStatusSummary | null>(null);
  const [weeklyFinalized, setWeeklyFinalized] = useState(false);

  const loadWeeklyLeaderboard = useCallback(
    async (weekStart: string) => {
      if (!isSignedIn) return;
      setWeeklyLoading(true);
      try {
        const res = await fetch(`/api/weekly-leaderboard?weekStart=${encodeURIComponent(weekStart)}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = await res.json();
        setWeeklyData(json.rankings ?? []);
        if (Array.isArray(json.availableWeeks) && json.availableWeeks.length > 0) {
          setAvailableWeeks(json.availableWeeks);
        }
        setWeeklyFinalized(Boolean(json.isFinalized));
        if (json.refreshStatus) setWeeklyRefreshStatus(json.refreshStatus);
      } finally {
        setWeeklyLoading(false);
      }
    },
    [isSignedIn],
  );

  useEffect(() => {
    if (boardPeriod === "weekly" && isSignedIn) {
      void loadWeeklyLeaderboard(selectedWeekStart);
    }
  }, [boardPeriod, selectedWeekStart, isSignedIn, refreshTick, loadWeeklyLeaderboard]);

  const effectiveRefresh = weeklyRefreshStatus ?? refreshStatus ?? null;
  const syncingNow = isRefreshing || effectiveRefresh?.status === "running";

  // Overall (All-Time) ranked list with competition ranking
  const rankedOverall = useMemo(() => {
    const withScore = members.map((m) => ({
      ...m,
      score: m.score ?? computeAllTimeScore(m),
    }));
    withScore.sort(
      (a, b) =>
        b.score - a.score ||
        b.solved_count - a.solved_count ||
        a.display_name.localeCompare(b.display_name),
    );
    return withScore.map((item, idx) => {
      const firstMatchIdx = withScore.findIndex((x) => x.score === item.score);
      return { ...item, rank: firstMatchIdx >= 0 ? firstMatchIdx + 1 : idx + 1 };
    });
  }, [members]);

  // Fallback demo weekly consistency items when signed out
  const demoWeeklyRankings = useMemo<WeeklyRankingItem[]>(() => {
    const sample: Omit<WeeklyRankingItem, "rank" | "hasConsequence">[] = [
      { id: "d1", display_name: "Priya Sharma", leetcode_username: "priyasharma", gfg_username: "", hasPlatformConnected: true, weeklyPoints: 7, completedDays: 7, evaluatedDays: 7, missedDays: 0, missedActualWorkload: 0, missedTargetWorkload: 0, missedCompletionPct: null, syncIncomplete: false, activeTargetToday: 10, pendingTargetTomorrow: null, dailyBreakdown: [] },
      { id: "d2", display_name: "Alex Morgan", leetcode_username: "alexmorgan", gfg_username: "", hasPlatformConnected: true, weeklyPoints: 7, completedDays: 7, evaluatedDays: 7, missedDays: 0, missedActualWorkload: 0, missedTargetWorkload: 0, missedCompletionPct: null, syncIncomplete: false, activeTargetToday: 10, pendingTargetTomorrow: null, dailyBreakdown: [] },
      { id: "d3", display_name: "Rahul Verma", leetcode_username: "rahulv", gfg_username: "", hasPlatformConnected: true, weeklyPoints: 5, completedDays: 5, evaluatedDays: 7, missedDays: 2, missedActualWorkload: 15, missedTargetWorkload: 20, missedCompletionPct: 75, syncIncomplete: false, activeTargetToday: 10, pendingTargetTomorrow: null, dailyBreakdown: [] },
      { id: "d4", display_name: "Maya Patel", leetcode_username: "mayapatel", gfg_username: "", hasPlatformConnected: true, weeklyPoints: 5, completedDays: 5, evaluatedDays: 7, missedDays: 2, missedActualWorkload: 10, missedTargetWorkload: 20, missedCompletionPct: 50, syncIncomplete: false, activeTargetToday: 10, pendingTargetTomorrow: null, dailyBreakdown: [] },
      { id: "d5", display_name: "Sam Chen", leetcode_username: "samcodes", gfg_username: "", hasPlatformConnected: true, weeklyPoints: 3, completedDays: 3, evaluatedDays: 7, missedDays: 4, missedActualWorkload: 18, missedTargetWorkload: 40, missedCompletionPct: 45, syncIncomplete: false, activeTargetToday: 10, pendingTargetTomorrow: null, dailyBreakdown: [] },
    ];
    return [
      { ...sample[0], rank: 1, hasConsequence: false },
      { ...sample[1], rank: 1, hasConsequence: false },
      { ...sample[2], rank: 3, hasConsequence: false },
      { ...sample[3], rank: 4, hasConsequence: true },
      { ...sample[4], rank: 5, hasConsequence: true },
    ];
  }, []);

  const rankedWeekly = isSignedIn ? (weeklyData ?? []) : demoWeeklyRankings;
  const currentWeekIdx = availableWeeks.findIndex((w) => w.weekStart === selectedWeekStart);
  const selectedWeekObj = availableWeeks[currentWeekIdx] ?? {
    weekStart: currentBounds.weekStart,
    weekEnd: currentBounds.weekEnd,
    isCurrent: true,
  };

  const consequenceMembers = rankedWeekly.filter((m) => m.hasConsequence);

  const activeCount = boardPeriod === "weekly" ? rankedWeekly.length : rankedOverall.length;
  const topOverall = rankedOverall.length ? Math.max(...rankedOverall.map((m) => m.score)) : 0;
  const minOverall = rankedOverall.length ? Math.min(...rankedOverall.map((m) => m.score)) : 0;

  return (
    <div className="lb-page">
      <section className="lb-toolbar-card">
        <div className="lb-toolbar-top">
          <div className="lb-title-wrap">
            <h1>
              {boardPeriod === "weekly" ? "Weekly " : "Overall "}
              <span className="lb-title-accent">Leaderboard</span>
            </h1>
            <div className="lb-help-wrap">
              <button
                type="button"
                className="lb-help-btn"
                aria-label="How leaderboard score is calculated"
                aria-expanded={showScoreInfo}
                onClick={() => setShowScoreInfo((v) => !v)}
              >
                <HelpCircle size={15} />
              </button>
              {showScoreInfo && (
                <div className="lb-help-popover" role="status">
                  {boardPeriod === "weekly" ? (
                    <>
                      <strong>Weekly Consistency Rules (Mon–Sun IST)</strong>
                      <span>1 pt per day your first-solve workload ≥ locked daily target (max 7).</span>
                      <small>
                        Ranked by completed target-days, then weighted missed-day completion %. Ties share rank; bottom 2 positions (including ties) owe a group treat.
                      </small>
                    </>
                  ) : (
                    <>
                      <strong>Overall Scoring Rules (Cumulative)</strong>
                      <span>
                        {`Easy ${SCORE_WEIGHTS.easy} pt · Medium ${SCORE_WEIGHTS.medium} pts · Hard ${SCORE_WEIGHTS.hard} pts`}
                      </span>
                      <small>
                        First-solve-only across LeetCode &amp; GeeksforGeeks. Overall points never reset weekly.
                      </small>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="lb-meta-pills">
            <span className="lb-status-pill" aria-live="polite">
              <span className="lb-live-dot" aria-hidden="true" />
              <span>Feed</span>
              <strong>{syncingNow ? "Syncing…" : "Live"}</strong>
            </span>
            <span className="lb-status-pill">
              <Users size={12} />
              <span>Members</span>
              <strong>{activeCount}</strong>
            </span>

            <div className="lb-period-tabs" role="tablist" aria-label="Leaderboard timeframe">
              <button
                type="button"
                role="tab"
                aria-selected={boardPeriod === "all-time"}
                className={`lb-period-tab ${boardPeriod === "all-time" ? "active" : ""}`}
                onClick={() => setBoardPeriod("all-time")}
              >
                <Trophy size={13} />
                <span>All-Time</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={boardPeriod === "weekly"}
                className={`lb-period-tab ${boardPeriod === "weekly" ? "active" : ""}`}
                onClick={() => setBoardPeriod("weekly")}
              >
                <CalendarDays size={13} />
                <span>Weekly</span>
              </button>
            </div>
          </div>
        </div>

        {/* Live dynamic refresh strip */}
        <div className="lb-refresh-strip" aria-label="Refresh status">
          <div className="lb-refresh-meta">
            <span>
              Status:{" "}
              <strong className={`lb-refresh-status is-${syncingNow ? "running" : effectiveRefresh?.status ?? "success"}`}>
                {syncingNow
                  ? "Syncing profiles…"
                  : effectiveRefresh?.status === "partial_failure"
                    ? "Partial Failure"
                    : effectiveRefresh?.status === "failed"
                      ? "Failed"
                      : "Live"}
              </strong>
            </span>
            <span>Last synced: <strong>{formatTimestampIST(effectiveRefresh?.lastSuccessfulAt ?? effectiveRefresh?.lastAttemptedAt)}</strong></span>
          </div>
          {isSignedIn && onRefreshLeaderboard && (
            <button
              type="button"
              className="lb-sync-now-btn"
              onClick={onRefreshLeaderboard}
              disabled={syncingNow}
            >
              <RefreshCw size={12} className={syncingNow ? "spin" : ""} />
              <span>{syncingNow ? "Syncing…" : "Sync now"}</span>
            </button>
          )}
        </div>

        {boardPeriod === "weekly" && (
          <div className="lb-week-nav">
            <button
              type="button"
              className="lb-week-btn"
              disabled={currentWeekIdx < 0 || currentWeekIdx >= availableWeeks.length - 1}
              onClick={() => {
                const next = availableWeeks[currentWeekIdx + 1];
                if (next) setSelectedWeekStart(next.weekStart);
              }}
              aria-label="Previous week"
            >
              <ChevronLeft size={14} />
            </button>
            <div className="lb-week-label">
              <CalendarDays size={13} />
              <strong>{formatWeekRange(selectedWeekObj.weekStart, selectedWeekObj.weekEnd)}</strong>
              <span className="lb-week-tag">
                {selectedWeekObj.isCurrent ? "Current Week (IST)" : weeklyFinalized ? "Finalized" : "Past Week"}
              </span>
            </div>
            <button
              type="button"
              className="lb-week-btn"
              disabled={currentWeekIdx <= 0}
              onClick={() => {
                const prev = availableWeeks[currentWeekIdx - 1];
                if (prev) setSelectedWeekStart(prev.weekStart);
              }}
              aria-label="Next week"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        )}
      </section>

      {boardPeriod === "all-time" ? (
        <section className="lb-staircase-stage" aria-label="Horizontal staircase overall leaderboard">
          {rankedOverall.length ? (
            <div className="lb-staircase-scroll">
              <div className="lb-staircase-track" role="list">
                {rankedOverall.map((person, index) => {
                  const activeScore = person.score;
                  const rankRatio = rankedOverall.length > 1 ? index / (rankedOverall.length - 1) : 0;
                  const scoreDrop =
                    topOverall > minOverall
                      ? 1 - (activeScore - minOverall) / (topOverall - minOverall)
                      : rankRatio;
                  const drop = rankRatio * 0.55 + scoreDrop * 0.45;
                  const cardHeight = Math.round(416 - drop * 88);

                  const isYou =
                    Boolean(currentUsername) && person.leetcode_username === currentUsername;
                  const rankClass =
                    person.rank === 1
                      ? "is-rank-1"
                      : person.rank === 2
                        ? "is-rank-2"
                        : person.rank === 3
                          ? "is-rank-3"
                          : "is-rank-rest";
                  const handleLabel = person.leetcode_username || "member";
                  const ringRadius = 46;
                  const circumference = 2 * Math.PI * ringRadius;
                  const progressRatio = topOverall > 0 ? Math.max(0.18, activeScore / topOverall) : 1;
                  const strokeDashoffset = circumference * (1 - progressRatio);

                  return (
                    <div
                      key={person.id ?? `${person.rank}-${person.display_name}`}
                      className="lb-stair-slot"
                      role="listitem"
                    >
                      <button
                        type="button"
                        className={`lb-stair-card ${rankClass} ${isYou ? "is-you" : ""}`}
                        style={{ minHeight: `${cardHeight}px` }}
                        onClick={() => onInspectMember(person)}
                        aria-label={`Rank ${person.rank}, ${person.display_name}, overall score ${person.score} points. Click to inspect profile.`}
                      >
                        <span className="lb-card-spotlight" aria-hidden="true" />

                        {person.rank <= 3 && (
                          <span className="lb-card-crest" aria-hidden="true">
                            {person.rank === 1 ? <Trophy size={16} /> : <Award size={15} />}
                          </span>
                        )}

                        <div className="lb-card-top">
                          <div className="lb-avatar-ring">
                            <svg className="lb-emblem-orbit" viewBox="0 0 112 112" aria-hidden="true">
                              <circle cx="56" cy="56" r={ringRadius + 5} className="lb-orbit-track" />
                              <circle
                                cx="56"
                                cy="56"
                                r={ringRadius}
                                className="lb-orbit-progress"
                                strokeDasharray={circumference}
                                strokeDashoffset={strokeDashoffset}
                              />
                            </svg>
                            <span className="lb-emblem-core">
                              <span className="lb-emblem-grid" aria-hidden="true" />
                              <strong>{person.initials ?? memberInitials(person.display_name)}</strong>
                            </span>
                            <span className="lb-rank-badge">{person.rank}</span>
                          </div>

                          <h2 className="lb-card-name">
                            <span>{person.display_name}</span>
                            {isYou && <i className="you-tag">YOU</i>}
                          </h2>

                          <span className="lb-handle-btn">
                            <span>@{handleLabel}</span>
                            <ArrowUpRight size={11} />
                          </span>
                        </div>

                        <div className="lb-card-bottom">
                          <div className="lb-mini-stats">
                            <span><strong>{person.easy_count ?? 0}</strong>E</span>
                            <span className="lb-stat-dot" aria-hidden="true" />
                            <span><strong>{person.medium_count ?? 0}</strong>M</span>
                            <span className="lb-stat-dot" aria-hidden="true" />
                            <span><strong>{person.hard_count ?? 0}</strong>H</span>
                            <span className="lb-stat-dot" aria-hidden="true" />
                            <span><strong>{person.streak ?? 0}d</strong> streak</span>
                          </div>

                          <div className="lb-score-box">
                            <span>OVERALL PTS</span>
                            <strong>{person.score}</strong>
                          </div>
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="panel empty-state">No ranked members available yet.</div>
          )}

          <div className="lb-staircase-foot">
            <span>Easy 1 pt · Medium 3 pts · Hard 5 pts · First-solve only (never resets)</span>
            <span>All-time overall rankings</span>
          </div>
        </section>
      ) : (
        <>
          <section className="lb-staircase-stage" aria-label="Weekly consistency staircase leaderboard">
            {weeklyLoading && !weeklyData ? (
              <div className="panel empty-state">Loading weekly consistency rankings…</div>
            ) : rankedWeekly.length ? (
              <div className="lb-staircase-scroll">
                <div className="lb-staircase-track" role="list">
                  {rankedWeekly.map((person, index) => {
                    const rankRatio = rankedWeekly.length > 1 ? index / (rankedWeekly.length - 1) : 0;
                    const scoreDrop = 1 - person.weeklyPoints / 7;
                    const drop = rankRatio * 0.4 + scoreDrop * 0.6;
                    const cardHeight = Math.round(416 - drop * 88);
                    const isYou =
                      Boolean(currentUsername) && person.leetcode_username === currentUsername;
                    const rankClass =
                      person.rank === 1
                        ? "is-rank-1"
                        : person.rank === 2
                          ? "is-rank-2"
                          : person.rank === 3
                            ? "is-rank-3"
                            : "is-rank-rest";
                    const handleLabel = person.leetcode_username || person.gfg_username || "member";
                    const ringRadius = 46;
                    const circumference = 2 * Math.PI * ringRadius;
                    const progressRatio = Math.max(0.14, person.weeklyPoints / 7);
                    const strokeDashoffset = circumference * (1 - progressRatio);

                    return (
                      <div
                        key={person.id}
                        className="lb-stair-slot"
                        role="listitem"
                      >
                        <button
                          type="button"
                          className={`lb-stair-card ${rankClass} ${isYou ? "is-you" : ""} ${person.hasConsequence ? "is-consequence" : ""}`}
                          style={{ minHeight: `${cardHeight}px` }}
                          onClick={() =>
                            onInspectMember({
                              id: person.id,
                              display_name: person.display_name,
                              leetcode_username: person.leetcode_username,
                              solved_count: 0,
                            })
                          }
                          aria-label={`Weekly rank ${person.rank}, ${person.display_name}, ${person.weeklyPoints} out of 7 consistency points${person.hasConsequence ? ", treat consequence" : ""}.`}
                        >
                          <span className="lb-card-spotlight" aria-hidden="true" />

                          {person.rank === 1 && (
                            <span className="lb-card-crest" aria-hidden="true">
                              <Trophy size={16} />
                            </span>
                          )}

                          <div className="lb-card-top">
                            <div className="lb-avatar-ring">
                              <svg className="lb-emblem-orbit" viewBox="0 0 112 112" aria-hidden="true">
                                <circle cx="56" cy="56" r={ringRadius + 5} className="lb-orbit-track" />
                                <circle
                                  cx="56"
                                  cy="56"
                                  r={ringRadius}
                                  className="lb-orbit-progress"
                                  strokeDasharray={circumference}
                                  strokeDashoffset={strokeDashoffset}
                                />
                              </svg>
                              <span className="lb-emblem-core">
                                <span className="lb-emblem-grid" aria-hidden="true" />
                                <strong>{memberInitials(person.display_name)}</strong>
                              </span>
                              <span className="lb-rank-badge">{person.rank}</span>
                            </div>

                            <h2 className="lb-card-name">
                              <span>{person.display_name}</span>
                              {isYou && <i className="you-tag">YOU</i>}
                            </h2>

                            <span className="lb-handle-btn">
                              <span>@{handleLabel}</span>
                              <ArrowUpRight size={11} />
                            </span>

                            {person.hasConsequence && (
                              <span className="lb-treat-badge">
                                <Coffee size={11} />
                                Treat Duty
                              </span>
                            )}
                            {person.syncIncomplete && (
                              <span className="lb-sync-warn-badge">
                                <AlertTriangle size={11} />
                                Sync incomplete
                              </span>
                            )}
                          </div>

                          <div className="lb-card-bottom">
                            <div className="lb-mini-stats">
                              <span><strong>{person.completedDays}</strong>/{person.evaluatedDays} days</span>
                              <span className="lb-stat-dot" aria-hidden="true" />
                              <span>
                                {person.missedCompletionPct !== null
                                  ? <><strong>{person.missedCompletionPct.toFixed(0)}%</strong> missed avg</>
                                  : person.missedDays === 0 && person.evaluatedDays > 0
                                    ? <strong>Perfect</strong>
                                    : <span>{person.hasPlatformConnected ? "No target" : "No handle"}</span>}
                              </span>
                            </div>

                            <div className="lb-score-box">
                              <span>WEEKLY PTS</span>
                              <strong>{person.weeklyPoints} / 7</strong>
                            </div>
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="panel empty-state">No weekly accountability data yet.</div>
            )}

            {consequenceMembers.length > 0 && (
              <div className="lb-consequence-banner" role="status">
                <Coffee size={15} />
                <div>
                  <strong>Friendly Treat Accountability:</strong>{" "}
                  <span>
                    {consequenceMembers.map((m) => m.display_name).join(", ")}{" "}
                    {consequenceMembers.length === 1 ? "is" : "are"} in the bottom two positions for this week.
                  </span>
                </div>
              </div>
            )}

            <div className="lb-staircase-foot">
              <span>Ranked by target-days met (max 7), then weighted missed-day completion %</span>
              <span>Separate from overall points</span>
            </div>
          </section>

          <DailyTargetPanel
            isSignedIn={isSignedIn}
            onTargetSaved={() => {
              if (isSignedIn) void loadWeeklyLeaderboard(selectedWeekStart);
            }}
          />
        </>
      )}
    </div>
  );
}
