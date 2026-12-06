"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type {
  CrawlerCategory,
  EdgeTrafficSummary,
} from "@/lib/edgeTraffic";
import type { SiteAnalyticsSummary } from "@/lib/siteAnalytics";

type TimeWindow = "today" | "7d" | "14d";
type ActiveTab = "humans" | "crawlers" | "matrix";

const CATEGORY_SHORT_LABEL: Record<CrawlerCategory, string> = {
  search: "Search",
  ai: "AI Bots",
  social: "Social",
  seo_ads: "SEO / Ads",
  feed_monitor: "Feeds / Other",
};

const CATEGORY_BADGE: Record<CrawlerCategory, string> = {
  search: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  ai: "border-sky-500/40 bg-sky-500/15 text-sky-300",
  social: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  seo_ads: "border-purple-500/40 bg-purple-500/15 text-purple-300",
  feed_monitor: "border-slate-500/40 bg-slate-500/15 text-slate-300",
};

function formatTimeUtc(ms: number): string {
  if (!ms || !Number.isFinite(ms)) return "—";
  const d = new Date(ms);
  return `${d.toISOString().slice(5, 10)} ${d.toISOString().slice(11, 16)}Z`;
}

function humanizeSlugPath(p: string): string {
  if (p === "/") return "Front Page";
  const parts = p.split("/").filter(Boolean);
  if (parts.length <= 1) return p;
  const tail = decodeURIComponent(parts[parts.length - 1] ?? "");
  return tail.replace(/[-_]+/g, " ").slice(0, 72);
}

export function VisitorIntelligencePanel({
  initialEdgeTraffic,
  initialSiteAnalytics,
}: {
  initialEdgeTraffic: EdgeTrafficSummary;
  initialSiteAnalytics: SiteAnalyticsSummary;
}) {
  const [edgeTraffic, setEdgeTraffic] = useState(initialEdgeTraffic);
  const [siteAnalytics, setSiteAnalytics] = useState(initialSiteAnalytics);
  const [windowKey, setWindowKey] = useState<TimeWindow>("7d");
  const [tab, setTab] = useState<ActiveTab>("humans");
  const [selectedBot, setSelectedBot] = useState<string>("all");
  const [selectedCategory, setSelectedCategory] = useState<CrawlerCategory | "all">("all");
  const [pathFilter, setPathFilter] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const edgeWin =
    windowKey === "today"
      ? edgeTraffic.today
      : windowKey === "7d"
        ? edgeTraffic.last7d
        : edgeTraffic.last14d;

  const clientWin =
    windowKey === "today"
      ? siteAnalytics.today
      : windowKey === "7d"
        ? siteAnalytics.last7d
        : siteAnalytics.last30d;

  // Lookup maps so each Human content row shows Crawler hits on the exact same URL (and vice versa)
  const crawlerHitsByPath = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of edgeWin.crawlerTopPaths) m.set(r.path, r.hits);
    return m;
  }, [edgeWin.crawlerTopPaths]);

  const humanHitsByPath = useMemo(() => {
    const m = new Map<string, { hits: number; title: string | null }>();
    for (const r of clientWin.topPaths) {
      m.set(r.path, { hits: r.views, title: r.title });
    }
    for (const r of edgeWin.humanTopPaths) {
      const prev = m.get(r.path);
      m.set(r.path, {
        hits: Math.max(prev?.hits ?? 0, r.hits),
        title: prev?.title ?? null,
      });
    }
    return m;
  }, [clientWin.topPaths, edgeWin.humanTopPaths]);

  // Unified Top Human Content ranking (combining client SPA titles + edge HTML landings)
  const unifiedHumanContent = useMemo(() => {
    const map = new Map<
      string,
      {
        path: string;
        title: string | null;
        section: string;
        clientViews: number;
        edgeHits: number;
        totalSignal: number;
        crawlerHits: number;
      }
    >();
    for (const row of clientWin.topPaths) {
      map.set(row.path, {
        path: row.path,
        title: row.title,
        section: row.room,
        clientViews: row.views,
        edgeHits: 0,
        totalSignal: row.views,
        crawlerHits: crawlerHitsByPath.get(row.path) ?? 0,
      });
    }
    for (const row of edgeWin.humanTopPaths) {
      const existing = map.get(row.path);
      if (existing) {
        existing.edgeHits = row.hits;
        existing.totalSignal = Math.max(existing.clientViews, row.hits);
      } else {
        map.set(row.path, {
          path: row.path,
          title: null,
          section: row.section,
          clientViews: 0,
          edgeHits: row.hits,
          totalSignal: row.hits,
          crawlerHits: crawlerHitsByPath.get(row.path) ?? 0,
        });
      }
    }
    const q = pathFilter.trim().toLowerCase();
    return [...map.values()]
      .filter(
        (r) =>
          !q ||
          r.path.toLowerCase().includes(q) ||
          (r.title?.toLowerCase().includes(q) ?? false) ||
          r.section.toLowerCase().includes(q),
      )
      .sort((a, b) => b.totalSignal - a.totalSignal)
      .slice(0, 25);
  }, [clientWin.topPaths, edgeWin.humanTopPaths, crawlerHitsByPath, pathFilter]);

  // Unified Live Human Visit Stream (client SPA visits + edge HTML hits, deduped cleanly)
  const recentHumanFeed = useMemo(() => {
    const items: {
      key: string;
      at: number;
      path: string;
      title: string | null;
      section: string;
      country: string | null;
      device: "desktop" | "mobile";
      referrer: string;
      source: string;
      status?: number;
    }[] = [];
    for (const v of siteAnalytics.recentVisits ?? []) {
      items.push({
        key: `c-${v.at}-${v.path}`,
        at: v.at,
        path: v.path,
        title: v.title ?? null,
        section: v.room,
        country: v.country,
        device: v.device,
        referrer: v.referrer,
        source: "Browser SPA",
      });
    }
    for (const v of edgeTraffic.recentHuman ?? []) {
      items.push({
        key: `e-${v.at}-${v.path}`,
        at: v.at,
        path: v.path,
        title: humanHitsByPath.get(v.path)?.title ?? null,
        section: v.section,
        country: v.country,
        device: v.device,
        referrer: v.referrer,
        source: `Edge ${v.cache}`,
        status: v.status,
      });
    }
    const q = pathFilter.trim().toLowerCase();
    return items
      .filter(
        (r) =>
          !q ||
          r.path.toLowerCase().includes(q) ||
          (r.title?.toLowerCase().includes(q) ?? false) ||
          r.section.toLowerCase().includes(q),
      )
      .sort((a, b) => b.at - a.at)
      .slice(0, 30);
  }, [siteAnalytics.recentVisits, edgeTraffic.recentHuman, humanHitsByPath, pathFilter]);

  // Filtered Bots + Specific Bot Content List
  const visibleBots = useMemo(() => {
    if (selectedCategory === "all") return edgeWin.crawlerTopBots;
    return edgeWin.crawlerTopBots.filter((b) => b.category === selectedCategory);
  }, [edgeWin.crawlerTopBots, selectedCategory]);

  const activeBotRecord = useMemo(
    () => (selectedBot === "all" ? null : edgeWin.crawlerTopBots.find((b) => b.bot === selectedBot) ?? null),
    [edgeWin.crawlerTopBots, selectedBot],
  );

  const visibleCrawledPaths = useMemo(() => {
    const q = pathFilter.trim().toLowerCase();
    if (activeBotRecord) {
      return activeBotRecord.topPaths
        .filter((r) => !q || r.path.toLowerCase().includes(q))
        .map((r) => ({
          path: r.path,
          section: humanHitsByPath.get(r.path)?.title ? "" : "",
          hits: r.hits,
          pct: activeBotRecord.hits > 0 ? Math.round((r.hits / activeBotRecord.hits) * 1000) / 10 : 0,
          humanHits: humanHitsByPath.get(r.path)?.hits ?? 0,
        }));
    }
    return edgeWin.crawlerTopPaths
      .filter((r) => !q || r.path.toLowerCase().includes(q) || r.section.toLowerCase().includes(q))
      .slice(0, 25)
      .map((r) => ({
        path: r.path,
        section: r.section,
        hits: r.hits,
        pct: r.pct,
        humanHits: humanHitsByPath.get(r.path)?.hits ?? 0,
      }));
  }, [activeBotRecord, edgeWin.crawlerTopPaths, humanHitsByPath, pathFilter]);

  const visibleRecentCrawlers = useMemo(() => {
    const q = pathFilter.trim().toLowerCase();
    return (edgeTraffic.recentCrawlers ?? [])
      .filter((r) => {
        if (selectedBot !== "all" && r.bot !== selectedBot) return false;
        if (selectedCategory !== "all" && r.category !== selectedCategory) return false;
        if (q && !r.path.toLowerCase().includes(q) && !r.bot.toLowerCase().includes(q)) return false;
        return true;
      })
      .slice(0, 35);
  }, [edgeTraffic.recentCrawlers, selectedBot, selectedCategory, pathFilter]);

  const maxDailyTotal = Math.max(
    1,
    ...edgeTraffic.dailySeries.map((d) => d.humanHits + d.crawlerHits),
    ...siteAnalytics.dailySeries.map((d) => d.views),
  );

  async function handleRefresh() {
    setRefreshing(true);
    try {
      const res = await fetch("/api/admin/manager-insights", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          edgeTraffic?: EdgeTrafficSummary;
          siteAnalytics?: SiteAnalyticsSummary;
        };
        if (data.edgeTraffic) setEdgeTraffic(data.edgeTraffic);
        if (data.siteAnalytics) setSiteAnalytics(data.siteAnalytics);
      }
    } catch {
      // ignore transient network error
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <section
      id="visitor-intelligence"
      aria-label="In-depth Human and Crawler Visitor Intelligence"
      className="paper-card p-6"
      data-testid="visitor-intelligence-panel"
    >
      {/* Header + Window Selector + Refresh */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-4">
        <div>
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.22em] text-gold">
            Visitor Intelligence · Cloudflare Edge + Browser Telemetry
          </div>
          <h2 className="mt-1 font-serif-display text-2xl font-semibold text-ink sm:text-3xl">
            Humans vs. Crawlers — Exact Content Read &amp; Live Streams
          </h2>
          <p className="mt-1 text-xs text-muted">
            Separates real browser visitors (SPA navigations + HTML landings) from Search Engines,
            AI/LLM crawlers (GPTBot, ClaudeBot, PerplexityBot), Social previews, and SEO bots.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-sm border border-rule bg-surface-2 p-0.5 text-xs">
            {(
              [
                ["today", "Today"],
                ["7d", "Last 7d"],
                ["14d", "Last 14d"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setWindowKey(k)}
                aria-pressed={windowKey === k}
                className={`cursor-pointer rounded-xs px-3 py-1.5 font-semibold transition ${
                  windowKey === k
                    ? "bg-gold text-navy-deep"
                    : "text-ink-soft hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="cursor-pointer rounded-sm border border-gold/50 bg-gold/10 px-3 py-1.5 text-xs font-semibold text-gold transition hover:bg-gold/20 disabled:opacity-50"
          >
            {refreshing ? "Refreshing…" : "↻ Refresh Live"}
          </button>
        </div>
      </div>

      {/* Side-by-Side Human vs Crawler KPI Strip */}
      <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-md border border-gold/35 bg-gold/[0.05] p-4">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.18em] text-gold">
            <span>Human Visitors</span>
            <span className="tnum">{edgeWin.humanSharePct}% edge share</span>
          </div>
          <div className="tnum mt-1.5 flex items-baseline gap-2">
            <span className="font-serif-display text-3xl font-semibold text-ink">
              {Math.max(clientWin.views, edgeWin.humanHits).toLocaleString()}
            </span>
            <span className="text-xs text-muted">
              {clientWin.uniqueVisitors.toLocaleString()} unique
            </span>
          </div>
          <div className="tnum mt-2 text-[11px] text-muted">
            SPA {clientWin.views.toLocaleString()} · Edge HTML {edgeWin.humanHits.toLocaleString()} ·
            Desktop {clientWin.deviceSplit.desktopPct || edgeWin.humanDeviceSplit.desktopPct}%
          </div>
        </div>

        <div className="rounded-md border border-emerald-500/35 bg-emerald-500/[0.05] p-4">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-400">
            <span>All Crawlers &amp; Bots</span>
            <span className="tnum">{edgeWin.crawlerSharePct}% edge share</span>
          </div>
          <div className="tnum mt-1.5 flex items-baseline gap-2">
            <span className="font-serif-display text-3xl font-semibold text-ink">
              {edgeWin.crawlerHits.toLocaleString()}
            </span>
            <span className="text-xs text-muted">
              {edgeWin.crawlerTopBots.length} active bot families
            </span>
          </div>
          <div className="tnum mt-2 text-[11px] text-muted">
            Edge cache offload: <strong className="text-emerald-300">{edgeWin.crawlerCacheHitPct}% HIT</strong> ·{" "}
            {edgeWin.crawlerStatus["4xx"] + edgeWin.crawlerStatus["5xx"]} errors
          </div>
        </div>

        <div className="rounded-md border border-sky-500/35 bg-sky-500/[0.05] p-4">
          <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-sky-400">
            Search vs. AI Crawlers
          </div>
          <div className="tnum mt-1.5 flex items-baseline gap-3">
            <div>
              <span className="font-serif-display text-2xl font-semibold text-emerald-300">
                {(
                  edgeWin.crawlerCategories.find((c) => c.category === "search")?.hits ?? 0
                ).toLocaleString()}
              </span>
              <span className="ml-1 text-[11px] text-muted">Search</span>
            </div>
            <span className="text-muted">/</span>
            <div>
              <span className="font-serif-display text-2xl font-semibold text-sky-300">
                {(
                  edgeWin.crawlerCategories.find((c) => c.category === "ai")?.hits ?? 0
                ).toLocaleString()}
              </span>
              <span className="ml-1 text-[11px] text-muted">AI Bots</span>
            </div>
          </div>
          <div className="tnum mt-2 text-[11px] text-muted">
            Social:{" "}
            {(edgeWin.crawlerCategories.find((c) => c.category === "social")?.hits ?? 0).toLocaleString()} ·
            SEO/Ads:{" "}
            {(edgeWin.crawlerCategories.find((c) => c.category === "seo_ads")?.hits ?? 0).toLocaleString()}
          </div>
        </div>

        <div className="rounded-md border border-rule bg-surface-2/60 p-4">
          <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">
            HTTP Status &amp; 60s Gate
          </div>
          <div className="tnum mt-1.5 flex items-baseline gap-2">
            <span className="font-serif-display text-2xl font-semibold text-ink">
              {clientWin.gateFunnel.converted}
            </span>
            <span className="text-xs text-gold">
              signups ({clientWin.gateFunnel.conversionPct}% conv)
            </span>
          </div>
          <div className="tnum mt-2 text-[11px] text-muted">
            2xx: {(edgeWin.humanStatus["2xx"] + edgeWin.crawlerStatus["2xx"]).toLocaleString()} · 4xx:{" "}
            <span className={edgeWin.crawlerStatus["4xx"] > 0 ? "font-semibold text-amber-300" : ""}>
              {(edgeWin.humanStatus["4xx"] + edgeWin.crawlerStatus["4xx"]).toLocaleString()}
            </span>{" "}
            · 5xx:{" "}
            <span className={edgeWin.crawlerStatus["5xx"] + edgeWin.humanStatus["5xx"] > 0 ? "font-semibold text-red-400" : ""}>
              {(edgeWin.humanStatus["5xx"] + edgeWin.crawlerStatus["5xx"]).toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {/* 7-Day Dual Trend Chart: Humans vs Search Crawlers vs AI Crawlers */}
      <div className="mt-5 rounded-md border border-rule bg-surface-2/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold uppercase tracking-[0.16em] text-muted">
            7-Day Traffic Composition (UTC)
          </span>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-gold" /> Humans
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-400" /> Search Bots
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-sky-400" /> AI Bots
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-slate-400" /> Other Bots
            </span>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-7 gap-2">
          {edgeTraffic.dailySeries.map((day, idx) => {
            const clientDayViews = siteAnalytics.dailySeries[idx]?.views ?? 0;
            const humanVal = Math.max(day.humanHits, clientDayViews);
            const otherBots = Math.max(0, day.crawlerHits - day.searchBots - day.aiBots);
            const dayTotal = humanVal + day.crawlerHits;
            const hPct = Math.round((humanVal / maxDailyTotal) * 100);
            const sPct = Math.round((day.searchBots / maxDailyTotal) * 100);
            const aPct = Math.round((day.aiBots / maxDailyTotal) * 100);
            const oPct = Math.round((otherBots / maxDailyTotal) * 100);
            return (
              <div key={day.date} className="flex flex-col items-center gap-1">
                <div
                  className="flex h-20 w-full flex-col justify-end gap-0.5 rounded-sm bg-background/70 p-1"
                  title={`${day.date}: ${humanVal} humans, ${day.searchBots} search bots, ${day.aiBots} AI bots, ${otherBots} other bots`}
                >
                  {oPct > 0 ? <div className="w-full rounded-xs bg-slate-400/80" style={{ height: `${Math.max(4, oPct)}%` }} /> : null}
                  {aPct > 0 ? <div className="w-full rounded-xs bg-sky-400/85" style={{ height: `${Math.max(4, aPct)}%` }} /> : null}
                  {sPct > 0 ? <div className="w-full rounded-xs bg-emerald-400/85" style={{ height: `${Math.max(4, sPct)}%` }} /> : null}
                  {hPct > 0 ? <div className="w-full rounded-xs bg-gold/90" style={{ height: `${Math.max(4, hPct)}%` }} /> : null}
                  {dayTotal === 0 ? <div className="h-1 w-full rounded-xs bg-rule" /> : null}
                </div>
                <span className="tnum text-[10px] text-muted">{day.date.slice(5)}</span>
                <span className="tnum text-[10px] font-medium text-ink-soft">
                  {humanVal}h / {day.crawlerHits}b
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Navigation Tabs + Content Search Filter */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["humans", `Human Visits & Content (${unifiedHumanContent.length})`],
              ["crawlers", `Crawlers & Pages Crawled (${edgeWin.crawlerTopBots.length} bots)`],
              ["matrix", "Human vs. Crawler Section Matrix"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              aria-pressed={tab === k}
              className={`cursor-pointer rounded-sm border px-3.5 py-2 text-xs font-semibold transition ${
                tab === k
                  ? "border-gold bg-gold/15 text-gold"
                  : "border-rule bg-surface-2/60 text-ink-soft hover:border-gold/50 hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={pathFilter}
          onChange={(e) => setPathFilter(e.target.value)}
          placeholder="Filter by path, article, or bot (e.g. /health, /mimicry, GPTBot)…"
          className="w-full rounded-sm border border-rule bg-background px-3 py-1.5 text-xs text-ink placeholder:text-muted focus:border-gold focus:outline-none sm:w-80"
        />
      </div>

      {/* TAB 1: HUMAN VISITORS & EXACT CONTENT READ */}
      {tab === "humans" ? (
        <div className="mt-5 space-y-6">
          <div className="grid gap-6 lg:grid-cols-[1.35fr_0.65fr]">
            {/* Exact Pages Humans Are Reading */}
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-gold">
                  Exact Content Humans Are Reading ({windowKey === "today" ? "Today" : windowKey})
                </h3>
                <span className="text-[11px] text-muted">Sorted by total human reads</span>
              </div>

              {unifiedHumanContent.length === 0 ? (
                <div className="mt-3 rounded-sm border border-dashed border-rule bg-surface-2/40 p-5 text-xs text-muted">
                  No human content hits recorded in this window yet. As real non-admin browsers
                  read stories, Health guides, Mimicry teardowns, or Trends, exact URLs and titles
                  appear here live.
                </div>
              ) : (
                <div className="mt-3 overflow-x-auto rounded-md border border-rule">
                  <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-rule bg-surface-2 text-[10px] uppercase tracking-[0.14em] text-muted">
                        <th className="px-3 py-2.5">Content Page &amp; Title</th>
                        <th className="px-3 py-2.5">Section</th>
                        <th className="px-3 py-2.5 text-right">Human</th>
                        <th className="px-3 py-2.5 text-right">Crawlers</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule">
                      {unifiedHumanContent.map((row) => (
                        <tr key={row.path} className="hover:bg-surface-2/40">
                          <td className="px-3 py-2.5">
                            <Link
                              href={row.path}
                              target="_blank"
                              className="block font-medium text-ink hover:text-gold"
                            >
                              {row.title ?? humanizeSlugPath(row.path)}
                            </Link>
                            <code className="text-[10.5px] text-muted">{row.path}</code>
                          </td>
                          <td className="px-3 py-2.5">
                            <span className="rounded-sm bg-surface-2 px-2 py-0.5 font-mono text-[10.5px] text-ink-soft">
                              {row.section}
                            </span>
                          </td>
                          <td className="tnum px-3 py-2.5 text-right font-semibold text-gold">
                            {row.totalSignal.toLocaleString()}
                          </td>
                          <td className="tnum px-3 py-2.5 text-right text-emerald-400">
                            {row.crawlerHits > 0 ? row.crawlerHits.toLocaleString() : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Human Rooms, Geo & External Referrers */}
            <div className="space-y-5">
              <div className="rounded-md border border-rule bg-surface-2/40 p-4">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                  Top Sections (Human)
                </h3>
                <ul className="mt-2.5 space-y-1.5 text-xs">
                  {(clientWin.topRooms.length > 0
                    ? clientWin.topRooms.slice(0, 10).map((r) => ({
                        section: r.room,
                        hits: r.views,
                        pct: r.pct,
                      }))
                    : edgeWin.humanTopSections.slice(0, 10)
                  ).map((row) => (
                    <li key={row.section} className="flex items-center justify-between gap-2">
                      <code className="truncate text-ink">{row.section}</code>
                      <span className="tnum shrink-0 text-ink-soft">
                        {row.hits.toLocaleString()} ({row.pct}%)
                      </span>
                    </li>
                  ))}
                  {clientWin.topRooms.length === 0 && edgeWin.humanTopSections.length === 0 ? (
                    <li className="text-muted">Listening for browser traffic…</li>
                  ) : null}
                </ul>
              </div>

              <div className="rounded-md border border-rule bg-surface-2/40 p-4">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                  Top Countries &amp; Referrers
                </h3>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(clientWin.topCountries.length > 0
                    ? clientWin.topCountries.slice(0, 8).map((c) => ({
                        country: c.country,
                        hits: c.views,
                      }))
                    : edgeWin.humanTopCountries.slice(0, 8)
                  ).map((c) => (
                    <span
                      key={c.country}
                      className="tnum rounded-full border border-rule bg-surface px-2.5 py-0.5 text-[11px] text-ink-soft"
                    >
                      {c.country} · {c.hits}
                    </span>
                  ))}
                </div>
                <ul className="mt-3 space-y-1 border-t border-rule/60 pt-2.5 text-xs">
                  {(clientWin.topReferrers.length > 0
                    ? clientWin.topReferrers.slice(0, 6).map((r) => ({
                        host: r.host,
                        hits: r.views,
                        pct: r.pct,
                      }))
                    : edgeWin.humanTopReferrers.slice(0, 6)
                  ).map((r) => (
                    <li key={r.host} className="flex items-center justify-between gap-2">
                      <span className="truncate text-ink-soft">{r.host}</span>
                      <span className="tnum shrink-0 text-muted">
                        {r.hits} ({r.pct}%)
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Live Recent Human Visits Feed */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-gold">
              Live Recent Human Visits Stream ({recentHumanFeed.length})
            </h3>
            {recentHumanFeed.length === 0 ? (
              <p className="mt-2 text-xs text-muted">
                Recent non-admin human pageviews will stream here automatically.
              </p>
            ) : (
              <div className="mt-2.5 max-h-80 overflow-auto rounded-md border border-rule">
                <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                  <thead className="sticky top-0 bg-surface-2 text-[10px] uppercase tracking-[0.14em] text-muted">
                    <tr className="border-b border-rule">
                      <th className="px-3 py-2">Time (UTC)</th>
                      <th className="px-3 py-2">Content Visited</th>
                      <th className="px-3 py-2">Geo / Device</th>
                      <th className="px-3 py-2">Referrer</th>
                      <th className="px-3 py-2 text-right">Capture</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule">
                    {recentHumanFeed.map((ev) => (
                      <tr key={ev.key} className="hover:bg-surface-2/40">
                        <td className="tnum whitespace-nowrap px-3 py-2 text-[11px] text-muted">
                          {formatTimeUtc(ev.at)}
                        </td>
                        <td className="px-3 py-2">
                          <Link
                            href={ev.path}
                            target="_blank"
                            className="font-medium text-ink hover:text-gold"
                          >
                            {ev.title ?? ev.path}
                          </Link>
                          {ev.title ? (
                            <div className="font-mono text-[10px] text-muted">{ev.path}</div>
                          ) : null}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-[11px] text-ink-soft">
                          {ev.country ?? "—"} · {ev.device}
                        </td>
                        <td className="max-w-[160px] truncate px-3 py-2 text-[11px] text-muted">
                          {ev.referrer}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right text-[10.5px]">
                          <span className="rounded-sm bg-surface-2 px-1.5 py-0.5 text-ink-soft">
                            {ev.source}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* TAB 2: CRAWLERS & EXACT PAGES CRAWLED */}
      {tab === "crawlers" ? (
        <div className="mt-5 space-y-6">
          {/* Category Filter Strip */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {edgeWin.crawlerCategories.map((cat) => {
              const active = selectedCategory === cat.category;
              return (
                <button
                  key={cat.category}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(active ? "all" : cat.category);
                    setSelectedBot("all");
                  }}
                  aria-pressed={active}
                  className={`cursor-pointer rounded-md border p-3 text-left transition ${
                    active
                      ? "border-gold bg-gold/10"
                      : "border-rule bg-surface-2/40 hover:border-gold/40"
                  }`}
                >
                  <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                    {CATEGORY_SHORT_LABEL[cat.category]}
                  </div>
                  <div className="tnum mt-1 flex items-baseline justify-between">
                    <span className="font-serif-display text-2xl font-semibold text-ink">
                      {cat.hits.toLocaleString()}
                    </span>
                    <span className="text-[11px] text-ink-soft">{cat.pct}%</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Interactive Bot Selector Pills */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">
                Inspect Individual Crawler — Click Any Bot to Filter Exact Pages Read
              </h3>
              {selectedBot !== "all" || selectedCategory !== "all" ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedBot("all");
                    setSelectedCategory("all");
                  }}
                  className="cursor-pointer text-xs text-gold underline decoration-gold/40"
                >
                  Reset bot filter
                </button>
              ) : null}
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedBot("all")}
                aria-pressed={selectedBot === "all"}
                className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  selectedBot === "all"
                    ? "border-gold bg-gold text-navy-deep"
                    : "border-rule bg-surface-2 text-ink-soft hover:border-gold/50"
                }`}
              >
                All Bots ({edgeWin.crawlerHits.toLocaleString()})
              </button>
              {visibleBots.map((b) => {
                const active = selectedBot === b.bot;
                return (
                  <button
                    key={b.bot}
                    type="button"
                    onClick={() => setSelectedBot(active ? "all" : b.bot)}
                    aria-pressed={active}
                    className={`tnum cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      active
                        ? "border-gold bg-gold text-navy-deep"
                        : `${CATEGORY_BADGE[b.category]} hover:brightness-110`
                    }`}
                  >
                    {b.bot} · {b.hits.toLocaleString()}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Exact Pages Crawled + Crawler Section Breakdown */}
          <div className="grid gap-6 lg:grid-cols-[1.35fr_0.65fr]">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-gold">
                {activeBotRecord
                  ? `Exact Content Crawled by ${activeBotRecord.bot} (${activeBotRecord.hits.toLocaleString()} hits)`
                  : `Top Crawled Content Across All Bots (${windowKey === "today" ? "Today" : windowKey})`}
              </h3>
              {visibleCrawledPaths.length === 0 ? (
                <div className="mt-3 rounded-sm border border-dashed border-rule bg-surface-2/40 p-5 text-xs text-muted">
                  Edge crawler telemetry is armed inside <code className="text-ink-soft">cloudflare-worker.mjs</code>.
                  As Googlebot, Bingbot, GPTBot, ClaudeBot, PerplexityBot, and social unfurlers hit
                  live pages (even from edge cache!), exact URLs appear here automatically.
                </div>
              ) : (
                <div className="mt-3 overflow-x-auto rounded-md border border-rule">
                  <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-rule bg-surface-2 text-[10px] uppercase tracking-[0.14em] text-muted">
                        <th className="px-3 py-2.5">Crawled URL</th>
                        <th className="px-3 py-2.5 text-right">Crawler Hits</th>
                        <th className="px-3 py-2.5 text-right">Share</th>
                        <th className="px-3 py-2.5 text-right">Human Reads</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule">
                      {visibleCrawledPaths.map((row) => (
                        <tr key={row.path} className="hover:bg-surface-2/40">
                          <td className="px-3 py-2.5">
                            <Link
                              href={row.path}
                              target="_blank"
                              className="block font-mono text-[11.5px] font-medium text-ink hover:text-gold"
                            >
                              {row.path}
                            </Link>
                          </td>
                          <td className="tnum px-3 py-2.5 text-right font-semibold text-emerald-400">
                            {row.hits.toLocaleString()}
                          </td>
                          <td className="tnum px-3 py-2.5 text-right text-muted">{row.pct}%</td>
                          <td className="tnum px-3 py-2.5 text-right text-gold">
                            {row.humanHits > 0 ? row.humanHits.toLocaleString() : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="rounded-md border border-rule bg-surface-2/40 p-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                Crawler Activity by Section
              </h3>
              <ul className="mt-2.5 space-y-1.5 text-xs">
                {edgeWin.crawlerTopSections.slice(0, 14).map((row) => (
                  <li key={row.section} className="flex items-center justify-between gap-2">
                    <code className="truncate text-ink">{row.section}</code>
                    <span className="tnum shrink-0 text-emerald-300">
                      {row.hits.toLocaleString()} ({row.pct}%)
                    </span>
                  </li>
                ))}
                {edgeWin.crawlerTopSections.length === 0 ? (
                  <li className="text-muted">Listening for edge crawlers…</li>
                ) : null}
              </ul>
            </div>
          </div>

          {/* Live Recent Crawler Hits Stream */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">
              Live Recent Crawler Hits Stream ({visibleRecentCrawlers.length})
            </h3>
            {visibleRecentCrawlers.length === 0 ? (
              <p className="mt-2 text-xs text-muted">
                Recent Search Engine, AI bot, and Social unfurler hits will stream here live from Cloudflare PoPs.
              </p>
            ) : (
              <div className="mt-2.5 max-h-80 overflow-auto rounded-md border border-rule">
                <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                  <thead className="sticky top-0 bg-surface-2 text-[10px] uppercase tracking-[0.14em] text-muted">
                    <tr className="border-b border-rule">
                      <th className="px-3 py-2">Time (UTC)</th>
                      <th className="px-3 py-2">Crawler</th>
                      <th className="px-3 py-2">Crawled Content URL</th>
                      <th className="px-3 py-2">Geo</th>
                      <th className="px-3 py-2 text-right">Cache / HTTP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule">
                    {visibleRecentCrawlers.map((ev, idx) => (
                      <tr key={`${ev.at}-${ev.bot}-${idx}`} className="hover:bg-surface-2/40">
                        <td className="tnum whitespace-nowrap px-3 py-2 text-[11px] text-muted">
                          {formatTimeUtc(ev.at)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${CATEGORY_BADGE[ev.category]}`}
                          >
                            {ev.bot}
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <Link
                            href={ev.path}
                            target="_blank"
                            className="font-mono text-[11px] text-ink hover:text-gold"
                          >
                            {ev.path}
                          </Link>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-[11px] text-muted">
                          {ev.country ?? "—"}
                        </td>
                        <td className="tnum whitespace-nowrap px-3 py-2 text-right text-[11px]">
                          <span
                            className={`mr-1.5 rounded-sm px-1.5 py-0.5 text-[10px] font-semibold ${
                              ev.cache === "HIT"
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-surface-2 text-muted"
                            }`}
                          >
                            {ev.cache}
                          </span>
                          <span
                            className={`font-mono font-semibold ${
                              ev.status >= 400 ? "text-red-400" : "text-ink-soft"
                            }`}
                          >
                            {ev.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* TAB 3: HUMAN VS CRAWLER SECTION MATRIX */}
      {tab === "matrix" ? (
        <div className="mt-5">
          <p className="mb-3 text-xs text-muted">
            Compare where real humans spend attention vs. where Googlebot &amp; AI bots spend crawl
            budget. High-crawl / low-human sections indicate fresh SEO inventory awaiting ranking
            lift; high-human / low-crawl sections may benefit from stronger internal links or sitemap
            prominence.
          </p>
          <div className="overflow-x-auto rounded-md border border-rule">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-rule bg-surface-2 text-[10px] uppercase tracking-[0.14em] text-muted">
                  <th className="px-4 py-2.5">Site Section</th>
                  <th className="px-4 py-2.5 text-right">Human Hits</th>
                  <th className="px-4 py-2.5 text-right">Human %</th>
                  <th className="px-4 py-2.5 text-right">Crawler Hits</th>
                  <th className="px-4 py-2.5 text-right">Crawler %</th>
                  <th className="px-4 py-2.5 text-right">Signal Readout</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {edgeWin.sectionComparison.map((row) => {
                  const isMachine =
                    row.section.includes("sitemap") ||
                    row.section.includes("llms") ||
                    row.section.includes("feed") ||
                    row.section.includes("robots") ||
                    row.section.includes("api");
                  const tag = isMachine
                    ? { label: "Discovery / API", cls: "bg-slate-500/15 text-slate-300" }
                    : row.crawlerHits > row.humanHits * 3 && row.crawlerHits >= 5
                      ? { label: "Heavy Crawl · SEO Ramp", cls: "bg-sky-500/15 text-sky-300" }
                      : row.humanHits > row.crawlerHits * 2 && row.humanHits >= 5
                        ? { label: "Reader Favorite", cls: "bg-gold/15 text-gold" }
                        : { label: "Balanced Pickup", cls: "bg-emerald-500/15 text-emerald-300" };
                  return (
                    <tr key={row.section} className="hover:bg-surface-2/40">
                      <td className="px-4 py-2.5 font-mono font-medium text-ink">{row.section}</td>
                      <td className="tnum px-4 py-2.5 text-right font-semibold text-gold">
                        {row.humanHits.toLocaleString()}
                      </td>
                      <td className="tnum px-4 py-2.5 text-right text-muted">{row.humanPct}%</td>
                      <td className="tnum px-4 py-2.5 text-right font-semibold text-emerald-400">
                        {row.crawlerHits.toLocaleString()}
                      </td>
                      <td className="tnum px-4 py-2.5 text-right text-muted">{row.crawlerPct}%</td>
                      <td className="px-4 py-2.5 text-right">
                        <span className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${tag.cls}`}>
                          {tag.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {edgeWin.sectionComparison.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-muted">
                      Edge comparison matrix populates automatically as human &amp; bot requests arrive.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </section>
  );
}
