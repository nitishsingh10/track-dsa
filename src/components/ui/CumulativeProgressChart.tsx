"use client";

import { TrendingUp } from "lucide-react";
import { useMemo, useState } from "react";
import { buildCumulativeSeries, type CumulativeRange } from "@/lib/cumulative-progress";
import type { Question } from "@/lib/data";

const RANGES: { id: CumulativeRange; label: string }[] = [
  { id: "30d", label: "Last 30 days" },
  { id: "90d", label: "Last 90 days" },
  { id: "all", label: "All time" },
];

function formatAxisDate(dateKey: string): string {
  const date = new Date(`${dateKey}T12:00:00Z`);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
  }).format(date);
}

function formatTooltipDate(dateKey: string): string {
  const date = new Date(`${dateKey}T12:00:00Z`);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

interface CumulativeProgressChartProps {
  questions: Question[];
}

export default function CumulativeProgressChart({ questions }: CumulativeProgressChartProps) {
  const [range, setRange] = useState<CumulativeRange>("30d");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const series = useMemo(() => buildCumulativeSeries(questions, range), [questions, range]);
  const { points, lifetimeTotal, periodAdded, undatedCount } = series;

  // SVG coordinate system
  const width = 760;
  const height = 220;
  const padLeft = 46;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const values = points.map((p) => p.cumulative);
  const rawMin = values.length ? Math.min(...values) : 0;
  const rawMax = values.length ? Math.max(...values) : 0;

  // Keep Y-axis rooted accurately (starts slightly below startingTotal when non-zero, never misleading)
  const yMin = range === "all" ? 0 : Math.max(0, rawMin - Math.max(1, Math.round((rawMax - rawMin) * 0.15)));
  const yMax = Math.max(yMin + 1, rawMax + Math.max(1, Math.round((rawMax - yMin) * 0.12)));

  const xFor = (idx: number) =>
    points.length <= 1 ? padLeft + plotW / 2 : padLeft + (idx / (points.length - 1)) * plotW;
  const yFor = (val: number) =>
    padTop + plotH - ((val - yMin) / Math.max(1, yMax - yMin)) * plotH;

  // Build TRUE step-line SVG path: horizontal across flat days, vertical jump on solve days
  const stepPath = useMemo(() => {
    if (points.length === 0) return "";
    let d = `M ${xFor(0).toFixed(2)} ${yFor(points[0].cumulative).toFixed(2)}`;
    for (let i = 1; i < points.length; i += 1) {
      const x = xFor(i);
      const y = yFor(points[i].cumulative);
      const prevY = yFor(points[i - 1].cumulative);
      d += ` H ${x.toFixed(2)}`;
      if (Math.abs(y - prevY) > 0.01) {
        d += ` V ${y.toFixed(2)}`;
      }
    }
    return d;
  }, [points, yMin, yMax]);

  const areaPath = useMemo(() => {
    if (!stepPath || points.length === 0) return "";
    const lastX = xFor(points.length - 1).toFixed(2);
    const firstX = xFor(0).toFixed(2);
    const baseY = (padTop + plotH).toFixed(2);
    return `${stepPath} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;
  }, [stepPath, points]);

  // 4 readable Y-axis ticks
  const yTicks = Array.from(
    new Set([
      Math.round(yMin),
      Math.round(yMin + (yMax - yMin) / 3),
      Math.round(yMin + ((yMax - yMin) * 2) / 3),
      Math.round(yMax),
    ]),
  );

  // Up to 6 uncluttered X-axis date ticks
  const xTickIndices = useMemo(() => {
    if (points.length <= 6) return points.map((_, i) => i);
    const step = Math.ceil((points.length - 1) / 5);
    const out: number[] = [];
    for (let i = 0; i < points.length; i += step) out.push(i);
    if (out[out.length - 1] !== points.length - 1) out.push(points.length - 1);
    return out;
  }, [points]);

  const activePoint = hoveredIdx !== null ? points[hoveredIdx] ?? null : null;

  return (
    <section className="panel cumulative-panel" aria-label="Total Questions Solved cumulative progress graph">
      <div className="cumulative-head">
        <div>
          <div className="cumulative-title-row">
            <TrendingUp size={17} />
            <h3>Total Questions Solved</h3>
          </div>
          <p>Your cumulative question-solving progress over time</p>
        </div>

        <div className="cumulative-controls" role="tablist" aria-label="Select chart period">
          {RANGES.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={range === opt.id}
              className={`filter-pill-btn ${range === opt.id ? "active" : ""}`}
              onClick={() => {
                setRange(opt.id);
                setHoveredIdx(null);
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="cumulative-summary">
        <strong className="cumulative-big">{lifetimeTotal}</strong>
        <span className="cumulative-delta">
          +{periodAdded} in {range === "30d" ? "last 30 days" : range === "90d" ? "last 90 days" : "all time"}
        </span>
        {activePoint && (
          <span className="cumulative-hover-readout" role="status">
            {formatTooltipDate(activePoint.date)}: <strong>{activePoint.cumulative} total</strong>
            {activePoint.dailyNew > 0 ? ` (+${activePoint.dailyNew})` : " (+0)"}
          </span>
        )}
      </div>

      {points.length > 0 && series.datedTotal > 0 ? (
        <div className="cumulative-chart-wrap" onMouseLeave={() => setHoveredIdx(null)}>
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="cumulative-svg"
            role="img"
            aria-label={`Cumulative step-line chart showing ${lifetimeTotal} lifetime unique questions solved`}
          >
            <defs>
              <linearGradient id="cumAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent, #3b82f6)" stopOpacity="0.28" />
                <stop offset="100%" stopColor="var(--accent, #3b82f6)" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Horizontal gridlines + Y-axis labels */}
            {yTicks.map((tick) => {
              const y = yFor(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    className="cumulative-gridline"
                  />
                  <text x={padLeft - 8} y={y + 4} textAnchor="end" className="cumulative-axis-text">
                    {tick}
                  </text>
                </g>
              );
            })}

            {/* Area + Step Line */}
            <path d={areaPath} fill="url(#cumAreaGrad)" />
            <path d={stepPath} fill="none" stroke="var(--accent, #3b82f6)" strokeWidth="2.25" />

            {/* X-axis labels */}
            {xTickIndices.map((idx) => (
              <text
                key={points[idx].date}
                x={xFor(idx)}
                y={height - 8}
                textAnchor={idx === 0 ? "start" : idx === points.length - 1 ? "end" : "middle"}
                className="cumulative-axis-text"
              >
                {formatAxisDate(points[idx].date)}
              </text>
            ))}

            {/* Jump markers for days with new solves */}
            {points.map((pt, idx) =>
              pt.dailyNew > 0 ? (
                <circle
                  key={pt.date}
                  cx={xFor(idx)}
                  cy={yFor(pt.cumulative)}
                  r={hoveredIdx === idx ? 5 : 3}
                  fill="var(--accent, #3b82f6)"
                  stroke="var(--surface-card, #0f172a)"
                  strokeWidth="1.5"
                />
              ) : null,
            )}

            {/* Hover crosshair */}
            {activePoint && hoveredIdx !== null && (
              <>
                <line
                  x1={xFor(hoveredIdx)}
                  y1={padTop}
                  x2={xFor(hoveredIdx)}
                  y2={padTop + plotH}
                  className="cumulative-crosshair"
                />
                <circle
                  cx={xFor(hoveredIdx)}
                  cy={yFor(activePoint.cumulative)}
                  r={5.5}
                  fill="#ffffff"
                  stroke="var(--accent, #3b82f6)"
                  strokeWidth="2.5"
                />
              </>
            )}

            {/* Invisible interactive hover/focus bands */}
            {points.map((pt, idx) => {
              const bandW = points.length <= 1 ? plotW : plotW / (points.length - 1);
              return (
                <rect
                  key={`hit-${pt.date}`}
                  x={Math.max(padLeft, xFor(idx) - bandW / 2)}
                  y={padTop}
                  width={bandW}
                  height={plotH}
                  fill="transparent"
                  tabIndex={idx === points.length - 1 || pt.dailyNew > 0 ? 0 : -1}
                  aria-label={`${formatTooltipDate(pt.date)}: ${pt.cumulative} cumulative solved (+${pt.dailyNew})`}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onFocus={() => setHoveredIdx(idx)}
                />
              );
            })}
          </svg>
        </div>
      ) : (
        <div className="empty-state" style={{ padding: "24px 12px" }}>
          Solve a tracked question on LeetCode or GeeksforGeeks and sync your profile to build your cumulative curve.
        </div>
      )}

      {undatedCount > 0 && (
        <p className="cumulative-quality-note">
          Data note: {undatedCount} solved {undatedCount === 1 ? "question lacks" : "questions lack"} a verified solve timestamp and {undatedCount === 1 ? "is" : "are"} excluded from the timeline rather than assigned an invented date.
        </p>
      )}
    </section>
  );
}
