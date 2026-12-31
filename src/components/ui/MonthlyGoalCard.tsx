"use client";

import { CalendarDays, CheckCircle2, Pencil, Save, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import SpotlightCard from "@/components/react-bits/SpotlightCard";
import AnimatedMetric from "@/components/ui/AnimatedMetric";

type MonthlyGoalResponse = {
  monthKey: string;
  targetQuestions: number | null;
  solvedThisMonth: number;
  migrationRequired?: boolean;
};

interface MonthlyGoalCardProps {
  solvedThisMonthFallback: number;
  isSignedIn: boolean;
  surfaceTheme: "light" | "dark";
  spotlightTone: string;
  refreshTick?: number;
}

export function computeMonthlyGoalStats(solved: number, target: number | null) {
  const safeSolved = Math.max(0, solved);
  if (!target || target <= 0) {
    return {
      hasTarget: false,
      solved: safeSolved,
      target: null,
      pctRaw: 0,
      pctBar: 0,
      remaining: 0,
      achieved: false,
      exceededBy: 0,
    };
  }
  const pctRaw = Math.round((safeSolved / target) * 100);
  const pctBar = Math.min(100, pctRaw);
  const remaining = Math.max(0, target - safeSolved);
  const achieved = safeSolved >= target;
  const exceededBy = Math.max(0, safeSolved - target);
  return {
    hasTarget: true,
    solved: safeSolved,
    target,
    pctRaw,
    pctBar,
    remaining,
    achieved,
    exceededBy,
  };
}

export default function MonthlyGoalCard({
  solvedThisMonthFallback,
  isSignedIn,
  surfaceTheme,
  spotlightTone,
  refreshTick = 0,
}: MonthlyGoalCardProps) {
  const [goalData, setGoalData] = useState<MonthlyGoalResponse | null>(null);
  const [editing, setEditing] = useState(false);
  const [inputVal, setInputVal] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const loadGoal = useCallback(async () => {
    if (!isSignedIn) return;
    try {
      const res = await fetch("/api/monthly-goal", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as MonthlyGoalResponse;
      setGoalData(json);
      if (json.targetQuestions !== null) setInputVal(String(json.targetQuestions));
    } catch {
      /* keep fallback UI */
    }
  }, [isSignedIn]);

  useEffect(() => {
    void loadGoal();
  }, [loadGoal, refreshTick]);

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    setFeedback(null);
    const parsed = Number(inputVal);
    if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 10000) {
      setFeedback({ kind: "err", text: "Enter a whole number (1–10000)." });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/monthly-goal", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ target_questions: parsed }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ kind: "err", text: json.error ?? "Could not save goal." });
        return;
      }
      setGoalData({
        monthKey: json.monthKey,
        targetQuestions: json.targetQuestions,
        solvedThisMonth: json.solvedThisMonth ?? solvedThisMonthFallback,
        migrationRequired: false,
      });
      setInputVal(String(json.targetQuestions));
      setEditing(false);
      setFeedback({ kind: "ok", text: `Saved: ${json.targetQuestions} questions` });
    } catch {
      setFeedback({ kind: "err", text: "Network error. Previous goal kept." });
    } finally {
      setSaving(false);
    }
  }

  const solvedCount = goalData?.solvedThisMonth ?? solvedThisMonthFallback;
  const stats = computeMonthlyGoalStats(solvedCount, goalData?.targetQuestions ?? null);

  return (
    <SpotlightCard
      className={`stat-card monthly-goal-card ${stats.achieved ? "is-goal-achieved" : ""}`}
      theme={surfaceTheme}
      spotlightColor={spotlightTone}
      intensity={0.18}
      spotlightSize={220}
      borderGlow={0.2}
    >
      <div className="stat-card-top">
        <span className="stat-icon purple"><CalendarDays size={18} /></span>
        <span className={`stat-trend ${stats.achieved ? "positive" : ""}`}>
          {stats.achieved ? (
            <>
              <CheckCircle2 size={11} style={{ marginRight: 3, verticalAlign: "-1px" }} />
              {stats.exceededBy > 0 ? `+${stats.exceededBy} over` : "Achieved"}
            </>
          ) : (
            "Monthly goal"
          )}
        </span>
      </div>

      <div className="stat-value">
        <AnimatedMetric value={stats.solved} />
        {stats.hasTarget && (
          <span className="stat-unit"> / <AnimatedMetric value={stats.target!} /> questions</span>
        )}
      </div>

      <div className="stat-label">
        {stats.hasTarget
          ? `${stats.pctRaw}% complete`
          : "Questions solved this month"}
      </div>

      {stats.hasTarget && (
        <div
          className="monthly-goal-track"
          role="progressbar"
          aria-valuenow={stats.pctBar}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Monthly question goal progress"
        >
          <span style={{ width: `${stats.pctBar}%` }} />
        </div>
      )}

      {!editing ? (
        <div className="stat-foot monthly-goal-foot">
          <span>
            {stats.hasTarget
              ? stats.achieved
                ? stats.exceededBy > 0
                  ? `Goal exceeded by ${stats.exceededBy} ${stats.exceededBy === 1 ? "question" : "questions"}!`
                  : "Monthly goal reached!"
                : `${stats.remaining} ${stats.remaining === 1 ? "question" : "questions"} remaining`
              : "No monthly goal set yet"}
          </span>
          {isSignedIn && (
            <button
              type="button"
              className="text-action"
              onClick={() => {
                setFeedback(null);
                setInputVal(stats.target !== null ? String(stats.target) : "");
                setEditing(true);
              }}
            >
              <Pencil size={11} />
              <span>{stats.hasTarget ? "Edit goal" : "Set goal"}</span>
            </button>
          )}
        </div>
      ) : (
        <form className="monthly-goal-form" onSubmit={handleSave}>
          <input
            type="number"
            min={1}
            max={10000}
            step={1}
            inputMode="numeric"
            placeholder="e.g. 60"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            aria-label="Monthly question goal"
            autoFocus
          />
          <button type="submit" className="mg-btn is-save" disabled={saving} aria-label="Save monthly goal">
            <Save size={12} />
          </button>
          <button
            type="button"
            className="mg-btn"
            onClick={() => { setEditing(false); setFeedback(null); }}
            aria-label="Cancel editing monthly goal"
          >
            <X size={12} />
          </button>
        </form>
      )}

      {goalData?.migrationRequired && (
        <small className="monthly-goal-msg is-err">
          Run <code>002_monthly_goals.sql</code> to save goals.
        </small>
      )}
      {feedback && (
        <small className={`monthly-goal-msg ${feedback.kind === "ok" ? "is-ok" : "is-err"}`} role="status">
          {feedback.text}
        </small>
      )}
    </SpotlightCard>
  );
}
