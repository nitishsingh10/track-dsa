"use client";

import { CalendarClock, CheckCircle2, History, Lock, Save, Target } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { DEFAULT_DAILY_TARGET_POINTS, MIN_DAILY_TARGET_POINTS } from "@/lib/accountability";

type TargetHistoryItem = {
  effective_date: string;
  target_points: number;
};

type TargetChangeLogItem = {
  id: string;
  effective_date: string;
  previous_target_points: number | null;
  new_target_points: number;
  saved_at: string;
};

type TargetsResponse = {
  todayIST: string;
  tomorrowIST: string;
  activeTargetToday: number | null;
  pendingTargetTomorrow: number | null;
  todayWorkload: number;
  history: TargetHistoryItem[];
  changeLog?: TargetChangeLogItem[];
  auditLogAvailable?: boolean;
  migrationRequired?: boolean;
  lockMessage: string;
};

interface DailyTargetPanelProps {
  isSignedIn: boolean;
  onTargetSaved?: () => void;
}

function formatSavedTimeIST(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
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
      const prefill = json.pendingTargetTomorrow ?? json.activeTargetToday ?? DEFAULT_DAILY_TARGET_POINTS;
      setInputVal(String(Math.max(MIN_DAILY_TARGET_POINTS, prefill)));
    } finally {
      setLoading(false);
    }
  }, [isSignedIn]);

  useEffect(() => {
    void loadTargets();
  }, [loadTargets]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    setFeedback(null);
    const parsed = Number(inputVal);
    if (!Number.isInteger(parsed) || parsed < MIN_DAILY_TARGET_POINTS || parsed > 1000) {
      setFeedback({
        kind: "err",
        text: `Minimum daily target is ${MIN_DAILY_TARGET_POINTS} workload points (${MIN_DAILY_TARGET_POINTS}–1000).`,
      });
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
        // Preserve the last confirmed pending target on failure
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
              changeLog: json.changeLog ?? prev.changeLog,
              auditLogAvailable: json.auditLogAvailable ?? prev.auditLogAvailable,
              migrationRequired: false,
            }
          : prev,
      );
      if (typeof json.pendingTargetTomorrow === "number") {
        setInputVal(String(json.pendingTargetTomorrow));
      }
      setFeedback({
        kind: "ok",
        text:
          json.message ??
          `Saved! Your new target of ${parsed} workload pts takes effect on ${data?.tomorrowIST ?? "tomorrow"} at 00:00 IST.`,
      });
      onTargetSaved?.();
    } catch {
      setFeedback({ kind: "err", text: "Network error while saving target. Previous value preserved." });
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
            Easy 1 · Med 2 · Hard 3
          </span>
        </div>
        <p className="dt-lock-note">
          Sign in to configure your daily workload target. Changes apply at 00:00 IST the next calendar day.
        </p>
      </section>
    );
  }

  const activeTarget = Math.max(
    MIN_DAILY_TARGET_POINTS,
    data?.activeTargetToday ?? DEFAULT_DAILY_TARGET_POINTS,
  );
  const todayWorkload = data?.todayWorkload ?? 0;
  const pendingTomorrow =
    data?.pendingTargetTomorrow !== null && data?.pendingTargetTomorrow !== undefined
      ? Math.max(MIN_DAILY_TARGET_POINTS, data.pendingTargetTomorrow)
      : null;
  const metToday = todayWorkload >= activeTarget;

  return (
    <section className="dt-panel" aria-label="Daily workload target settings">
      <div className="dt-head">
        <div className="dt-title">
          <Target size={16} />
          <strong>Daily Workload Target</strong>
          <span className="dt-weight-chip">Easy 1 · Medium 2 · Hard 3</span>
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
            {loading && !data ? "—" : `${activeTarget} pts`}
          </strong>
          <small>
            {`Today's workload: ${todayWorkload} / ${activeTarget} pts (min ${MIN_DAILY_TARGET_POINTS} pts/day)`}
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
              : `${activeTarget} pts (carried)`}
          </strong>
          <small>
            {pendingTomorrow !== null
              ? "Latest saved value applies at 00:00 IST. Update anytime."
              : "Previous target carries forward automatically if unchanged."}
          </small>
        </div>

        <form className="dt-form" onSubmit={handleSubmit}>
          <label htmlFor="daily-target-input">
            Set target for tomorrow (min {MIN_DAILY_TARGET_POINTS} workload pts)
          </label>
          <div className="dt-input-row">
            <input
              id="daily-target-input"
              type="number"
              min={MIN_DAILY_TARGET_POINTS}
              max={1000}
              step={1}
              inputMode="numeric"
              placeholder={`e.g. ${DEFAULT_DAILY_TARGET_POINTS}`}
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
          <strong>Effective Targets by Date (IST)</strong>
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

          {data?.changeLog && data.changeLog.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <strong>Recent Change Audit Log (unlimited edits)</strong>
              <ul>
                {data.changeLog.map((entry) => (
                  <li key={entry.id}>
                    <span>
                      {formatSavedTimeIST(entry.saved_at)} · eff. {entry.effective_date}
                    </span>
                    <strong>
                      {entry.previous_target_points !== null
                        ? `${entry.previous_target_points} → ${entry.new_target_points} pts`
                        : `${entry.new_target_points} pts`}
                    </strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
