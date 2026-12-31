"use client";

import { useMemo } from "react";
import { buildMonthlyGarden } from "@/lib/monthly-garden";
import type { Question } from "@/lib/data";

const WEEKDAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"] as const;

function formatTooltipDate(dateKey: string): string {
  const date = new Date(`${dateKey}T12:00:00Z`);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

interface MonthlySolvingGardenProps {
  questions: Question[];
  currentUserId?: string | null;
}

export default function MonthlySolvingGarden({
  questions,
  currentUserId,
}: MonthlySolvingGardenProps) {
  const garden = useMemo(
    () => buildMonthlyGarden(questions, new Date(), currentUserId),
    [questions, currentUserId],
  );

  return (
    <div className="mini-garden" aria-label={`${garden.monthLabel} question-solving activity`}>
      <div className="mini-garden-head">
        <strong>{garden.monthLabel}</strong>
        <span>
          {garden.totalSolvedInMonth} {garden.totalSolvedInMonth === 1 ? "question" : "questions"} solved · {garden.activeDaysInMonth} active{" "}
          {garden.activeDaysInMonth === 1 ? "day" : "days"}
        </span>
      </div>

      <div className="mini-garden-weekdays" aria-hidden="true">
        {WEEKDAY_LABELS.map((label, idx) => (
          <span key={`${label}-${idx}`}>{label}</span>
        ))}
      </div>

      <div className="mini-garden-grid" role="grid" aria-label={`${garden.monthLabel} daily solves`}>
        {Array.from({ length: garden.leadingEmptyCells }).map((_, idx) => (
          <span key={`empty-${idx}`} className="mini-garden-cell is-pad" aria-hidden="true" />
        ))}
        {garden.days.map((day) => {
          const formattedDate = formatTooltipDate(day.date);
          const label = `${formattedDate}: ${day.count} ${day.count === 1 ? "question" : "questions"} solved`;
          return (
            <span
              key={day.date}
              tabIndex={0}
              role="gridcell"
              className={`mini-garden-cell level-${day.level} ${day.isToday ? "is-today" : ""} ${day.isFuture ? "is-future" : ""}`}
              title={label}
              aria-label={label}
            />
          );
        })}
      </div>

      <div className="mini-garden-legend" aria-hidden="true">
        <span>Less</span>
        <i className="mini-garden-cell level-0" />
        <i className="mini-garden-cell level-1" />
        <i className="mini-garden-cell level-2" />
        <i className="mini-garden-cell level-3" />
        <i className="mini-garden-cell level-4" />
        <span>More</span>
      </div>
    </div>
  );
}
