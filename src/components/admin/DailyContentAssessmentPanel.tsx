"use client";

import { useState } from "react";
import type { DailyContentAssessment } from "@/lib/dailyContentAssessment";

const PRIORITY_STYLE = {
  P0: "border-red-500/40 bg-red-500/15 text-red-300",
  P1: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  P2: "border-sky-500/40 bg-sky-500/15 text-sky-300",
} as const;

const STATUS_STYLE = {
  healthy: "bg-emerald-500/15 text-emerald-300",
  watch: "bg-amber-500/15 text-amber-300",
  attention: "bg-red-500/15 text-red-300",
} as const;

const DESK_STYLE = {
  strong: "border-emerald-500/35 bg-emerald-500/[0.06] text-emerald-300",
  light: "border-amber-500/35 bg-amber-500/[0.06] text-amber-300",
  starved: "border-red-500/35 bg-red-500/[0.06] text-red-300",
} as const;

export function DailyContentAssessmentPanel({
  assessment,
}: {
  assessment: DailyContentAssessment;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopyReport() {
    try {
      await navigator.clipboard.writeText(assessment.markdownReport);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore clipboard restriction
    }
  }

  const gradeColor =
    assessment.overallScore >= 85
      ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
      : assessment.overallScore >= 70
        ? "border-gold/50 bg-gold/15 text-gold"
        : "border-red-500/50 bg-red-500/15 text-red-300";

  return (
    <section
      id="daily-content-assessment"
      aria-label="Daily Assessment of Content"
      className="paper-card p-6"
      data-testid="daily-content-assessment-panel"
    >
      {/* Header + Composite Score + 1-Click Copy */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-rule pb-4">
        <div className="max-w-3xl">
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.22em] text-gold">
            Daily Content Assessment · {assessment.dateIso} UTC
          </div>
          <h2 className="mt-1 font-serif-display text-2xl font-semibold text-ink sm:text-3xl">
            24-Hour Publishing Velocity, Quality, Coverage &amp; Crawl Alignment
          </h2>
          <p className="mt-1.5 text-xs leading-5 text-muted">{assessment.verdictLine}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className={`rounded-md border px-4 py-2 text-center ${gradeColor}`}>
            <div className="text-[10px] font-semibold uppercase tracking-[0.16em]">
              Daily Grade
            </div>
            <div className="tnum font-serif-display text-2xl font-bold">
              {assessment.grade}{" "}
              <span className="text-sm font-semibold opacity-85">
                ({assessment.overallScore}/100)
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyReport}
            className="gold-gradient cursor-pointer rounded-sm px-3.5 py-2.5 text-xs font-semibold text-navy-deep transition hover:brightness-105"
          >
            {copied ? "✓ Copied Markdown" : "⧉ Copy Assessment"}
          </button>
        </div>
      </div>

      {/* 5-Pillar Composite Breakdown */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {assessment.pillars.map((p) => {
          const fillPct = Math.round((p.score / Math.max(1, p.maxScore)) * 100);
          return (
            <div key={p.id} className="rounded-md border border-rule bg-surface-2/50 p-3.5">
              <div className="flex items-baseline justify-between gap-2 text-[11px]">
                <span className="font-semibold text-ink">{p.label}</span>
                <span className="tnum font-mono font-bold text-gold">
                  {p.score}/{p.maxScore}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-background">
                <div
                  className={`h-full rounded-full ${
                    fillPct >= 80
                      ? "bg-emerald-400"
                      : fillPct >= 60
                        ? "bg-gold"
                        : "bg-red-400"
                  }`}
                  style={{ width: `${Math.max(4, fillPct)}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] leading-4 text-muted">{p.summary}</p>
            </div>
          );
        })}
      </div>

      {/* 24h vs Yesterday vs 7-Day Daily Avg */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {assessment.comparisons.map((c) => {
          const positive = c.deltaVsAvgPct >= 0;
          return (
            <div key={c.label} className="rounded-md border border-rule bg-surface-2/40 p-4">
              <div className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">
                {c.label}
              </div>
              <div className="tnum mt-1.5 flex items-baseline justify-between gap-2">
                <span className="font-serif-display text-3xl font-semibold text-ink">
                  {c.last24h}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                    positive
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "bg-amber-500/15 text-amber-300"
                  }`}
                >
                  {positive ? "+" : ""}
                  {c.deltaVsAvgPct}% vs 7d avg
                </span>
              </div>
              <div className="tnum mt-1.5 text-[11px] text-muted">
                Prev 24h: <strong className="text-ink-soft">{c.prev24h}</strong> · 7d avg:{" "}
                <strong className="text-ink-soft">{c.avg7dPerDay}/day</strong>
              </div>
            </div>
          );
        })}
      </div>

      {/* 5 Vertical Portfolio Cards (Inventory + 7d Human vs Crawler Pickup) */}
      <div className="mt-6">
        <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-gold">
          All-Vertical Content Portfolio &amp; 7-Day Audience / Crawler Pickup
        </h3>
        <div className="mt-3 grid gap-3.5 md:grid-cols-2 lg:grid-cols-5">
          {assessment.verticals.map((v) => {
            const pctGoal = v.targetTotal
              ? Math.min(100, Math.round((v.totalPublished / v.targetTotal) * 100))
              : null;
            return (
              <div key={v.id} className="flex flex-col rounded-md border border-rule bg-surface-2/40 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink">{v.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[9.5px] font-semibold uppercase ${STATUS_STYLE[v.status]}`}
                  >
                    {v.status}
                  </span>
                </div>
                <div className="tnum mt-2 flex items-baseline gap-1.5">
                  <span className="font-serif-display text-2xl font-semibold text-ink">
                    {v.totalPublished.toLocaleString()}
                  </span>
                  {v.targetTotal ? (
                    <span className="text-xs text-muted">/ {v.targetTotal}</span>
                  ) : null}
                </div>
                {pctGoal !== null ? (
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-background">
                    <div className="h-full rounded-full bg-gold" style={{ width: `${pctGoal}%` }} />
                  </div>
                ) : null}
                <p className="mt-2 flex-1 text-[11px] leading-4 text-muted">{v.qualityHeadline}</p>
                <div className="tnum mt-3 flex items-center justify-between border-t border-rule/60 pt-2 text-[10.5px]">
                  <span className="text-gold">{v.humanHits7d.toLocaleString()} human</span>
                  <span className="text-emerald-400">{v.crawlerHits7d.toLocaleString()} bots</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Editorial Desk Coverage Matrix (24h vs 7d) */}
      <div className="mt-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-gold">
            24-Hour Editorial Desk Coverage Balance ({assessment.desks.filter((d) => d.stories24h > 0).length}/
            {assessment.desks.length} Active)
          </h3>
          <span className="text-[11px] text-muted">
            Green = 2+ today · Amber = 1 today · Red = 0 today (starved)
          </span>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {assessment.desks.map((d) => (
            <div key={d.desk} className={`rounded-sm border px-3 py-2 text-xs ${DESK_STYLE[d.status]}`}>
              <div className="flex items-center justify-between gap-1.5">
                <span className="truncate font-semibold text-ink">{d.desk}</span>
                <span className="tnum shrink-0 font-mono font-bold">{d.stories24h}</span>
              </div>
              <div className="tnum mt-0.5 text-[10.5px] text-muted">
                7d: {d.stories7d} · {d.stories24h > 0 ? `Imp ${d.avgImpact24h}` : "0 in 24h"}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Strengths, Gaps & Prioritized Actions */}
      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className="rounded-md border border-emerald-500/30 bg-emerald-500/[0.04] p-4">
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-emerald-400">
            What&rsquo;s Winning Today
          </div>
          <ul className="mt-2.5 space-y-2 text-xs leading-5 text-ink-soft">
            {assessment.strengths.map((s, idx) => (
              <li key={idx} className="flex gap-2">
                <span className="text-emerald-400">✓</span>
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-md border border-amber-500/30 bg-amber-500/[0.04] p-4">
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-amber-300">
            Gaps &amp; Risks Detected
          </div>
          {assessment.gaps.length === 0 ? (
            <p className="mt-2.5 text-xs text-emerald-300">
              No critical content gaps or crawl errors detected today.
            </p>
          ) : (
            <ul className="mt-2.5 space-y-2 text-xs leading-5 text-ink-soft">
              {assessment.gaps.map((g, idx) => (
                <li key={idx} className="flex gap-2">
                  <span className="text-amber-300">!</span>
                  <span>{g}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-md border border-gold/30 bg-gold/[0.04] p-4">
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-gold">
            Prioritized Editorial Actions
          </div>
          <ul className="mt-2.5 space-y-2.5 text-xs leading-5">
            {assessment.recommendedActions.map((a, idx) => (
              <li key={idx}>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-sm border px-1.5 py-0.5 font-mono text-[10px] font-bold ${PRIORITY_STYLE[a.priority]}`}
                  >
                    {a.priority}
                  </span>
                  <span className="font-semibold text-ink">{a.title}</span>
                </div>
                <p className="mt-0.5 text-[11.5px] text-muted">{a.detail}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
