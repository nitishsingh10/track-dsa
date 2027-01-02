"use client";

import { ArrowRight, CheckCircle2, Zap } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import SpotlightCard from "@/components/react-bits/SpotlightCard";
import AnimatedMetric from "@/components/ui/AnimatedMetric";
import { DEFAULT_DAILY_TARGET_POINTS, MIN_DAILY_TARGET_POINTS } from "@/lib/accountability";

export type DailyTargetApiResponse = {
  todayIST: string;
  activeTargetToday: number | null;
  pendingTargetTomorrow: number | null;
  todayWorkload: number;
};

interface DailyGoalCardProps {
  isSignedIn: boolean;
  surfaceTheme: "light" | "dark";
  spotlightTone: string;
  refreshTick?: number;
  data?: DailyTargetApiResponse | null;
  onAdjustGoal: () => void;
}

export default function DailyGoalCard({
  isSignedIn,
  surfaceTheme,
  spotlightTone,
  refreshTick = 0,
  data: externalData,
  onAdjustGoal,
}: DailyGoalCardProps) {
  const [internalData, setInternalData] = useState<DailyTargetApiResponse | null>(null);
  const useExternal = externalData !== undefined;

  const load = useCallback(async () => {
    if (!isSignedIn || useExternal) return;
    try {
      const res = await fetch("/api/targets", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as DailyTargetApiResponse;
      setInternalData({
        todayIST: json.todayIST,
        activeTargetToday: json.activeTargetToday,
        pendingTargetTomorrow: json.pendingTargetTomorrow,
        todayWorkload: Number(json.todayWorkload ?? 0),
      });
    } catch {
      /* keep last known state */
    }
  }, [isSignedIn, useExternal]);

  useEffect(() => {
    void load();
  }, [load, refreshTick]);

  const data = useExternal ? externalData : internalData;
  const target = Math.max(
    MIN_DAILY_TARGET_POINTS,
    data?.activeTargetToday ?? DEFAULT_DAILY_TARGET_POINTS,
  );
  const workload = data?.todayWorkload ?? 0;
  const hasTarget = true;
  const achieved = workload >= target;
  const remaining = Math.max(0, target - workload);
  const pctBar = Math.min(100, Math.round((workload / target) * 100));

  return (
    <SpotlightCard
      className={`stat-card monthly-goal-card ${achieved ? "is-goal-achieved" : ""}`}
      theme={surfaceTheme}
      spotlightColor={spotlightTone}
      intensity={0.18}
      spotlightSize={220}
      borderGlow={0.2}
    >
      <div className="stat-card-top">
        <span className="stat-icon blue"><Zap size={18} /></span>
        <span className={`stat-chip ${achieved ? "positive" : ""}`}>
          {achieved ? (
            <>
              <CheckCircle2 size={11} style={{ marginRight: 3, verticalAlign: "-1px" }} />
              Met today
            </>
          ) : (
            "Easy 1 · Medium 2 · Hard 3"
          )}
        </span>
      </div>

      <div className="stat-value">
        {hasTarget ? (
          <>
            <AnimatedMetric value={target} />
            <span className="stat-unit"> pts / day</span>
          </>
        ) : (
          <span className="stat-unit" style={{ fontSize: "1.15rem", fontWeight: 700 }}>
            No target set
          </span>
        )}
      </div>

      <div className="stat-label">Daily workload target</div>

      {hasTarget && (
        <div
          className="monthly-goal-track"
          role="progressbar"
          aria-valuenow={pctBar}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Today's daily workload target progress"
        >
          <span style={{ width: `${pctBar}%` }} />
        </div>
      )}

      <div className="stat-foot monthly-goal-foot">
        <span>
          {hasTarget
            ? achieved
              ? `${workload} / ${target} pts achieved`
              : `${workload} / ${target} pts · ${remaining} ${remaining === 1 ? "pt" : "pts"} remaining`
            : `Today's workload: ${workload} pts`}
        </span>
        <button type="button" className="text-action" onClick={onAdjustGoal}>
          Adjust goal <ArrowRight size={12} />
        </button>
      </div>
    </SpotlightCard>
  );
}
