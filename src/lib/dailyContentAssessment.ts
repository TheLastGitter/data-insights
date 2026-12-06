import { NEWS_CATEGORIES, primaryCategory } from "./categories";
import { ideaConvictionScore } from "./ideaQuality";
import type { EdgeTrafficSummary } from "./edgeTraffic";
import type { SiteAnalyticsSummary } from "./siteAnalytics";
import type { TrendBoard } from "./trendPulseStore";
import type { GeneratedIdea, ReportEvent } from "./types";

/**
 * Daily Content Assessment Engine for the Navigators Insights Manager Desk.
 *
 * Evaluates live 24-hour publishing cadence, editorial depth (AI enrichment,
 * multi-source corroboration, impact/conviction), desk coverage balance,
 * evergreen vertical health (Health & Mind Atlas + Mimicry), and human +
 * search/AI crawler pickup into a transparent 0–100 score and actionable report.
 */

export interface AssessmentPillarScore {
  id: string;
  label: string;
  score: number;
  maxScore: number;
  summary: string;
}

export interface DeskDailyCoverage {
  desk: string;
  stories24h: number;
  storiesPrev24h: number;
  stories7d: number;
  avgImpact24h: number;
  aiEnriched24h: number;
  status: "strong" | "light" | "starved";
}

export interface DailyMetricComparison {
  label: string;
  last24h: number;
  prev24h: number;
  avg7dPerDay: number;
  deltaVsAvgPct: number;
  unit?: string;
}

export interface VerticalAssessmentRow {
  id: "news" | "health" | "mimicry" | "ideas" | "trends";
  label: string;
  totalPublished: number;
  targetTotal?: number;
  added24h: number;
  qualityHeadline: string;
  humanHits7d: number;
  crawlerHits7d: number;
  status: "healthy" | "watch" | "attention";
}

export interface RecommendedEditorialAction {
  priority: "P0" | "P1" | "P2";
  title: string;
  detail: string;
}

export interface DailyContentAssessment {
  dateIso: string;
  generatedAt: number;
  overallScore: number;
  grade: "A+" | "A" | "B+" | "B" | "C+" | "C" | "D";
  verdictLine: string;
  pillars: AssessmentPillarScore[];
  comparisons: DailyMetricComparison[];
  stories24hQuality: {
    total: number;
    aiEnrichedCount: number;
    aiEnrichedPct: number;
    corroboratedCount: number;
    corroboratedPct: number;
    highImpactCount: number;
    avgImpact: number;
    newestStoryAgeMinutes: number | null;
  };
  ideas24hQuality: {
    total: number;
    aiBriefCount: number;
    aiBriefPct: number;
    highConvictionCount: number;
    avgConviction: number;
  };
  trendBoardsHealth: {
    totalRegions: number;
    freshCount: number;
    staleCount: number;
    degradedCount: number;
    totalItems: number;
  };
  desks: DeskDailyCoverage[];
  verticals: VerticalAssessmentRow[];
  strengths: string[];
  gaps: string[];
  recommendedActions: RecommendedEditorialAction[];
  markdownReport: string;
}

export interface DailyContentAssessmentInput {
  stories: ReportEvent[];
  storyTotalCount: number;
  ideas: GeneratedIdea[];
  ideaTotalCount: number;
  trendBoards: { geo: string; label: string; board: TrendBoard | null }[];
  healthStats: {
    totalGuides: number;
    targetGuides: number;
    totalRefs: number;
    dynamicCount: number;
    updatedToday: number;
  };
  mimicryStats: {
    totalShipped: number;
    totalInventory: number;
    totalReviewsSampled: number;
    totalSourcesVerified: number;
    totalSolutionsMapped: number;
  };
  sourceHealth: { ok: number; failing: number; total: number };
  edgeTraffic: EdgeTrafficSummary;
  siteAnalytics: SiteAnalyticsSummary;
  now?: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function pct(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

function deltaPct(cur: number, baseline: number): number {
  if (baseline <= 0) return cur > 0 ? 100 : 0;
  return Math.round(((cur - baseline) / baseline) * 100);
}

function scoreToGrade(score: number): DailyContentAssessment["grade"] {
  if (score >= 93) return "A+";
  if (score >= 86) return "A";
  if (score >= 80) return "B+";
  if (score >= 73) return "B";
  if (score >= 65) return "C+";
  if (score >= 55) return "C";
  return "D";
}

function sumMatchingSections(
  rows: readonly { section: string; hits: number }[],
  prefixes: readonly string[],
): number {
  let sum = 0;
  for (const r of rows) {
    if (prefixes.some((p) => r.section === p || r.section.startsWith(p))) {
      sum += r.hits;
    }
  }
  return sum;
}

function sumMatchingRooms(
  rows: readonly { room: string; views: number }[],
  prefixes: readonly string[],
): number {
  let sum = 0;
  for (const r of rows) {
    if (prefixes.some((p) => r.room === p || r.room.startsWith(p))) {
      sum += r.views;
    }
  }
  return sum;
}

export function buildDailyContentAssessment(
  input: DailyContentAssessmentInput,
): DailyContentAssessment {
  const now = input.now ?? Date.now();
  const dateIso = new Date(now).toISOString().slice(0, 10);

  // 1. Story windows (last 24h, previous 24h, last 7d)
  const stories24h = input.stories.filter((s) => now - s.publishedAt <= DAY_MS && s.publishedAt <= now + 3_600_000);
  const storiesPrev24h = input.stories.filter(
    (s) => now - s.publishedAt > DAY_MS && now - s.publishedAt <= 2 * DAY_MS,
  );
  const stories7d = input.stories.filter((s) => now - s.publishedAt <= WEEK_MS);

  const newestStoryTs = input.stories.reduce(
    (best, s) => (s.publishedAt > best ? s.publishedAt : best),
    0,
  );
  const newestStoryAgeMinutes =
    newestStoryTs > 0 ? Math.max(0, Math.round((now - newestStoryTs) / 60_000)) : null;

  const isAiStory = (s: ReportEvent) => Boolean(s.enrichment && s.enrichment.model !== "deterministic");
  const isCorroborated = (s: ReportEvent) => (s.alsoOn?.length ?? 0) >= 1;
  const storyImpact = (s: ReportEvent) => s.enrichment?.impactScore ?? 50;

  const ai24h = stories24h.filter(isAiStory).length;
  const corr24h = stories24h.filter(isCorroborated).length;
  const highImpact24h = stories24h.filter((s) => storyImpact(s) >= 80).length;
  const avgImpact24h =
    stories24h.length > 0
      ? Math.round(stories24h.reduce((sum, s) => sum + storyImpact(s), 0) / stories24h.length)
      : 0;

  const highImpactPrev24h = storiesPrev24h.filter((s) => storyImpact(s) >= 80).length;
  const highImpact7d = stories7d.filter((s) => storyImpact(s) >= 80).length;
  const corrPrev24h = storiesPrev24h.filter(isCorroborated).length;
  const corr7d = stories7d.filter(isCorroborated).length;

  // 2. Ideas windows
  const ideas24h = input.ideas.filter((i) => now - i.generatedAt <= DAY_MS);
  const ideasPrev24h = input.ideas.filter(
    (i) => now - i.generatedAt > DAY_MS && now - i.generatedAt <= 2 * DAY_MS,
  );
  const ideas7d = input.ideas.filter((i) => now - i.generatedAt <= WEEK_MS);
  const aiIdeas24h = ideas24h.filter((i) => i.model !== "deterministic").length;
  const highConv24h = ideas24h.filter((i) => ideaConvictionScore(i) >= 85).length;
  const avgConv24h =
    ideas24h.length > 0
      ? Math.round(ideas24h.reduce((s, i) => s + ideaConvictionScore(i), 0) / ideas24h.length)
      : 0;

  // 3. Trend Boards health (8 World Macro-Regions)
  const FRESH_TREND_MS = 12 * 60 * 60 * 1000;
  let freshCount = 0;
  let staleCount = 0;
  let degradedCount = 0;
  let totalTrendItems = 0;
  for (const row of input.trendBoards) {
    if (!row.board) {
      staleCount += 1;
      continue;
    }
    totalTrendItems += row.board.items?.length ?? 0;
    if (row.board.degraded) degradedCount += 1;
    if (now - row.board.generatedAt <= FRESH_TREND_MS) freshCount += 1;
    else staleCount += 1;
  }

  // 4. Desk Coverage Audit (all editorial desks excluding Top News & Other)
  const coreDeskIds = NEWS_CATEGORIES.map((c) => c.id).filter(
    (id) => id !== "Top News" && id !== "Other",
  );
  const desks: DeskDailyCoverage[] = coreDeskIds.map((desk) => {
    const d24 = stories24h.filter((s) => primaryCategory(s.categories) === desk);
    const dPrev = storiesPrev24h.filter((s) => primaryCategory(s.categories) === desk);
    const d7 = stories7d.filter((s) => primaryCategory(s.categories) === desk);
    const avgImp =
      d24.length > 0
        ? Math.round(d24.reduce((sum, s) => sum + storyImpact(s), 0) / d24.length)
        : 0;
    const aiCnt = d24.filter(isAiStory).length;
    const status: DeskDailyCoverage["status"] =
      d24.length >= 2 ? "strong" : d24.length === 1 ? "light" : "starved";
    return {
      desk,
      stories24h: d24.length,
      storiesPrev24h: dPrev.length,
      stories7d: d7.length,
      avgImpact24h: avgImp,
      aiEnriched24h: aiCnt,
      status,
    };
  });

  const activeDesks24h = desks.filter((d) => d.stories24h > 0).length;
  const starvedDesks = desks.filter((d) => d.stories24h === 0);

  // 5. Comparisons (Last 24h vs Prev 24h vs 7d/day avg)
  const avgStoriesDay = round1(stories7d.length / 7);
  const avgHighImpactDay = round1(highImpact7d / 7);
  const avgCorrDay = round1(corr7d / 7);
  const avgIdeasDay = round1(ideas7d.length / 7);

  const comparisons: DailyMetricComparison[] = [
    {
      label: "New Stories Published",
      last24h: stories24h.length,
      prev24h: storiesPrev24h.length,
      avg7dPerDay: avgStoriesDay,
      deltaVsAvgPct: deltaPct(stories24h.length, avgStoriesDay),
    },
    {
      label: "High-Impact Signals (80+)",
      last24h: highImpact24h,
      prev24h: highImpactPrev24h,
      avg7dPerDay: avgHighImpactDay,
      deltaVsAvgPct: deltaPct(highImpact24h, avgHighImpactDay),
    },
    {
      label: "Multi-Source Corroborated",
      last24h: corr24h,
      prev24h: corrPrev24h,
      avg7dPerDay: avgCorrDay,
      deltaVsAvgPct: deltaPct(corr24h, avgCorrDay),
    },
    {
      label: "Startup Ideas Generated",
      last24h: ideas24h.length,
      prev24h: ideasPrev24h.length,
      avg7dPerDay: avgIdeasDay,
      deltaVsAvgPct: deltaPct(ideas24h.length, avgIdeasDay),
    },
  ];

  // 6. Vertical inventory + Human & Crawler attention alignment (7d)
  const edge7 = input.edgeTraffic.last7d;
  const client7 = input.siteAnalytics.last7d;

  const humanHitsFor = (edgePrefixes: string[], roomPrefixes: string[]) =>
    Math.max(
      sumMatchingSections(edge7.humanTopSections, edgePrefixes),
      sumMatchingRooms(client7.topRooms, roomPrefixes),
    );
  const crawlerHitsFor = (edgePrefixes: string[]) =>
    sumMatchingSections(edge7.crawlerTopSections, edgePrefixes);

  const healthPct = pct(input.healthStats.totalGuides, input.healthStats.targetGuides);
  const mimicryPct = pct(input.mimicryStats.totalShipped, input.mimicryStats.totalInventory);

  const verticals: VerticalAssessmentRow[] = [
    {
      id: "news",
      label: "Global News & Stories",
      totalPublished: input.storyTotalCount,
      added24h: stories24h.length,
      qualityHeadline: `${pct(ai24h, stories24h.length)}% AI-assessed · Avg impact ${avgImpact24h}/99 · ${activeDesks24h}/${desks.length} desks active`,
      humanHits7d: humanHitsFor(["/", "/story/", "/categories", "/category/", "/topics/", "/report", "/weekly"], ["/", "/story/", "/categories", "/category/", "/topics/", "/report", "/weekly"]),
      crawlerHits7d: crawlerHitsFor(["/", "/story/", "/categories", "/category/", "/topics/", "/report", "/weekly"]),
      status: stories24h.length >= 12 ? "healthy" : stories24h.length >= 4 ? "watch" : "attention",
    },
    {
      id: "health",
      label: "Health & Mind Atlas",
      totalPublished: input.healthStats.totalGuides,
      targetTotal: input.healthStats.targetGuides,
      added24h: input.healthStats.updatedToday,
      qualityHeadline: `${healthPct}% of ${input.healthStats.targetGuides}-guide goal · ${input.healthStats.totalRefs.toLocaleString()} verified citations`,
      humanHits7d: humanHitsFor(["/health"], ["/health"]),
      crawlerHits7d: crawlerHitsFor(["/health"]),
      status: input.healthStats.totalGuides >= 600 ? "healthy" : "watch",
    },
    {
      id: "mimicry",
      label: "Mimicry App Teardowns",
      totalPublished: input.mimicryStats.totalShipped,
      targetTotal: input.mimicryStats.totalInventory,
      added24h: 0,
      qualityHeadline: `${mimicryPct}% of ${input.mimicryStats.totalInventory}-app inventory · ${input.mimicryStats.totalSourcesVerified} verified sources · ${input.mimicryStats.totalSolutionsMapped} solutions`,
      humanHits7d: humanHitsFor(["/mimicry"], ["/mimicry"]),
      crawlerHits7d: crawlerHitsFor(["/mimicry"]),
      status: input.mimicryStats.totalShipped >= 24 ? "healthy" : "watch",
    },
    {
      id: "ideas",
      label: "Startup Idea Engine",
      totalPublished: input.ideaTotalCount,
      added24h: ideas24h.length,
      qualityHeadline:
        ideas24h.length > 0
          ? `${pct(aiIdeas24h, ideas24h.length)}% AI briefs · Avg conviction ${avgConv24h}/99 (${highConv24h} at 85+)`
          : `${input.ideaTotalCount.toLocaleString()} vaulted ideas · 0 new in 24h`,
      humanHits7d: humanHitsFor(["/ideas"], ["/ideas"]),
      crawlerHits7d: crawlerHitsFor(["/ideas"]),
      status: ideas24h.length >= 3 ? "healthy" : ideas24h.length >= 1 ? "watch" : "attention",
    },
    {
      id: "trends",
      label: "8-Region Trend Boards",
      totalPublished: totalTrendItems,
      added24h: freshCount,
      qualityHeadline: `${freshCount}/${input.trendBoards.length} macro-regions fresh (<12h)${degradedCount > 0 ? ` · ${degradedCount} degraded` : ""}`,
      humanHits7d: humanHitsFor(["/trends"], ["/trends"]),
      crawlerHits7d: crawlerHitsFor(["/trends"]),
      status: freshCount >= 6 && degradedCount === 0 ? "healthy" : freshCount >= 3 ? "watch" : "attention",
    },
  ];

  // 7. 5-Pillar Composite Daily Score (0–100)
  // Pillar 1: Freshness & Cadence (25 pts)
  let p1 = 0;
  if (stories24h.length >= 20) p1 += 10;
  else if (stories24h.length >= 10) p1 += 8;
  else if (stories24h.length >= 4) p1 += 5;
  else if (stories24h.length >= 1) p1 += 2;
  if (newestStoryAgeMinutes !== null && newestStoryAgeMinutes <= 120) p1 += 8;
  else if (newestStoryAgeMinutes !== null && newestStoryAgeMinutes <= 360) p1 += 5;
  else if (newestStoryAgeMinutes !== null && newestStoryAgeMinutes <= 720) p1 += 2;
  p1 += Math.round((freshCount / Math.max(1, input.trendBoards.length)) * 7);
  p1 = Math.min(25, p1);

  // Pillar 2: Editorial Depth & AI Quality (25 pts)
  const aiRate = pct(ai24h, stories24h.length);
  const corrRate = pct(corr24h, stories24h.length);
  let p2 = 0;
  p2 += Math.round((Math.min(100, aiRate) / 100) * 11);
  p2 += Math.round((Math.min(60, corrRate) / 60) * 6);
  p2 += avgImpact24h >= 72 ? 5 : avgImpact24h >= 60 ? 3 : stories24h.length > 0 ? 1 : 0;
  p2 += ideas24h.length > 0 && avgConv24h >= 75 ? 3 : ideas24h.length > 0 ? 2 : 0;
  p2 = Math.min(25, p2);

  // Pillar 3: Desk Coverage Balance (20 pts)
  const deskRatio = activeDesks24h / Math.max(1, desks.length);
  const p3 = Math.min(20, Math.round(deskRatio * 20));

  // Pillar 4: Evergreen Libraries & Wire Reliability (15 pts)
  const sourceOkRate =
    input.sourceHealth.total > 0 ? input.sourceHealth.ok / input.sourceHealth.total : 0.8;
  const p4 = Math.min(
    15,
    Math.round(
      Math.min(1, input.healthStats.totalGuides / Math.max(1, input.healthStats.targetGuides)) * 5 +
        Math.min(1, input.mimicryStats.totalShipped / 24) * 5 +
        sourceOkRate * 5,
    ),
  );

  // Pillar 5: Audience & Crawl Pickup Hygiene (15 pts)
  const totalError4xx5xx =
    edge7.crawlerStatus["4xx"] +
    edge7.crawlerStatus["5xx"] +
    edge7.humanStatus["4xx"] +
    edge7.humanStatus["5xx"];
  const errorRate = edge7.totalHits > 0 ? totalError4xx5xx / edge7.totalHits : 0;
  let p5 = 0;
  const hasHumanSignal = client7.views > 0 || edge7.humanHits > 0;
  const hasCrawlerSignal = edge7.crawlerHits > 0;
  if (hasHumanSignal) p5 += 5;
  else p5 += 2; // neutral baseline while edge telemetry warms up
  if (hasCrawlerSignal) p5 += 5;
  else p5 += 2;
  if (errorRate <= 0.03) p5 += 5;
  else if (errorRate <= 0.08) p5 += 3;
  else p5 += 1;
  p5 = Math.min(15, p5);

  const overallScore = Math.max(0, Math.min(100, p1 + p2 + p3 + p4 + p5));
  const grade = scoreToGrade(overallScore);

  const pillars: AssessmentPillarScore[] = [
    {
      id: "cadence",
      label: "Freshness & Cadence",
      score: p1,
      maxScore: 25,
      summary: `${stories24h.length} stories in 24h · ${freshCount}/${input.trendBoards.length} regional boards fresh`,
    },
    {
      id: "quality",
      label: "Editorial Depth & AI",
      score: p2,
      maxScore: 25,
      summary: `${aiRate}% AI-enriched · ${corrRate}% multi-source · Avg impact ${avgImpact24h}`,
    },
    {
      id: "coverage",
      label: "Desk Coverage Balance",
      score: p3,
      maxScore: 20,
      summary: `${activeDesks24h}/${desks.length} core desks published in last 24h`,
    },
    {
      id: "evergreen",
      label: "Evergreen & Wire Health",
      score: p4,
      maxScore: 15,
      summary: `${input.healthStats.totalGuides} Health guides · ${input.mimicryStats.totalShipped}/${input.mimicryStats.totalInventory} Mimicry · ${input.sourceHealth.ok}/${input.sourceHealth.total} feeds ok`,
    },
    {
      id: "pickup",
      label: "Reader & Crawler Pickup",
      score: p5,
      maxScore: 15,
      summary:
        edge7.totalHits > 0
          ? `${edge7.humanHits.toLocaleString()} human · ${edge7.crawlerHits.toLocaleString()} crawler edge hits (7d) · ${(errorRate * 100).toFixed(1)}% 4xx/5xx`
          : `Client 7d: ${client7.views.toLocaleString()} human views · Edge bot log warming up`,
    },
  ];

  // 8. Honest Strengths, Gaps & Recommended Editorial Actions
  const strengths: string[] = [];
  const gaps: string[] = [];
  const recommendedActions: RecommendedEditorialAction[] = [];

  if (stories24h.length >= 12) {
    strengths.push(
      `Strong daily cadence: ${stories24h.length} new stories published in the last 24h (${deltaPct(stories24h.length, avgStoriesDay) >= 0 ? "+" : ""}${deltaPct(stories24h.length, avgStoriesDay)}% vs 7-day avg of ${avgStoriesDay}/day).`,
    );
  } else {
    gaps.push(
      `Light 24h story volume (${stories24h.length} stories vs ${avgStoriesDay}/day 7-day avg).`,
    );
    recommendedActions.push({
      priority: "P0",
      title: "Inspect scheduler cron & wire feed health",
      detail: `Only ${stories24h.length} stories arrived in 24h. Check /admin#process-flow to confirm wire collectors are returning fresh items.`,
    });
  }

  if (aiRate >= 80 && stories24h.length > 0) {
    strengths.push(
      `High AI synthesis fidelity: ${aiRate}% of today's stories received full LLM causal enrichment (avg impact ${avgImpact24h}/99).`,
    );
  } else if (stories24h.length > 0 && aiRate < 65) {
    gaps.push(
      `AI enrichment fell to ${aiRate}% over the last 24h (${stories24h.length - ai24h} stories used deterministic fallback).`,
    );
    recommendedActions.push({
      priority: "P1",
      title: "Audit LLM provider latency / quota fallback",
      detail: `Run /api/admin/llm-probe to verify primary enrichment keys so deep causal briefs stay above 85% AI coverage.`,
    });
  }

  if (input.healthStats.totalGuides >= 600) {
    strengths.push(
      `Health & Mind Atlas at ${input.healthStats.totalGuides}/${input.healthStats.targetGuides} guides (${healthPct}%) with ${input.healthStats.totalRefs.toLocaleString()} verified clinical citations.`,
    );
  }
  if (input.healthStats.totalGuides < input.healthStats.targetGuides) {
    const remainingHealth = input.healthStats.targetGuides - input.healthStats.totalGuides;
    recommendedActions.push({
      priority: "P2",
      title: `Close remaining ${remainingHealth} Health & Mind Atlas guides`,
      detail: `Run the next Health Atlas wave (${Math.ceil(remainingHealth / 30)} batches of 30) to hit the 800-guide SEO moat.`,
    });
  }

  if (input.mimicryStats.totalShipped >= 24) {
    strengths.push(
      `Mimicry App Intelligence launched with ${input.mimicryStats.totalShipped} flagship teardowns (${input.mimicryStats.totalSourcesVerified} verified sources, ${input.mimicryStats.totalInventory}-app qualified inventory).`,
    );
  }
  if (input.mimicryStats.totalShipped < input.mimicryStats.totalInventory) {
    const remainingMim = input.mimicryStats.totalInventory - input.mimicryStats.totalShipped;
    recommendedActions.push({
      priority: "P2",
      title: `Ship Mimicry Wave 2 (+24 apps from ${remainingMim} queued)`,
      detail: `Prioritize high-search queued apps (Grammarly, Slack, Coinbase, Cash App, Hinge, YouTube, Netflix, Figma) to compound developer & founder search traffic.`,
    });
  }

  if (starvedDesks.length > 0) {
    const names = starvedDesks.slice(0, 5).map((d) => d.desk).join(", ");
    gaps.push(
      `${starvedDesks.length} editorial desk${starvedDesks.length === 1 ? "" : "s"} had 0 new stories in the last 24h: ${names}${starvedDesks.length > 5 ? "…" : ""}.`,
    );
    if (starvedDesks.length >= 4) {
      recommendedActions.push({
        priority: "P1",
        title: `Replenish ${starvedDesks.length} quiet desks`,
        detail: `Desks with 0 stories today (${names}) reduce topical freshness for search crawlers. Verify their assigned RSS/API feeds in /admin#process-flow.`,
      });
    }
  } else {
    strengths.push(`100% editorial desk balance: all ${desks.length} core desks published fresh signals in the last 24h.`);
  }

  if (staleCount > 0 || degradedCount > 0) {
    gaps.push(
      `Trend Boards attention: ${staleCount} macro-region${staleCount === 1 ? "" : "s"} stale (>12h), ${degradedCount} degraded.`,
    );
    recommendedActions.push({
      priority: "P1",
      title: "Refresh stale regional TrendPulse boards",
      detail: `Open /admin/trends to verify cron rotation across all ${input.trendBoards.length} macro-regions.`,
    });
  } else {
    strengths.push(
      `All ${input.trendBoards.length} World Macro-Region Trend Boards are fresh (<12h) with ${totalTrendItems} tracked trends.`,
    );
  }

  if (input.sourceHealth.failing > 0) {
    gaps.push(`${input.sourceHealth.failing} configured wire feed${input.sourceHealth.failing === 1 ? "" : "s"} currently reporting failures.`);
  }

  const crawlerErrors = edge7.crawlerStatus["4xx"] + edge7.crawlerStatus["5xx"];
  if (crawlerErrors > 0) {
    gaps.push(
      `Crawlers encountered ${crawlerErrors} HTTP 4xx/5xx responses in the last 7d (${edge7.crawlerStatus["4xx"]} 4xx, ${edge7.crawlerStatus["5xx"]} 5xx).`,
    );
    recommendedActions.push({
      priority: "P0",
      title: "Resolve crawler 4xx/5xx URLs",
      detail: `Inspect recent crawler hits with non-200 status codes below to prevent wasted crawl budget or dropped search rankings.`,
    });
  } else if (edge7.crawlerHits > 0) {
    strengths.push(
      `Clean crawl hygiene: 0 crawler 4xx/5xx errors across ${edge7.crawlerHits.toLocaleString()} edge bot hits (${edge7.crawlerCacheHitPct}% served straight from PoP edge cache).`,
    );
  }

  const verdictLine =
    overallScore >= 85
      ? "Publishing cadence, editorial depth, and evergreen asset verification are operating at high-trust newsroom standards."
      : overallScore >= 70
        ? "Core pipelines are healthy with specific desk-coverage or freshness gaps flagged below for today's check-in."
        : "Daily content output needs operator review — check starved desks, AI enrichment rate, or stale trend boards below.";

  const markdownLines = [
    `# Navigators Insights — Daily Content Assessment (${dateIso} UTC)`,
    ``,
    `- **Composite Content Health Score:** **${overallScore}/100 (Grade ${grade})**`,
    `- **Verdict:** ${verdictLine}`,
    ``,
    `## 5-Pillar Scorecard`,
    ...pillars.map((p) => `- **${p.label}:** ${p.score}/${p.maxScore} — ${p.summary}`),
    ``,
    `## 24h Output vs. 7-Day Daily Average`,
    ...comparisons.map(
      (c) =>
        `- **${c.label}:** ${c.last24h} (Prev 24h: ${c.prev24h} · 7d Avg: ${c.avg7dPerDay}/day · ${c.deltaVsAvgPct >= 0 ? "+" : ""}${c.deltaVsAvgPct}%)`,
    ),
    ``,
    `## Vertical Inventory & 7d Audience / Crawl Pickup`,
    ...verticals.map(
      (v) =>
        `- **${v.label}:** ${v.totalPublished.toLocaleString()}${v.targetTotal ? `/${v.targetTotal}` : ""} published · ${v.humanHits7d.toLocaleString()} human / ${v.crawlerHits7d.toLocaleString()} crawler hits (7d) — ${v.qualityHeadline}`,
    ),
    ``,
    `## Strengths Today`,
    ...(strengths.length > 0 ? strengths.map((s) => `- ${s}`) : ["- Collecting baseline signals."]),
    ``,
    `## Gaps & Risks`,
    ...(gaps.length > 0 ? gaps.map((g) => `- ${g}`) : ["- No critical content gaps detected today."]),
    ``,
    `## Prioritized Editorial Actions`,
    ...(recommendedActions.length > 0
      ? recommendedActions.map((a) => `- **[${a.priority}] ${a.title}:** ${a.detail}`)
      : ["- Continue scheduled cadence."]),
  ];

  return {
    dateIso,
    generatedAt: now,
    overallScore,
    grade,
    verdictLine,
    pillars,
    comparisons,
    stories24hQuality: {
      total: stories24h.length,
      aiEnrichedCount: ai24h,
      aiEnrichedPct: aiRate,
      corroboratedCount: corr24h,
      corroboratedPct: corrRate,
      highImpactCount: highImpact24h,
      avgImpact: avgImpact24h,
      newestStoryAgeMinutes,
    },
    ideas24hQuality: {
      total: ideas24h.length,
      aiBriefCount: aiIdeas24h,
      aiBriefPct: pct(aiIdeas24h, ideas24h.length),
      highConvictionCount: highConv24h,
      avgConviction: avgConv24h,
    },
    trendBoardsHealth: {
      totalRegions: input.trendBoards.length,
      freshCount,
      staleCount,
      degradedCount,
      totalItems: totalTrendItems,
    },
    desks,
    verticals,
    strengths,
    gaps,
    recommendedActions,
    markdownReport: markdownLines.join("\n"),
  };
}
