"use client";

import { CalendarClock, CheckCircle2, History, Lock, Save, Target } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

type TargetHistoryItem = {
  effective_date: string;
  target_points: number;
};

type TargetsResponse = {
  todayIST: string;
  tomorrowIST: string;
  activeTargetToday: number | null;
  pendingTargetTomorrow: number | null;
  todayWorkload: number;
  history: TargetHistoryItem[];
  migrationRequired?: boolean;
  lockMessage: string;
};

interface DailyTargetPanelProps {
  isSignedIn: boolean;
  onTargetSaved?: () => void;
}

export default function DailyTargetPanel({ isSignedIn, onTargetSaved }: DailyTargetPanelProps) {
  const [data, setData] = useState<TargetsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [inputVal, setInputVal] = useState("");
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const loadTargets = useCallback(async () => {
    if (!isSignedIn) return;
    setLoading(true);
    try {
      const res = await fetch("/api/targets", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as TargetsResponse;
      setData(json);
      const prefill = json.pendingTargetTomorrow ?? json.activeTargetToday;
      if (prefill !== null) setInputVal(String(prefill));
    } finally {
      setLoading(false);
    }
  }, [isSignedIn]);

  useEffect(() => {
    void loadTargets();
  }, [loadTargets]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setFeedback(null);
    const parsed = Number(inputVal);
    if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 1000) {
      setFeedback({ kind: "err", text: "Enter a positive whole number (1–1000 workload points)." });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/targets", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ target_points: parsed }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ kind: "err", text: json.error ?? "Could not save target." });
        return;
      }
      setData((prev) =>
        prev
          ? {
              ...prev,
              activeTargetToday: json.activeTargetToday,
              pendingTargetTomorrow: json.pendingTargetTomorrow,
              history: json.history ?? prev.history,
            }
          : prev,
      );
      setFeedback({ kind: "ok", text: json.message ?? "Saved for tomorrow at 00:00 IST." });
      onTargetSaved?.();
    } catch {
      setFeedback({ kind: "err", text: "Network error while saving target." });
    } finally {
      setSaving(false);
    }
  }

  if (!isSignedIn) {
    return (
      <section className="dt-panel" aria-label="Daily workload target">
        <div className="dt-head">
          <div className="dt-title">
            <Target size={16} />
            <strong>Daily Workload Target</strong>
          </div>
          <span className="dt-lock-pill">
            <Lock size={11} />
            Easy 1 · Med 3 · Hard 5
          </span>
        </div>
        <p className="dt-lock-note">
          Sign in to configure your daily workload target. Changes apply at 00:00 IST the next calendar day.
        </p>
      </section>
    );
  }

  const activeTarget = data?.activeTargetToday ?? null;
  const todayWorkload = data?.todayWorkload ?? 0;
  const pendingTomorrow = data?.pendingTargetTomorrow ?? null;
  const metToday = activeTarget !== null && todayWorkload >= activeTarget;

  return (
    <section className="dt-panel" aria-label="Daily workload target settings">
      <div className="dt-head">
        <div className="dt-title">
          <Target size={16} />
          <strong>Daily Workload Target</strong>
          <span className="dt-weight-chip">Easy 1 · Medium 3 · Hard 5</span>
        </div>

        <button
          type="button"
          className="dt-history-btn"
          onClick={() => setShowHistory((v) => !v)}
          aria-expanded={showHistory}
        >
          <History size={13} />
          <span>{showHistory ? "Hide History" : "Target History"}</span>
        </button>
      </div>

      <div className="dt-grid">
        <div className="dt-stat-card">
          <span className="dt-stat-label">
            <Lock size={11} />
            Today&apos;s locked target
          </span>
          <strong className="dt-stat-value">
            {loading && !data ? "—" : activeTarget !== null ? `${activeTarget} pts` : "Not set yet"}
          </strong>
          <small>
            {activeTarget !== null
              ? `Today's workload: ${todayWorkload} / ${activeTarget} pts`
              : "Configure your first target — it starts tomorrow at 00:00 IST."}
          </small>
          {metToday && (
            <span className="dt-met-badge">
              <CheckCircle2 size={12} />
              Target met (+1 weekly point)
            </span>
          )}
        </div>

        <div className="dt-stat-card">
          <span className="dt-stat-label">
            <CalendarClock size={11} />
            Effective tomorrow ({data?.tomorrowIST ?? "IST"})
          </span>
          <strong className="dt-stat-value">
            {pendingTomorrow !== null
              ? `${pendingTomorrow} pts`
              : activeTarget !== null
                ? `${activeTarget} pts (carried)`
                : "Pending setup"}
          </strong>
          <small>
            {pendingTomorrow !== null
              ? "Scheduled change applies at 00:00 IST."
              : "Previous target carries forward automatically if unchanged."}
          </small>
        </div>

        <form className="dt-form" onSubmit={handleSubmit}>
          <label htmlFor="daily-target-input">Set target for tomorrow (workload pts)</label>
          <div className="dt-input-row">
            <input
              id="daily-target-input"
              type="number"
              min={1}
              max={1000}
              step={1}
              inputMode="numeric"
              placeholder="e.g. 10"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
            />
            <button type="submit" className="dt-save-btn" disabled={saving}>
              <Save size={14} />
              <span>{saving ? "Saving…" : "Save"}</span>
            </button>
          </div>
          <p className="dt-lock-note">
            <Lock size={11} />
            Your target for today is locked. Any changes you make now will take effect tomorrow.
          </p>
          {feedback && (
            <p className={`dt-feedback ${feedback.kind === "ok" ? "is-ok" : "is-err"}`} role="status">
              {feedback.text}
            </p>
          )}
        </form>
      </div>

      {data?.migrationRequired && (
        <p className="dt-feedback is-err" role="status">
          Target history table is not yet migrated in this database. Run `neon/migrations/001_m3_accountability_and_scoring.sql` to enable saving targets.
        </p>
      )}

      {showHistory && (
        <div className="dt-history-list">
          <strong>Target Change History (IST)</strong>
          {data?.history?.length ? (
            <ul>
              {data.history.map((item) => (
                <li key={item.effective_date}>
                  <span>{item.effective_date}</span>
                  <strong>{item.target_points} workload pts</strong>
                </li>
              ))}
            </ul>
          ) : (
            <small>No target changes recorded yet.</small>
          )}
        </div>
      )}
    </section>
  );
}
