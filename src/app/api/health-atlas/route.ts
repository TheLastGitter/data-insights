import { NextResponse } from "next/server";
import { HEALTH_SECTIONS, HEALTH_WINGS } from "@/lib/health/taxonomy";
import { loadMergedHealthHub, UPCOMING_HEALTH_TOPICS } from "@/lib/health/catalog/registry";
import { readDynamicHealthEntries, readHealthVlogLedger } from "@/lib/health/dailyPipeline";

export const dynamic = "force-dynamic";

/**
 * Public read-only JSON index of the free Health & Human Performance Atlas.
 * Kept strictly separate from `/api/health` (operational system status).
 * `?view=hub` returns the compact `HubGuide[]` projection used for lazy client
 * search/filtering on `/health` without inflating initial SSR HTML.
 */
export async function GET(request: Request) {
  const view = new URL(request.url).searchParams.get("view");
  if (view === "hub") {
    const dynamicEntries = await readDynamicHealthEntries();
    const { guides } = await loadMergedHealthHub(dynamicEntries);
    return NextResponse.json(
      {
        totalEntries: guides.length,
        guides,
      },
      {
        headers: {
          "Cache-Control": "public, max-age=300, s-maxage=900, stale-while-revalidate=3600",
        },
      },
    );
  }

  const [dynamicEntries, ledger] = await Promise.all([
    readDynamicHealthEntries(),
    readHealthVlogLedger(),
  ]);
  const { guides, metaBySlug } = await loadMergedHealthHub(dynamicEntries);

  return NextResponse.json(
    {
      disclaimer:
        "Informational internet and public-literature synthesis only — not medical advice or clinical diagnosis. Always consult a licensed physician.",
      wings: HEALTH_WINGS,
      sections: HEALTH_SECTIONS,
      totalEntries: guides.length,
      queuedTopicsCount: UPCOMING_HEALTH_TOPICS.length,
      vlogAuditLedger: {
        lastScanAt: ledger.lastScanAt,
        totalScansCompleted: ledger.totalScansCompleted,
        lastVideosScanned: ledger.lastVideosScanned,
        cumulativeVideosAudited: ledger.cumulativeVideosAudited,
        lastSynthesizedSlug: ledger.lastSynthesizedSlug,
      },
      entries: guides.map((g) => {
        const meta = metaBySlug[g.slug];
        return {
          slug: g.slug,
          title: g.title,
          subtitle: g.subtitle,
          sectionId: g.sectionId,
          wing: g.wing,
          updatedAt: meta?.updatedAt ?? "2026-12-05",
          trendingBadge: meta?.trendingBadge ?? g.badge,
          origin: meta?.origin ?? "curated-flagship",
          symptomKeywords: g.keywords,
          vlogsReviewed: meta?.vlogsReviewed ?? 0,
          referencesCount: g.refs,
        };
      }),
    },
    {
      headers: {
        "Cache-Control": "public, max-age=300, s-maxage=900, stale-while-revalidate=3600",
      },
    },
  );
}
