/**
 * Privacy-safe, zero-dependency Cloudflare Edge traffic & crawler telemetry module.
 *
 * Shared by `cloudflare-worker.mjs` (edge capture on BOTH cache HITs and SSR MISSes
 * via `ctx.waitUntil` at 0ms response latency) and `src/lib/edgeTraffic.ts` (Manager Desk
 * summarization + unit tests).
 *
 * Stores ONLY aggregate daily counts + bounded recent path streams in `edge-traffic-telemetry.json`
 * inside `STORE_KV` (14 UTC days retention, ~50–120 KB). Never stores IP addresses, cookies,
 * query secrets, or PII.
 */

export const EDGE_TELEMETRY_DOC = "edge-traffic-telemetry.json";
export const EDGE_MAX_DAYS = 14;
const MAX_PATHS_PER_DAY = 140;
const MAX_COUNTRIES_PER_DAY = 40;
const MAX_REFERRERS_PER_DAY = 30;
const MAX_BOT_PATHS = 18;
const MAX_RECENT_HUMAN = 50;
const MAX_RECENT_CRAWLERS = 65;

const FLUSH_EVENT_THRESHOLD = 10;
const FLUSH_INTERVAL_MS = 15_000;

const STATIC_EXT_RE =
  /\.(?:ico|png|jpe?g|gif|webp|avif|svg|css|js|mjs|cjs|map|woff2?|ttf|eot|mp4|webm|pdf|zip|br|gz)$/i;

const SKIP_PREFIXES = [
  "/_next/",
  "/admin",
  "/manager",
  "/profile",
  "/kits",
  "/readers",
  "/api/admin",
  "/api/telemetry",
  "/api/subscribe",
  "/api/profile",
  "/api/refresh",
  "/api/scheduler",
  "/api/img",
  "/api/story-image",
  "/api/inspiration/portrait",
  "/api/likes",
  "/api/stories/",
  "/api/health-atlas/",
  "/api/mimicry/",
  "/api/launch/",
];

/**
 * Ordered crawler signature table. More specific patterns come first
 * (e.g. `Google-InspectionTool` and `AdsBot-Google` before `Googlebot`).
 */
const CRAWLER_SIGNATURES = [
  // Search Engines
  { re: /google-inspectiontool/i, bot: "Google-InspectionTool", category: "search" },
  { re: /adsbot-google/i, bot: "AdsBot-Google", category: "seo_ads" },
  { re: /mediapartners-google/i, bot: "Mediapartners-Google", category: "seo_ads" },
  { re: /google-extended/i, bot: "Google-Extended", category: "ai" },
  { re: /googleother/i, bot: "GoogleOther", category: "search" },
  { re: /googlebot/i, bot: "Googlebot", category: "search" },
  { re: /bingpreview/i, bot: "BingPreview", category: "search" },
  { re: /bingbot|msnbot/i, bot: "Bingbot", category: "search" },
  { re: /applebot-extended/i, bot: "Applebot-Extended", category: "ai" },
  { re: /applebot/i, bot: "Applebot", category: "search" },
  { re: /duckduckbot/i, bot: "DuckDuckBot", category: "search" },
  { re: /yandexbot|yandex/i, bot: "YandexBot", category: "search" },
  { re: /baiduspider/i, bot: "Baiduspider", category: "search" },
  { re: /slurp/i, bot: "Yahoo Slurp", category: "search" },
  { re: /qwantify/i, bot: "Qwantify", category: "search" },
  { re: /seznambot/i, bot: "SeznamBot", category: "search" },
  { re: /ecosia/i, bot: "EcosiaBot", category: "search" },
  { re: /mojeekbot/i, bot: "MojeekBot", category: "search" },

  // AI Answer & LLM Crawlers
  { re: /oai-searchbot/i, bot: "OAI-SearchBot", category: "ai" },
  { re: /chatgpt-user/i, bot: "ChatGPT-User", category: "ai" },
  { re: /gptbot/i, bot: "GPTBot", category: "ai" },
  { re: /claudebot/i, bot: "ClaudeBot", category: "ai" },
  { re: /claude-web|anthropic-ai/i, bot: "Claude-Web", category: "ai" },
  { re: /perplexitybot|perplexity-user/i, bot: "PerplexityBot", category: "ai" },
  { re: /meta-externalagent|meta-externalfetcher/i, bot: "Meta-ExternalAgent", category: "ai" },
  { re: /amazonbot/i, bot: "Amazonbot", category: "ai" },
  { re: /bytespider/i, bot: "Bytespider", category: "ai" },
  { re: /ccbot/i, bot: "CCBot (CommonCrawl)", category: "ai" },
  { re: /cohere-ai/i, bot: "Cohere-AI", category: "ai" },
  { re: /diffbot/i, bot: "Diffbot", category: "ai" },
  { re: /youbot/i, bot: "YouBot", category: "ai" },
  { re: /mistralai/i, bot: "MistralAI", category: "ai" },
  { re: /deepseek/i, bot: "DeepSeekBot", category: "ai" },
  { re: /exasearchbot|exa/i, bot: "ExaSearchBot", category: "ai" },
  { re: /timpibot/i, bot: "TimpiBot", category: "ai" },

  // Social Link Previews
  { re: /twitterbot/i, bot: "Twitterbot", category: "social" },
  { re: /facebookexternalhit|facebot/i, bot: "FacebookBot", category: "social" },
  { re: /linkedinbot/i, bot: "LinkedInBot", category: "social" },
  { re: /slackbot/i, bot: "Slackbot", category: "social" },
  { re: /discordbot/i, bot: "Discordbot", category: "social" },
  { re: /whatsapp/i, bot: "WhatsApp", category: "social" },
  { re: /telegrambot/i, bot: "TelegramBot", category: "social" },
  { re: /pinterestbot/i, bot: "Pinterestbot", category: "social" },
  { re: /redditbot/i, bot: "Redditbot", category: "social" },
  { re: /bluesky|cardyb/i, bot: "Bluesky Preview", category: "social" },

  // SEO, Commercial Scrapers & Research Tools
  { re: /ahrefsbot/i, bot: "AhrefsBot", category: "seo_ads" },
  { re: /semrushbot/i, bot: "SemrushBot", category: "seo_ads" },
  { re: /mj12bot/i, bot: "MJ12bot", category: "seo_ads" },
  { re: /dotbot/i, bot: "DotBot", category: "seo_ads" },
  { re: /petalbot/i, bot: "PetalBot", category: "seo_ads" },
  { re: /barkrowler/i, bot: "Barkrowler", category: "seo_ads" },
  { re: /dataforseobot/i, bot: "DataForSeoBot", category: "seo_ads" },
  { re: /awariobot/i, bot: "AwarioBot", category: "seo_ads" },
  { re: /screaming frog/i, bot: "Screaming Frog", category: "seo_ads" },

  // Feeds, Monitors & Automated HTTP Clients
  { re: /feedly|inoreader|newsblur|feedbin|flipboard|apple-pubsub|rss|feedfetcher/i, bot: "Feed / RSS Reader", category: "feed_monitor" },
  { re: /uptime|pingdom|statuscake|datadog|newrelic|checkly|cloudflare-healthchecks|better stack/i, bot: "Uptime Monitor", category: "feed_monitor" },
  { re: /lighthouse|pagespeed|gtmetrix|webpagetest|headlesschrome|playwright|puppeteer/i, bot: "Headless / Audit", category: "feed_monitor" },
  { re: /curl\/|wget\/|python-requests|python-urllib|httpx|aiohttp|go-http-client|node-fetch|undici|axios|okhttp|java\/|libwww-perl|scrapy/i, bot: "HTTP Client / Script", category: "feed_monitor" },
  { re: /bot|spider|crawl|slurp|scraper|archiver|fetcher|indexer/i, bot: "Other Crawler", category: "feed_monitor" },
];

/**
 * Classify a User-Agent into `{ kind: "crawler", bot, category, device }` or
 * `{ kind: "human", bot: null, category: "human", device }`.
 */
export function classifyEdgeVisitor(userAgent) {
  const ua = typeof userAgent === "string" ? userAgent.trim() : "";
  if (!ua) {
    return { kind: "crawler", bot: "Empty User-Agent", category: "feed_monitor", device: "desktop" };
  }
  for (const sig of CRAWLER_SIGNATURES) {
    if (sig.re.test(ua)) {
      return { kind: "crawler", bot: sig.bot, category: sig.category, device: "desktop" };
    }
  }
  const isMobile = /mobile|iphone|ipod|android.*mobile|windows phone|blackberry/i.test(ua);
  return { kind: "human", bot: null, category: "human", device: isMobile ? "mobile" : "desktop" };
}

/**
 * Bucket a pathname into a clean site section for both Human and Crawler reporting.
 */
export function classifyEdgeSection(pathname) {
  const clean = (pathname || "/").split("?")[0].split("#")[0].trim().toLowerCase() || "/";
  if (clean === "/") return "/";
  if (clean === "/health") return "/health";
  if (clean.startsWith("/health/")) return "/health/[slug]";
  if (clean === "/mimicry") return "/mimicry";
  if (clean.startsWith("/mimicry/")) return "/mimicry/[slug]";
  if (clean.startsWith("/story/")) return "/story/[id]";
  if (clean === "/trends") return "/trends";
  if (clean.startsWith("/trends/")) return "/trends/[key]";
  if (clean === "/ideas") return "/ideas";
  if (clean.startsWith("/ideas/")) return "/ideas/[slug]";
  if (clean === "/categories") return "/categories";
  if (clean.startsWith("/category/")) return "/category/[slug]";
  if (clean.startsWith("/topics/")) return "/topics/[topic]";
  if (clean === "/analytics") return "/analytics";
  if (clean === "/creators") return "/creators";
  if (clean === "/launch" || clean.startsWith("/launch/")) return "/launch";
  if (clean === "/report" || clean.startsWith("/report/")) return "/report";
  if (clean === "/weekly" || clean.startsWith("/weekly/")) return "/weekly";
  if (clean === "/history" || clean.startsWith("/history/")) return "/history";
  if (clean === "/search") return "/search";
  if (clean === "/sources" || clean.startsWith("/sources/")) return "/sources";
  if (clean === "/atrium" || clean.startsWith("/atrium/")) return "/atrium";
  if (clean === "/inspiration" || clean.startsWith("/inspiration/")) return "/inspiration";
  if (clean === "/sitemap.xml" || clean === "/news-sitemap.xml" || clean.startsWith("/sitemaps/")) {
    return "/sitemaps";
  }
  if (clean === "/feed.xml") return "/feed.xml";
  if (clean === "/llms.txt" || clean === "/llms-full.txt") return "/llms.txt";
  if (clean === "/robots.txt" || clean === "/ads.txt") return "/robots & ads.txt";
  if (clean.startsWith("/api/")) return "/api (public)";
  if (clean === "/about" || clean === "/editorial-policy" || clean === "/corrections") {
    return "/about & trust";
  }
  return "/other";
}

/** Normalize a URL pathname to a clean bounded content key (strips trailing slash & query). */
export function normalizeContentPath(pathname) {
  let clean = (pathname || "/").split("?")[0].split("#")[0].trim();
  if (!clean.startsWith("/")) clean = `/${clean}`;
  if (clean.length > 1 && clean.endsWith("/")) clean = clean.slice(0, -1);
  return clean.slice(0, 140) || "/";
}

/** Decide whether an inbound Request should be tracked by edge telemetry. */
export function shouldTrackEdgeRequest(request) {
  if (!request || (request.method !== "GET" && request.method !== "HEAD")) return false;
  const h = request.headers;
  // Skip Next.js App Router internal RSC/prefetch fetches (those are client transitions
  // already tracked by ReaderGate's first-party beacon, and not crawler HTML fetches).
  if (
    h.get("rsc") ||
    h.get("next-router-prefetch") ||
    h.get("next-router-segment-prefetch") ||
    h.get("next-action") ||
    h.get("x-admin-token")
  ) {
    return false;
  }
  const cookie = h.get("cookie") || "";
  if (cookie.includes("nav_admin=")) return false;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return false;
  }
  const p = url.pathname.toLowerCase();
  if (STATIC_EXT_RE.test(p)) return false;
  if (p === "/manifest.webmanifest" || p === "/favicon.ico" || p === "/icon.svg") return false;
  for (const prefix of SKIP_PREFIXES) {
    if (p === prefix || p.startsWith(prefix)) return false;
  }
  // Never track synthetic /health operational probes.
  if (p === "/api/health") return false;
  return true;
}

function sanitizeEdgeReferrer(raw) {
  if (typeof raw !== "string" || !raw.trim()) return "direct";
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "direct";
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "").slice(0, 72);
    if (!host || host === "insights.navigatorslab.com" || host === "localhost" || host === "127.0.0.1") {
      return "direct";
    }
    return host;
  } catch {
    return "direct";
  }
}

function normalizeCountry(raw) {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) && code !== "XX" && code !== "T1" ? code : null;
}

function statusBucket(status) {
  const n = Number(status) || 200;
  if (n >= 500) return "5xx";
  if (n >= 400) return "4xx";
  if (n >= 300) return "3xx";
  return "2xx";
}

function utcDateKey(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

function bumpCapped(map, key, delta, maxKeys) {
  if (!key) return;
  if (Object.prototype.hasOwnProperty.call(map, key)) {
    map[key] = (map[key] || 0) + delta;
    return;
  }
  if (Object.keys(map).length < maxKeys) {
    map[key] = delta;
    return;
  }
  map.OTHER = (map.OTHER || 0) + delta;
}

export function createEmptyEdgeDay(date) {
  return {
    date,
    human: {
      hits: 0,
      cacheHits: 0,
      cacheMisses: 0,
      bySection: {},
      byPath: {},
      byCountry: {},
      byDevice: { desktop: 0, mobile: 0 },
      byReferrer: {},
      byStatus: { "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0 },
    },
    crawler: {
      hits: 0,
      cacheHits: 0,
      cacheMisses: 0,
      byBot: {},
      byCategory: { search: 0, ai: 0, social: 0, seo_ads: 0, feed_monitor: 0 },
      bySection: {},
      byPath: {},
      byBotTopPaths: {},
      byCountry: {},
      byStatus: { "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0 },
    },
  };
}

/**
 * Pure merge of buffered edge events into a persisted `EdgeTrafficStore`.
 * Used both by Cloudflare Worker flushes and offline unit tests.
 */
export function mergeEdgeEventsIntoStore(store, events, now = Date.now()) {
  const target =
    store && typeof store === "object"
      ? {
          days: store.days && typeof store.days === "object" ? { ...store.days } : {},
          recentHuman: Array.isArray(store.recentHuman) ? [...store.recentHuman] : [],
          recentCrawlers: Array.isArray(store.recentCrawlers) ? [...store.recentCrawlers] : [],
          updatedAt: store.updatedAt || 0,
        }
      : { days: {}, recentHuman: [], recentCrawlers: [], updatedAt: 0 };

  for (const ev of events) {
    const date = utcDateKey(ev.at || now);
    const day = target.days[date]
      ? {
          ...createEmptyEdgeDay(date),
          ...target.days[date],
          human: {
            ...createEmptyEdgeDay(date).human,
            ...(target.days[date].human || {}),
            bySection: { ...(target.days[date].human?.bySection || {}) },
            byPath: { ...(target.days[date].human?.byPath || {}) },
            byCountry: { ...(target.days[date].human?.byCountry || {}) },
            byDevice: { desktop: 0, mobile: 0, ...(target.days[date].human?.byDevice || {}) },
            byReferrer: { ...(target.days[date].human?.byReferrer || {}) },
            byStatus: { "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0, ...(target.days[date].human?.byStatus || {}) },
          },
          crawler: {
            ...createEmptyEdgeDay(date).crawler,
            ...(target.days[date].crawler || {}),
            byBot: { ...(target.days[date].crawler?.byBot || {}) },
            byCategory: {
              search: 0,
              ai: 0,
              social: 0,
              seo_ads: 0,
              feed_monitor: 0,
              ...(target.days[date].crawler?.byCategory || {}),
            },
            bySection: { ...(target.days[date].crawler?.bySection || {}) },
            byPath: { ...(target.days[date].crawler?.byPath || {}) },
            byBotTopPaths: { ...(target.days[date].crawler?.byBotTopPaths || {}) },
            byCountry: { ...(target.days[date].crawler?.byCountry || {}) },
            byStatus: { "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0, ...(target.days[date].crawler?.byStatus || {}) },
          },
        }
      : createEmptyEdgeDay(date);

    const stBucket = statusBucket(ev.status);

    if (ev.kind === "crawler") {
      const c = day.crawler;
      c.hits += 1;
      if (ev.cache === "HIT") c.cacheHits += 1;
      else c.cacheMisses += 1;
      bumpCapped(c.byBot, ev.bot || "Other Crawler", 1, 50);
      const cat = ev.category && Object.prototype.hasOwnProperty.call(c.byCategory, ev.category)
        ? ev.category
        : "feed_monitor";
      c.byCategory[cat] = (c.byCategory[cat] || 0) + 1;
      bumpCapped(c.bySection, ev.section, 1, 40);
      bumpCapped(c.byPath, ev.path, 1, MAX_PATHS_PER_DAY);
      if (ev.country) bumpCapped(c.byCountry, ev.country, 1, MAX_COUNTRIES_PER_DAY);
      c.byStatus[stBucket] = (c.byStatus[stBucket] || 0) + 1;

      const botName = ev.bot || "Other Crawler";
      if (Object.keys(c.byBotTopPaths).length < 25 || c.byBotTopPaths[botName]) {
        const botPaths = { ...(c.byBotTopPaths[botName] || {}) };
        bumpCapped(botPaths, ev.path, 1, MAX_BOT_PATHS);
        c.byBotTopPaths[botName] = botPaths;
      }

      target.recentCrawlers.unshift({
        at: ev.at,
        bot: botName,
        category: cat,
        path: ev.path,
        section: ev.section,
        country: ev.country || null,
        cache: ev.cache,
        status: ev.status,
      });
    } else {
      const h = day.human;
      h.hits += 1;
      if (ev.cache === "HIT") h.cacheHits += 1;
      else h.cacheMisses += 1;
      bumpCapped(h.bySection, ev.section, 1, 40);
      bumpCapped(h.byPath, ev.path, 1, MAX_PATHS_PER_DAY);
      if (ev.country) bumpCapped(h.byCountry, ev.country, 1, MAX_COUNTRIES_PER_DAY);
      const dev = ev.device === "mobile" ? "mobile" : "desktop";
      h.byDevice[dev] = (h.byDevice[dev] || 0) + 1;
      bumpCapped(h.byReferrer, ev.referrer || "direct", 1, MAX_REFERRERS_PER_DAY);
      h.byStatus[stBucket] = (h.byStatus[stBucket] || 0) + 1;

      target.recentHuman.unshift({
        at: ev.at,
        path: ev.path,
        section: ev.section,
        country: ev.country || null,
        device: dev,
        referrer: ev.referrer || "direct",
        cache: ev.cache,
        status: ev.status,
      });
    }

    target.days[date] = day;
  }

  target.recentHuman = target.recentHuman.slice(0, MAX_RECENT_HUMAN);
  target.recentCrawlers = target.recentCrawlers.slice(0, MAX_RECENT_CRAWLERS);

  // Retain newest EDGE_MAX_DAYS UTC dates
  const sortedDates = Object.keys(target.days).sort().reverse();
  if (sortedDates.length > EDGE_MAX_DAYS) {
    const keep = new Set(sortedDates.slice(0, EDGE_MAX_DAYS));
    for (const k of Object.keys(target.days)) {
      if (!keep.has(k)) delete target.days[k];
    }
  }

  target.updatedAt = now;
  return target;
}

// ---------------------------------------------------------------------------
// In-isolate batched buffer for Cloudflare Worker (`ctx.waitUntil`)
// ---------------------------------------------------------------------------
let pendingEvents = [];
let lastFlushAt = 0;
let flushInFlight = null;

/**
 * Queue one edge request observation and flush asynchronously to `STORE_KV`
 * using smart batching (immediate on cold isolate first hit, then every 10 hits
 * or 15 seconds) so KV write volume stays minimal while live data stays fresh.
 */
export function recordEdgeRequestTelemetry(request, env, ctx, meta) {
  if (!env?.STORE_KV || typeof env.STORE_KV.get !== "function" || !ctx?.waitUntil) return;
  if (!shouldTrackEdgeRequest(request)) return;

  let pathname = "/";
  try {
    pathname = new URL(request.url).pathname;
  } catch {
    return;
  }

  const ua = request.headers.get("user-agent") || "";
  const vis = classifyEdgeVisitor(ua);
  const path = normalizeContentPath(pathname);
  const section = classifyEdgeSection(path);
  const now = Date.now();

  pendingEvents.push({
    at: now,
    kind: vis.kind,
    bot: vis.bot,
    category: vis.category,
    device: vis.device,
    path,
    section,
    country: normalizeCountry(request.headers.get("cf-ipcountry")),
    referrer: vis.kind === "human" ? sanitizeEdgeReferrer(request.headers.get("referer")) : "direct",
    cache: meta?.cache === "HIT" ? "HIT" : "MISS",
    status: Number(meta?.status) || 200,
  });

  // Cap memory queue defensively under extreme burst
  if (pendingEvents.length > 200) {
    pendingEvents = pendingEvents.slice(-200);
  }

  const shouldFlush =
    lastFlushAt === 0 ||
    pendingEvents.length >= FLUSH_EVENT_THRESHOLD ||
    now - lastFlushAt >= FLUSH_INTERVAL_MS;

  if (!shouldFlush || flushInFlight) return;

  const batch = pendingEvents;
  pendingEvents = [];
  lastFlushAt = now;

  flushInFlight = (async () => {
    try {
      const raw = await env.STORE_KV.get(EDGE_TELEMETRY_DOC, "text");
      let current = null;
      if (raw) {
        try {
          current = JSON.parse(raw);
        } catch {
          current = null;
        }
      }
      const next = mergeEdgeEventsIntoStore(current, batch, Date.now());
      await env.STORE_KV.put(EDGE_TELEMETRY_DOC, JSON.stringify(next));
    } catch {
      // Never break edge responses on telemetry write errors
    } finally {
      flushInFlight = null;
    }
  })();

  ctx.waitUntil(flushInFlight);
}
