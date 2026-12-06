import { NextResponse } from "next/server";
import { isAdminRequest, isAdminSession } from "@/lib/adminAuth";
import { summarizeEdgeTraffic } from "@/lib/edgeTraffic";
import { summarizeSiteAnalytics } from "@/lib/siteAnalytics";
import { archiveStats, readArchiveStories } from "@/lib/storyArchive";
import { ideaStats, readAllIdeas } from "@/lib/ideaStore";
import { readTrendBoard } from "@/lib/trendPulseStore";
import { TREND_GEOS } from "@/lib/trendGeos";
import { loadMergedHealthHub } from "@/lib/health/catalog/registry";
import { readDynamicHealthEntries } from "@/lib/health/dailyPipeline";
import { loadMimicryHubIndex } from "@/lib/mimicry/registry";
import { sourceHealthSummary } from "@/lib/sourceHealth";
import { buildDailyContentAssessment } from "@/lib/dailyContentAssessment";

export const dynamic = "force-dynamic";

/**
 * Admin-only live JSON endpoint powering the Manager Desk's Refresh button and
 * programmatic ops checks for Human/Crawler traffic + Daily Content Assessment.
 */
export async function GET(request: Request) {
  const authed = isAdminRequest(request) || (await isAdminSession());
  if (!authed) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const now = Date.now();
  const todayIso = new Date(now).toISOString().slice(0, 10);

  const [
    edgeTraffic,
    siteAnalytics,
    allStories,
    storyArchiveStats,
    allIdeas,
    ideaArchiveStats,
    dynamicHealth,
    mimicryHub,
    trendBoards,
  ] = await Promise.all([
    summarizeEdgeTraffic(now),
    summarizeSiteAnalytics(now),
    readArchiveStories(),
    archiveStats(),
    readAllIdeas(),
    ideaStats(),
    readDynamicHealthEntries(),
    loadMimicryHubIndex(),
    Promise.all(
      TREND_GEOS.map(async (g) => ({
        geo: g.id,
        label: g.label,
        board: await readTrendBoard(g.id),
      })),
    ),
  ]);

  const healthHub = await loadMergedHealthHub(dynamicHealth);
  const healthUpdatedToday = healthHub.guides.filter(
    (g) => (healthHub.metaBySlug[g.slug]?.updatedAt ?? "") === todayIso,
  ).length;
  const sourceHealth = sourceHealthSummary();

  const dailyAssessment = buildDailyContentAssessment({
    stories: allStories,
    storyTotalCount: storyArchiveStats.totalCount,
    ideas: allIdeas,
    ideaTotalCount: ideaArchiveStats.totalCount,
    trendBoards,
    healthStats: {
      totalGuides: healthHub.guides.length,
      targetGuides: 800,
      totalRefs: healthHub.totalRefs,
      dynamicCount: dynamicHealth.length,
      updatedToday: healthUpdatedToday,
    },
    mimicryStats: {
      totalShipped: mimicryHub.totalShipped,
      totalInventory: mimicryHub.totalInventory,
      totalReviewsSampled: mimicryHub.totalReviewsSampled,
      totalSourcesVerified: mimicryHub.totalSourcesVerified,
      totalSolutionsMapped: mimicryHub.totalSolutionsMapped,
    },
    sourceHealth: {
      ok: sourceHealth.ok,
      failing: sourceHealth.failing,
      total: sourceHealth.ok + sourceHealth.failing,
    },
    edgeTraffic,
    siteAnalytics,
    now,
  });

  return NextResponse.json(
    {
      ok: true,
      generatedAt: now,
      edgeTraffic,
      siteAnalytics,
      dailyAssessment,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
