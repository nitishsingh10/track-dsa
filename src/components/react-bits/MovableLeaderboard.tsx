"use client";

import { CalendarDays, Clock, HelpCircle, Trophy, Users } from "lucide-react";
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

      <section className="panel lb-board-panel" aria-label="Ranked member leaderboard">
        <div className="lb-uniform-head" aria-hidden="true">
          <span>Rank</span>
          <span>Member</span>
          <span className="lb-col-right">Solved</span>
          <span className="lb-col-right">Points</span>
        </div>

        <div className="lb-uniform-list" role="list">
          {ranked.length ? (
            ranked.map((person) => {
              const isYou =
                Boolean(currentUsername) && person.leetcode_username === currentUsername;
              const solvedValue =
                boardPeriod === "weekly" ? (person.solved_this_week ?? 0) : person.solved_count;
              const pointsValue =
                boardPeriod === "weekly" ? person.weeklyScore.toFixed(0) : person.score.toFixed(2);

              return (
                <button
                  key={person.id ?? `${person.rank}-${person.display_name}`}
                  type="button"
                  role="listitem"
                  className={`lb-uniform-row ${isYou ? "is-you" : ""}`}
                  onClick={() => onInspectMember(person)}
                  aria-label={`Rank ${person.rank}, ${person.display_name}, ${solvedValue} solved, ${pointsValue} points. Click to inspect profile.`}
                >
                  <span className={`lb-uniform-rank ${person.rank === 1 ? "is-first" : ""}`}>
                    {person.rank === 1 && <Trophy size={13} aria-hidden="true" />}
                    <span>#{person.rank}</span>
                  </span>

                  <span className="lb-uniform-member">
                    <span
                      className={`avatar lb-uniform-avatar avatar-${person.accent ?? "mint"}`}
                      aria-hidden="true"
                    >
                      {person.initials ?? memberInitials(person.display_name)}
                    </span>
                    <span className="lb-uniform-name">
                      <span className="lb-uniform-name-text">{person.display_name}</span>
                      {isYou && <i className="you-tag">YOU</i>}
                    </span>
                  </span>

                  <span className="lb-uniform-solved lb-col-right">{solvedValue}</span>

                  <span className="lb-uniform-points lb-col-right">{pointsValue}</span>
                </button>
              );
            })
          ) : (
            <div className="empty-state">No ranked members available yet.</div>
          )}
        </div>

        <div className="lb-uniform-foot">
          <span>Click any member row to inspect their solving profile</span>
          <span>{boardPeriod === "weekly" ? "Weekly rankings" : "All-time rankings"}</span>
        </div>
      </section>
    </div>
  );
}
