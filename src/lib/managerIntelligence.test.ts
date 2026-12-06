import test, { after } from "node:test";
import assert from "node:assert/strict";
import {
  classifyEdgeSection,
  classifyEdgeVisitor,
  mergeEdgeEventsIntoStore,
  normalizeContentPath,
  shouldTrackEdgeRequest,
} from "../../edge-traffic-telemetry.mjs";
import { fileDocStore, memoryKvDocStore, setDocStore, writeDoc } from "./storage";
import { EDGE_TELEMETRY_DOC, summarizeEdgeTraffic } from "./edgeTraffic";
import { classifyAnalyticsRoom, recordAnalyticsEvent, summarizeSiteAnalytics } from "./siteAnalytics";
import { buildDailyContentAssessment } from "./dailyContentAssessment";
import type { GeneratedIdea, NewsCategory, ReportEvent } from "./types";

after(() => {
  setDocStore(fileDocStore());
});

test("classifyEdgeVisitor accurately distinguishes Search, AI, Social, SEO bots and desktop/mobile humans", () => {
  assert.deepEqual(
    classifyEdgeVisitor("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"),
    { kind: "crawler", bot: "Googlebot", category: "search", device: "desktop" },
  );
  assert.deepEqual(
    classifyEdgeVisitor("Mozilla/5.0 (compatible; Google-InspectionTool/1.0;)"),
    { kind: "crawler", bot: "Google-InspectionTool", category: "search", device: "desktop" },
  );
  assert.deepEqual(
    classifyEdgeVisitor("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2"),
    { kind: "crawler", bot: "GPTBot", category: "ai", device: "desktop" },
  );
  assert.deepEqual(
    classifyEdgeVisitor("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ClaudeBot/1.0"),
    { kind: "crawler", bot: "ClaudeBot", category: "ai", device: "desktop" },
  );
  assert.deepEqual(
    classifyEdgeVisitor("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; PerplexityBot/1.0"),
    { kind: "crawler", bot: "PerplexityBot", category: "ai", device: "desktop" },
  );
  assert.deepEqual(
    classifyEdgeVisitor("Twitterbot/1.0"),
    { kind: "crawler", bot: "Twitterbot", category: "social", device: "desktop" },
  );
  assert.deepEqual(
    classifyEdgeVisitor("AdsBot-Google (+http://www.google.com/adsbot.html)"),
    { kind: "crawler", bot: "AdsBot-Google", category: "seo_ads", device: "desktop" },
  );
  assert.deepEqual(
    classifyEdgeVisitor("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/134.0.0.0 Safari/537.36"),
    { kind: "human", bot: null, category: "human", device: "desktop" },
  );
  assert.deepEqual(
    classifyEdgeVisitor("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1"),
    { kind: "human", bot: null, category: "human", device: "mobile" },
  );
});

test("shouldTrackEdgeRequest tracks public content & feeds while excluding static assets, RSC prefetches, and admin", () => {
  assert.equal(shouldTrackEdgeRequest(new Request("https://insights.navigatorslab.com/mimicry/notion")), true);
  assert.equal(shouldTrackEdgeRequest(new Request("https://insights.navigatorslab.com/health/mouth-taping")), true);
  assert.equal(shouldTrackEdgeRequest(new Request("https://insights.navigatorslab.com/sitemaps/mimicry.xml")), true);
  assert.equal(shouldTrackEdgeRequest(new Request("https://insights.navigatorslab.com/llms.txt")), true);

  assert.equal(shouldTrackEdgeRequest(new Request("https://insights.navigatorslab.com/admin/manager")), false);
  assert.equal(shouldTrackEdgeRequest(new Request("https://insights.navigatorslab.com/mimicry/heroes/hero-notion.jpg")), false);
  assert.equal(shouldTrackEdgeRequest(new Request("https://insights.navigatorslab.com/_next/static/chunk.js")), false);
  assert.equal(
    shouldTrackEdgeRequest(new Request("https://insights.navigatorslab.com/mimicry", { headers: { rsc: "1" } })),
    false,
  );
  assert.equal(
    shouldTrackEdgeRequest(
      new Request("https://insights.navigatorslab.com/mimicry", {
        headers: { cookie: "nav_admin=secret" },
      }),
    ),
    false,
  );
  assert.equal(
    shouldTrackEdgeRequest(new Request("https://insights.navigatorslab.com/api/telemetry", { method: "POST" })),
    false,
  );
});

test("mergeEdgeEventsIntoStore and summarizeEdgeTraffic track per-bot content, human content, status, and prune >14d", async () => {
  setDocStore(memoryKvDocStore());
  const now = Date.parse("2026-12-06T12:00:00Z");

  // Seed 16 days to verify 14-day pruning
  const events: Array<Record<string, unknown>> = [];
  for (let i = 15; i >= 1; i--) {
    events.push({
      at: now - i * 86_400_000,
      kind: "crawler",
      bot: "Googlebot",
      category: "search",
      device: "desktop",
      path: "/sitemaps/health.xml",
      section: "/sitemaps",
      country: "US",
      referrer: "direct",
      cache: "HIT",
      status: 200,
    });
  }

  // Today's mix: Human on /mimicry/notion & /health/sleep, Googlebot on /mimicry/notion, GPTBot on /llms.txt + /mimicry/notion, 404 bot hit
  events.push(
    {
      at: now - 30_000,
      kind: "human",
      bot: null,
      category: "human",
      device: "mobile",
      path: normalizeContentPath("/mimicry/notion/"),
      section: classifyEdgeSection("/mimicry/notion"),
      country: "US",
      referrer: "google.com",
      cache: "HIT",
      status: 200,
    },
    {
      at: now - 20_000,
      kind: "crawler",
      bot: "Googlebot",
      category: "search",
      device: "desktop",
      path: "/mimicry/notion",
      section: "/mimicry/[slug]",
      country: "US",
      referrer: "direct",
      cache: "HIT",
      status: 200,
    },
    {
      at: now - 15_000,
      kind: "crawler",
      bot: "GPTBot",
      category: "ai",
      device: "desktop",
      path: "/llms.txt",
      section: "/llms.txt",
      country: "US",
      referrer: "direct",
      cache: "HIT",
      status: 200,
    },
    {
      at: now - 10_000,
      kind: "crawler",
      bot: "ClaudeBot",
      category: "ai",
      device: "desktop",
      path: "/mimicry/nonexistent",
      section: "/mimicry/[slug]",
      country: "US",
      referrer: "direct",
      cache: "MISS",
      status: 404,
    },
  );

  const merged = mergeEdgeEventsIntoStore(null, events, now);
  await writeDoc(EDGE_TELEMETRY_DOC, merged, { compact: true });

  const summary = await summarizeEdgeTraffic(now);
  assert.equal(summary.trackedDays, 14, "Must prune edge traffic store to newest 14 UTC days");
  assert.equal(summary.today.humanHits, 1);
  assert.equal(summary.today.crawlerHits, 3);
  assert.equal(summary.today.crawlerStatus["4xx"], 1);
  assert.equal(summary.today.crawlerTopBots.find((b) => b.bot === "Googlebot")?.topPaths[0]?.path, "/mimicry/notion");
  assert.equal(summary.today.crawlerTopBots.find((b) => b.bot === "GPTBot")?.topPaths[0]?.path, "/llms.txt");
  assert.equal(summary.today.humanTopPaths[0]?.path, "/mimicry/notion");
  assert.equal(summary.recentCrawlers[0]?.bot, "ClaudeBot");
  assert.equal(summary.recentHuman[0]?.path, "/mimicry/notion");
});

test("upgraded siteAnalytics tracks /health, /mimicry, exact paths, sanitized titles, and recentVisits", async () => {
  setDocStore(memoryKvDocStore());
  assert.equal(classifyAnalyticsRoom("/health"), "/health");
  assert.equal(classifyAnalyticsRoom("/health/mouth-taping-sleep"), "/health/[slug]");
  assert.equal(classifyAnalyticsRoom("/mimicry"), "/mimicry");
  assert.equal(classifyAnalyticsRoom("/mimicry/notion"), "/mimicry/[slug]");
  assert.equal(classifyAnalyticsRoom("/analytics"), "/analytics");

  const now = Date.parse("2026-12-06T12:00:00Z");
  await recordAnalyticsEvent(
    {
      type: "pageview",
      path: "/mimicry/notion",
      title: "Notion Teardown: Weaknesses & SlateLocal Blueprint — Navigators Insights",
      newDailyVisitor: true,
      country: "CA",
      device: "desktop",
      referrer: "https://news.ycombinator.com/item?id=1",
    },
    now,
  );

  const summary = await summarizeSiteAnalytics(now);
  assert.equal(summary.today.topPaths[0]?.path, "/mimicry/notion");
  assert.equal(summary.today.topPaths[0]?.title, "Notion Teardown: Weaknesses & SlateLocal Blueprint");
  assert.equal(summary.recentVisits.length, 1);
  assert.equal(summary.recentVisits[0]?.room, "/mimicry/[slug]");
});

test("buildDailyContentAssessment scores daily output, flags starved desks, and emits Markdown report", async () => {
  setDocStore(memoryKvDocStore());
  const now = Date.parse("2026-12-06T12:00:00Z");

  const makeStory = (id: string, cat: NewsCategory, ageHours: number, impact = 84): ReportEvent => ({
    id,
    title: `Test signal ${id}`,
    url: `https://example.com/${id}`,
    source: "hackernews",
    publishedAt: now - ageHours * 3_600_000,
    who: "Tech Builders",
    what: "Launched new system",
    where: "Global",
    when: "Today",
    why: "Improves reliability",
    how: "Edge rollout",
    summary: "Two concise sentences summarizing the development.",
    contentBasis: "api-metadata",
    impacts: ["Technology"],
    signals: ["edge"],
    ideasWorthExploring: ["Edge telemetry"],
    whatToWatch: ["Adoption curve"],
    topics: ["Artificial Intelligence"],
    categories: [cat],
    alsoOn: ["bbc-world"],
    enrichment: {
      summary: "Two crisp editorial sentences.",
      keyPoints: ["Point one", "Point two"],
      significance: "Matters for builders.",
      entities: ["NavigatorsLab"],
      sentiment: "positive",
      impactScore: impact,
      confidence: "high",
      whatToWatch: ["Watch adoption"],
      model: "gemini-2.5-flash",
      generatedAt: now,
    },
  });

  const stories: ReportEvent[] = [
    makeStory("s1", "AI", 1, 88),
    makeStory("s2", "AI", 3, 82),
    makeStory("s3", "Stocks & Markets", 5, 85),
    makeStory("s4", "Web3 & Crypto", 6, 80),
    makeStory("s5", "Cybersecurity", 8, 86),
    makeStory("s6", "AI", 30, 79),
  ];

  const ideas: GeneratedIdea[] = [
    {
      id: "idea-1",
      storyId: "s1",
      storyTitle: "Test signal s1",
      storyUrl: "https://example.com/s1",
      title: "Edge Telemetry Copilot",
      problem: "Teams miss bot crawl errors.",
      inspiration: "Crawler 404s went unseen on edge-cached routes.",
      description: "Automated edge crawl telemetry.",
      audience: "Publishers",
      categories: ["AI"],
      topics: ["Artificial Intelligence"],
      novelty: 82,
      feasibility: 88,
      marketSignal: 85,
      model: "gemini-2.5-flash",
      generatedAt: now - 2 * 3_600_000,
    },
  ];

  const edgeTraffic = await summarizeEdgeTraffic(now);
  const siteAnalytics = await summarizeSiteAnalytics(now);

  const assessment = buildDailyContentAssessment({
    stories,
    storyTotalCount: 2500,
    ideas,
    ideaTotalCount: 900,
    trendBoards: [
      {
        geo: "global",
        label: "Global",
        board: {
          generatedAt: now - 30 * 60_000,
          nextRunAt: now + 30 * 60_000,
          durationMs: 1200,
          model: "gemini-2.5-flash",
          sources: ["google", "gnews"],
          degraded: false,
          boardNumber: 42,
          geo: "global",
          items: [],
        },
      },
    ],
    healthStats: { totalGuides: 640, targetGuides: 800, totalRefs: 2487, dynamicCount: 1, updatedToday: 0 },
    mimicryStats: {
      totalShipped: 24,
      totalInventory: 100,
      totalReviewsSampled: 6750,
      totalSourcesVerified: 140,
      totalSolutionsMapped: 144,
    },
    sourceHealth: { ok: 118, failing: 2, total: 120 },
    edgeTraffic,
    siteAnalytics,
    now,
  });

  assert.ok(assessment.overallScore >= 40 && assessment.overallScore <= 100);
  assert.equal(assessment.pillars.length, 5);
  assert.equal(assessment.verticals.length, 5);
  assert.equal(assessment.stories24hQuality.total, 5);
  assert.equal(assessment.stories24hQuality.aiEnrichedPct, 100);
  assert.ok(assessment.desks.some((d) => d.status === "starved"));
  assert.ok(assessment.markdownReport.includes("Daily Content Assessment (2026-12-06 UTC)"));
});
