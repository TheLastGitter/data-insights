import { readDoc } from "./storage";

/**
 * TypeScript reader & summarizer for `edge-traffic-telemetry.json` written by
 * `cloudflare-worker.mjs` (`edge-traffic-telemetry.mjs`).
 *
 * Gives the Manager Desk full-depth visibility into BOTH:
 *  - Edge-observed Human visits (exact pages, sections, countries, devices, referrers, cache HIT/MISS)
 *  - Edge-observed Crawler visits (exact bot family, category [Search / AI / Social / SEO / Feeds],
 *    per-bot content URLs crawled, HTTP status health, and live recent hit streams).
 */

export const EDGE_TELEMETRY_DOC = "edge-traffic-telemetry.json";

export type CrawlerCategory = "search" | "ai" | "social" | "seo_ads" | "feed_monitor";

export const CRAWLER_CATEGORY_LABELS: Record<
  CrawlerCategory,
  { label: string; shortLabel: string; accent: string }
> = {
  search: { label: "Search Engines", shortLabel: "Search", accent: "#10B981" },
  ai: { label: "AI & LLM Crawlers", shortLabel: "AI Bots", accent: "#60A5FA" },
  social: { label: "Social Link Previews", shortLabel: "Social", accent: "#F59E0B" },
  seo_ads: { label: "SEO & Ad Verification", shortLabel: "SEO / Ads", accent: "#C084FC" },
  feed_monitor: { label: "Feeds, Monitors & Scripts", shortLabel: "Feeds / Other", accent: "#94A3B8" },
};

export interface StatusCounts {
  "2xx": number;
  "3xx": number;
  "4xx": number;
  "5xx": number;
}

export interface EdgeDayHuman {
  hits: number;
  cacheHits: number;
  cacheMisses: number;
  bySection: Record<string, number>;
  byPath: Record<string, number>;
  byCountry: Record<string, number>;
  byDevice: { desktop: number; mobile: number };
  byReferrer: Record<string, number>;
  byStatus: StatusCounts;
}

export interface EdgeDayCrawler {
  hits: number;
  cacheHits: number;
  cacheMisses: number;
  byBot: Record<string, number>;
  byCategory: Record<CrawlerCategory, number>;
  bySection: Record<string, number>;
  byPath: Record<string, number>;
  byBotTopPaths: Record<string, Record<string, number>>;
  byCountry: Record<string, number>;
  byStatus: StatusCounts;
}

export interface EdgeTrafficDay {
  date: string;
  human: EdgeDayHuman;
  crawler: EdgeDayCrawler;
}

export interface RecentHumanEdgeHit {
  at: number;
  path: string;
  section: string;
  country: string | null;
  device: "desktop" | "mobile";
  referrer: string;
  cache: "HIT" | "MISS";
  status: number;
}

export interface RecentCrawlerEdgeHit {
  at: number;
  bot: string;
  category: CrawlerCategory;
  path: string;
  section: string;
  country: string | null;
  cache: "HIT" | "MISS";
  status: number;
}

export interface EdgeTrafficStore {
  days: Record<string, EdgeTrafficDay>;
  recentHuman: RecentHumanEdgeHit[];
  recentCrawlers: RecentCrawlerEdgeHit[];
  updatedAt: number;
}

export interface RankedContentRow {
  path: string;
  section: string;
  hits: number;
  pct: number;
}

export interface BotDetailSummary {
  bot: string;
  category: CrawlerCategory;
  hits: number;
  pct: number;
  topPaths: { path: string; hits: number }[];
}

export interface SectionComparisonRow {
  section: string;
  humanHits: number;
  crawlerHits: number;
  humanPct: number;
  crawlerPct: number;
}

export interface EdgeWindowSummary {
  totalHits: number;
  humanHits: number;
  crawlerHits: number;
  humanSharePct: number;
  crawlerSharePct: number;
  humanCacheHitPct: number;
  crawlerCacheHitPct: number;
  humanStatus: StatusCounts;
  crawlerStatus: StatusCounts;
  humanDeviceSplit: { desktop: number; mobile: number; desktopPct: number; mobilePct: number };
  humanTopSections: { section: string; hits: number; pct: number }[];
  humanTopPaths: RankedContentRow[];
  humanTopCountries: { country: string; hits: number; pct: number }[];
  humanTopReferrers: { host: string; hits: number; pct: number }[];
  crawlerCategories: { category: CrawlerCategory; label: string; hits: number; pct: number }[];
  crawlerTopBots: BotDetailSummary[];
  crawlerTopSections: { section: string; hits: number; pct: number }[];
  crawlerTopPaths: RankedContentRow[];
  crawlerTopCountries: { country: string; hits: number; pct: number }[];
  sectionComparison: SectionComparisonRow[];
}

export interface EdgeTrafficSummary {
  todayDate: string;
  updatedAt: number;
  trackedDays: number;
  today: EdgeWindowSummary;
  last7d: EdgeWindowSummary;
  last14d: EdgeWindowSummary;
  dailySeries: {
    date: string;
    humanHits: number;
    crawlerHits: number;
    searchBots: number;
    aiBots: number;
  }[];
  recentHuman: RecentHumanEdgeHit[];
  recentCrawlers: RecentCrawlerEdgeHit[];
}

function utcDateKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function pct(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0;
}

function inferSectionFromPath(pathname: string): string {
  const p = (pathname || "/").toLowerCase();
  if (p === "/") return "/";
  if (p === "/health") return "/health";
  if (p.startsWith("/health/")) return "/health/[slug]";
  if (p === "/mimicry") return "/mimicry";
  if (p.startsWith("/mimicry/")) return "/mimicry/[slug]";
  if (p.startsWith("/story/")) return "/story/[id]";
  if (p === "/trends") return "/trends";
  if (p.startsWith("/trends/")) return "/trends/[key]";
  if (p === "/ideas") return "/ideas";
  if (p.startsWith("/ideas/")) return "/ideas/[slug]";
  if (p === "/categories") return "/categories";
  if (p.startsWith("/category/")) return "/category/[slug]";
  if (p.startsWith("/topics/")) return "/topics/[topic]";
  if (p === "/analytics") return "/analytics";
  if (p === "/creators") return "/creators";
  if (p.startsWith("/launch")) return "/launch";
  if (p.startsWith("/report")) return "/report";
  if (p.startsWith("/weekly")) return "/weekly";
  if (p.startsWith("/history")) return "/history";
  if (p === "/search") return "/search";
  if (p.startsWith("/sources")) return "/sources";
  if (p === "/sitemap.xml" || p === "/news-sitemap.xml" || p.startsWith("/sitemaps/")) return "/sitemaps";
  if (p === "/feed.xml") return "/feed.xml";
  if (p === "/llms.txt" || p === "/llms-full.txt") return "/llms.txt";
  if (p === "/robots.txt" || p === "/ads.txt") return "/robots & ads.txt";
  if (p.startsWith("/api/")) return "/api (public)";
  return "/other";
}

function inferBotCategory(botName: string): CrawlerCategory {
  const b = botName.toLowerCase();
  if (
    b.includes("googlebot") ||
    b.includes("google-inspection") ||
    b.includes("googleother") ||
    b.includes("bing") ||
    b.includes("applebot") && !b.includes("extended") ||
    b.includes("duckduck") ||
    b.includes("yandex") ||
    b.includes("baidu") ||
    b.includes("slurp") ||
    b.includes("qwant") ||
    b.includes("seznam") ||
    b.includes("ecosia") ||
    b.includes("mojeek")
  ) {
    return "search";
  }
  if (
    b.includes("gpt") ||
    b.includes("oai-") ||
    b.includes("chatgpt") ||
    b.includes("claude") ||
    b.includes("perplexity") ||
    b.includes("extended") ||
    b.includes("meta-external") ||
    b.includes("amazonbot") ||
    b.includes("bytespider") ||
    b.includes("ccbot") ||
    b.includes("cohere") ||
    b.includes("diffbot") ||
    b.includes("youbot") ||
    b.includes("mistral") ||
    b.includes("deepseek") ||
    b.includes("exa") ||
    b.includes("timpi")
  ) {
    return "ai";
  }
  if (
    b.includes("twitter") ||
    b.includes("facebook") ||
    b.includes("linkedin") ||
    b.includes("slack") ||
    b.includes("discord") ||
    b.includes("whatsapp") ||
    b.includes("telegram") ||
    b.includes("pinterest") ||
    b.includes("reddit") ||
    b.includes("bluesky")
  ) {
    return "social";
  }
  if (
    b.includes("adsbot") ||
    b.includes("mediapartners") ||
    b.includes("ahrefs") ||
    b.includes("semrush") ||
    b.includes("mj12") ||
    b.includes("dotbot") ||
    b.includes("petal") ||
    b.includes("barkrowler") ||
    b.includes("dataforseo") ||
    b.includes("awario") ||
    b.includes("screaming frog")
  ) {
    return "seo_ads";
  }
  return "feed_monitor";
}

function aggregateEdgeDays(days: EdgeTrafficDay[]): EdgeWindowSummary {
  let humanHits = 0;
  let humanCacheHits = 0;
  let humanDesktop = 0;
  let humanMobile = 0;
  const humanStatus: StatusCounts = { "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0 };
  const humanSections: Record<string, number> = {};
  const humanPaths: Record<string, number> = {};
  const humanCountries: Record<string, number> = {};
  const humanReferrers: Record<string, number> = {};

  let crawlerHits = 0;
  let crawlerCacheHits = 0;
  const crawlerStatus: StatusCounts = { "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0 };
  const crawlerBots: Record<string, number> = {};
  const crawlerCats: Record<CrawlerCategory, number> = {
    search: 0,
    ai: 0,
    social: 0,
    seo_ads: 0,
    feed_monitor: 0,
  };
  const crawlerSections: Record<string, number> = {};
  const crawlerPaths: Record<string, number> = {};
  const crawlerCountries: Record<string, number> = {};
  const botPathsAgg: Record<string, Record<string, number>> = {};

  for (const d of days) {
    const h = d.human;
    if (h) {
      humanHits += h.hits || 0;
      humanCacheHits += h.cacheHits || 0;
      humanDesktop += h.byDevice?.desktop || 0;
      humanMobile += h.byDevice?.mobile || 0;
      humanStatus["2xx"] += h.byStatus?.["2xx"] || 0;
      humanStatus["3xx"] += h.byStatus?.["3xx"] || 0;
      humanStatus["4xx"] += h.byStatus?.["4xx"] || 0;
      humanStatus["5xx"] += h.byStatus?.["5xx"] || 0;
      for (const [k, v] of Object.entries(h.bySection ?? {})) humanSections[k] = (humanSections[k] ?? 0) + v;
      for (const [k, v] of Object.entries(h.byPath ?? {})) humanPaths[k] = (humanPaths[k] ?? 0) + v;
      for (const [k, v] of Object.entries(h.byCountry ?? {})) humanCountries[k] = (humanCountries[k] ?? 0) + v;
      for (const [k, v] of Object.entries(h.byReferrer ?? {})) humanReferrers[k] = (humanReferrers[k] ?? 0) + v;
    }
    const c = d.crawler;
    if (c) {
      crawlerHits += c.hits || 0;
      crawlerCacheHits += c.cacheHits || 0;
      crawlerStatus["2xx"] += c.byStatus?.["2xx"] || 0;
      crawlerStatus["3xx"] += c.byStatus?.["3xx"] || 0;
      crawlerStatus["4xx"] += c.byStatus?.["4xx"] || 0;
      crawlerStatus["5xx"] += c.byStatus?.["5xx"] || 0;
      for (const [k, v] of Object.entries(c.byBot ?? {})) crawlerBots[k] = (crawlerBots[k] ?? 0) + v;
      for (const cat of Object.keys(crawlerCats) as CrawlerCategory[]) {
        crawlerCats[cat] += c.byCategory?.[cat] || 0;
      }
      for (const [k, v] of Object.entries(c.bySection ?? {})) crawlerSections[k] = (crawlerSections[k] ?? 0) + v;
      for (const [k, v] of Object.entries(c.byPath ?? {})) crawlerPaths[k] = (crawlerPaths[k] ?? 0) + v;
      for (const [k, v] of Object.entries(c.byCountry ?? {})) crawlerCountries[k] = (crawlerCountries[k] ?? 0) + v;
      for (const [bot, pmap] of Object.entries(c.byBotTopPaths ?? {})) {
        const dest = (botPathsAgg[bot] ??= {});
        for (const [p, cnt] of Object.entries(pmap ?? {})) {
          dest[p] = (dest[p] ?? 0) + cnt;
        }
      }
    }
  }

  const totalHits = humanHits + crawlerHits;
  const totalHumanDev = humanDesktop + humanMobile;
  const totalHumanCountry = Object.values(humanCountries).reduce((a, b) => a + b, 0);
  const totalHumanRef = Object.values(humanReferrers).reduce((a, b) => a + b, 0);
  const totalCrawlerCountry = Object.values(crawlerCountries).reduce((a, b) => a + b, 0);

  const allSectionKeys = new Set([
    ...Object.keys(humanSections),
    ...Object.keys(crawlerSections),
  ]);
  const sectionComparison: SectionComparisonRow[] = [...allSectionKeys]
    .map((section) => {
      const hCount = humanSections[section] ?? 0;
      const cCount = crawlerSections[section] ?? 0;
      return {
        section,
        humanHits: hCount,
        crawlerHits: cCount,
        humanPct: pct(hCount, humanHits),
        crawlerPct: pct(cCount, crawlerHits),
      };
    })
    .sort((a, b) => b.humanHits + b.crawlerHits - (a.humanHits + a.crawlerHits))
    .slice(0, 18);

  return {
    totalHits,
    humanHits,
    crawlerHits,
    humanSharePct: pct(humanHits, totalHits),
    crawlerSharePct: pct(crawlerHits, totalHits),
    humanCacheHitPct: pct(humanCacheHits, humanHits),
    crawlerCacheHitPct: pct(crawlerCacheHits, crawlerHits),
    humanStatus,
    crawlerStatus,
    humanDeviceSplit: {
      desktop: humanDesktop,
      mobile: humanMobile,
      desktopPct: pct(humanDesktop, totalHumanDev),
      mobilePct: pct(humanMobile, totalHumanDev),
    },
    humanTopSections: Object.entries(humanSections)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14)
      .map(([section, hits]) => ({ section, hits, pct: pct(hits, humanHits) })),
    humanTopPaths: Object.entries(humanPaths)
      .filter(([p]) => p !== "OTHER")
      .sort((a, b) => b[1] - a[1])
      .slice(0, 25)
      .map(([p, hits]) => ({
        path: p,
        section: inferSectionFromPath(p),
        hits,
        pct: pct(hits, humanHits),
      })),
    humanTopCountries: Object.entries(humanCountries)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([country, hits]) => ({ country, hits, pct: pct(hits, totalHumanCountry) })),
    humanTopReferrers: Object.entries(humanReferrers)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([host, hits]) => ({ host, hits, pct: pct(hits, totalHumanRef) })),
    crawlerCategories: (Object.keys(crawlerCats) as CrawlerCategory[])
      .map((category) => ({
        category,
        label: CRAWLER_CATEGORY_LABELS[category].label,
        hits: crawlerCats[category],
        pct: pct(crawlerCats[category], crawlerHits),
      }))
      .sort((a, b) => b.hits - a.hits),
    crawlerTopBots: Object.entries(crawlerBots)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([bot, hits]) => ({
        bot,
        category: inferBotCategory(bot),
        hits,
        pct: pct(hits, crawlerHits),
        topPaths: Object.entries(botPathsAgg[bot] ?? {})
          .filter(([p]) => p !== "OTHER")
          .sort((a, b) => b[1] - a[1])
          .slice(0, 12)
          .map(([p, count]) => ({ path: p, hits: count })),
      })),
    crawlerTopSections: Object.entries(crawlerSections)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 16)
      .map(([section, hits]) => ({ section, hits, pct: pct(hits, crawlerHits) })),
    crawlerTopPaths: Object.entries(crawlerPaths)
      .filter(([p]) => p !== "OTHER")
      .sort((a, b) => b[1] - a[1])
      .slice(0, 30)
      .map(([p, hits]) => ({
        path: p,
        section: inferSectionFromPath(p),
        hits,
        pct: pct(hits, crawlerHits),
      })),
    crawlerTopCountries: Object.entries(crawlerCountries)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([country, hits]) => ({ country, hits, pct: pct(hits, totalCrawlerCountry) })),
    sectionComparison,
  };
}

/** Read and summarize edge-captured Human & Crawler telemetry across Today, 7d, and 14d windows. */
export async function summarizeEdgeTraffic(now = Date.now()): Promise<EdgeTrafficSummary> {
  const store = (await readDoc<EdgeTrafficStore>(EDGE_TELEMETRY_DOC, { fresh: true })) ?? {
    days: {},
    recentHuman: [],
    recentCrawlers: [],
    updatedAt: 0,
  };
  const daysMap = store.days && typeof store.days === "object" ? store.days : {};
  const todayDate = utcDateKey(now);

  const windowDates = (count: number): string[] => {
    const out: string[] = [];
    for (let i = count - 1; i >= 0; i--) {
      out.push(utcDateKey(now - i * 86_400_000));
    }
    return out;
  };

  const dates7 = windowDates(7);
  const dates14 = windowDates(14);
  const pick = (dates: string[]) =>
    dates.map((d) => daysMap[d]).filter((e): e is EdgeTrafficDay => Boolean(e));

  const dailySeries = dates7.map((date) => {
    const d = daysMap[date];
    return {
      date,
      humanHits: d?.human?.hits ?? 0,
      crawlerHits: d?.crawler?.hits ?? 0,
      searchBots: d?.crawler?.byCategory?.search ?? 0,
      aiBots: d?.crawler?.byCategory?.ai ?? 0,
    };
  });

  return {
    todayDate,
    updatedAt: store.updatedAt || 0,
    trackedDays: Object.keys(daysMap).length,
    today: aggregateEdgeDays(pick([todayDate])),
    last7d: aggregateEdgeDays(pick(dates7)),
    last14d: aggregateEdgeDays(pick(dates14)),
    dailySeries,
    recentHuman: Array.isArray(store.recentHuman) ? store.recentHuman.slice(0, 45) : [],
    recentCrawlers: Array.isArray(store.recentCrawlers) ? store.recentCrawlers.slice(0, 60) : [],
  };
}
