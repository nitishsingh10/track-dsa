"use client";

import { ArrowUpRight, Award, CalendarDays, Clock, HelpCircle, Trophy, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { computeAllTimeScore, computeWeeklyScore, SCORE_WEIGHTS } from "@/lib/scoring";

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
  streak?: number;
  score?: number;
  weekly_score?: number;
  initials?: string;
  accent?: string;
};

type BoardPeriod = "all-time" | "weekly";

interface MovableLeaderboardProps {
  members: LeaderboardMember[];
  currentUsername?: string;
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

function secondsUntilNextProfileRefresh(nowMs: number) {
  const now = new Date(nowMs);
  const next = new Date(nowMs);
  const minute = now.getUTCMinutes();
  if (minute < 17) next.setUTCMinutes(17, 0, 0);
  else if (minute < 47) next.setUTCMinutes(47, 0, 0);
  else next.setUTCHours(now.getUTCHours() + 1, 17, 0, 0);
  return Math.max(0, Math.ceil((next.getTime() - nowMs) / 1000));
}

function formatCountdown(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return hours
    ? `${hours}h ${String(minutes).padStart(2, "0")}m`
    : `${minutes}m ${String(seconds).padStart(2, "0")}s`;
}

export default function MovableLeaderboard({
  members,
  currentUsername,
  onInspectMember,
}: MovableLeaderboardProps) {
  const [boardPeriod, setBoardPeriod] = useState<BoardPeriod>("all-time");
  const [showScoreInfo, setShowScoreInfo] = useState(false);
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const interval = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const nextRefreshIn =
    nowMs === null ? "—" : formatCountdown(secondsUntilNextProfileRefresh(nowMs));

  const ranked = useMemo(() => {
    const withScore = members.map((m) => ({
      ...m,
      score: m.score ?? computeAllTimeScore(m),
      weeklyScore: m.weekly_score ?? computeWeeklyScore(m),
    }));
    withScore.sort((a, b) => {
      if (boardPeriod === "weekly") {
        return (
          b.weeklyScore - a.weeklyScore ||
          (b.solved_this_week ?? 0) - (a.solved_this_week ?? 0) ||
          b.score - a.score ||
          a.display_name.localeCompare(b.display_name)
        );
      }
      return (
        b.score - a.score ||
        b.solved_count - a.solved_count ||
        a.display_name.localeCompare(b.display_name)
      );
    });
    return withScore.map((item, idx) => ({ ...item, rank: idx + 1 }));
  }, [members, boardPeriod]);

  const activeScores = ranked.map((m) => (boardPeriod === "weekly" ? m.weeklyScore : m.score));
  const topScore = activeScores.length ? Math.max(...activeScores) : 0;
  const minScore = activeScores.length ? Math.min(...activeScores) : 0;

  return (
    <div className="lb-page">
      <section className="lb-toolbar-card">
        <div className="lb-toolbar-top">
          <div className="lb-title-wrap">
            <h1>
              {boardPeriod === "weekly" ? "Weekly " : "Community "}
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
                  <strong>
                    {boardPeriod === "weekly" ? "Weekly Scoring Rules" : "All-Time Scoring Rules"}
                  </strong>
                  <span>
                    {`Easy ${SCORE_WEIGHTS.easy} pts · Medium ${SCORE_WEIGHTS.medium} pts · Hard ${SCORE_WEIGHTS.hard} pts`}
                  </span>
                  <small>
                    {boardPeriod === "weekly"
                      ? `Weekly Score = Weekly Difficulty Pts + (Streak × ${SCORE_WEIGHTS.streakWeeklyBonus}).`
                      : `All-Time Score = Difficulty Pts + (This Week × ${SCORE_WEIGHTS.weeklySolveBonus}) + (Streak × ${SCORE_WEIGHTS.streakAllTimeBonus}).`}
                  </small>
                </div>
              )}
            </div>
          </div>

          <div className="lb-meta-pills">
            <span
              className="lb-status-pill"
              role="timer"
              title="Scheduled for :17 and :47 UTC. GitHub Actions may delay a scheduled run."
              aria-label={`Next scheduled profile refresh in ${nextRefreshIn}`}
            >
              <Clock size={12} />
              <span>Next profile refresh</span>
              <strong>{nextRefreshIn}</strong>
            </span>
            <span className="lb-status-pill">
              <Users size={12} />
              <span>Members</span>
              <strong>{ranked.length}</strong>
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
      </section>

      <section className="lb-staircase-stage" aria-label="Horizontal staircase leaderboard">
        {ranked.length ? (
          <div className="lb-staircase-scroll">
            <div className="lb-staircase-track" role="list">
              {ranked.map((person, index) => {
                const activeScore = boardPeriod === "weekly" ? person.weeklyScore : person.score;
                const rankRatio = ranked.length > 1 ? index / (ranked.length - 1) : 0;
                const scoreDrop =
                  topScore > minScore
                    ? 1 - (activeScore - minScore) / (topScore - minScore)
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
                const progressRatio = topScore > 0 ? Math.max(0.18, activeScore / topScore) : 1;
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
                      aria-label={`Rank ${person.rank}, ${person.display_name}, ${boardPeriod === "weekly" ? "weekly score" : "score"} ${boardPeriod === "weekly" ? person.weeklyScore.toFixed(0) : person.score.toFixed(2)}. Click to inspect profile.`}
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
                          {boardPeriod === "weekly" && typeof person.weekly_easy === "number" ? (
                            <>
                              <span><strong>{person.weekly_easy}</strong>E</span>
                              <span className="lb-stat-dot" aria-hidden="true" />
                              <span><strong>{person.weekly_medium ?? 0}</strong>M</span>
                              <span className="lb-stat-dot" aria-hidden="true" />
                              <span><strong>{person.weekly_hard ?? 0}</strong>H</span>
                              <span className="lb-stat-dot" aria-hidden="true" />
                              <span><strong>+{person.solved_this_week ?? 0}</strong> wk</span>
                            </>
                          ) : typeof person.easy_count === "number" ? (
                            <>
                              <span><strong>{person.easy_count}</strong>E</span>
                              <span className="lb-stat-dot" aria-hidden="true" />
                              <span><strong>{person.medium_count ?? 0}</strong>M</span>
                              <span className="lb-stat-dot" aria-hidden="true" />
                              <span><strong>{person.hard_count ?? 0}</strong>H</span>
                              <span className="lb-stat-dot" aria-hidden="true" />
                              <span><strong>{person.streak ?? 0}d</strong> streak</span>
                            </>
                          ) : (
                            <>
                              <span><strong>{person.solved_count}</strong> solved</span>
                              <span className="lb-stat-dot" aria-hidden="true" />
                              <span><strong>+{person.solved_this_week ?? 0}</strong> wk</span>
                              <span className="lb-stat-dot" aria-hidden="true" />
                              <span><strong>{person.streak ?? 0}d</strong> streak</span>
                            </>
                          )}
                        </div>

                        <div className="lb-score-box">
                          <span>{boardPeriod === "weekly" ? "WEEKLY SCORE" : "SCORE"}</span>
                          <strong>
                            {boardPeriod === "weekly"
                              ? person.weeklyScore.toFixed(0)
                              : person.score.toFixed(2)}
                          </strong>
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
          <span>Highest score on left · Click any card to inspect solving activity</span>
          <span>{boardPeriod === "weekly" ? "Weekly rankings" : "All-time rankings"}</span>
        </div>
      </section>
    </div>
  );
}
