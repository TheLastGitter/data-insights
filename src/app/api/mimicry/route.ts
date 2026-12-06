import { NextResponse } from "next/server";
import { MIMICRY_CATEGORIES } from "@/lib/mimicry/taxonomy";
import {
  getMasterInventoryWithStatus,
  loadMimicryHubIndex,
} from "@/lib/mimicry/registry";

export const dynamic = "force-dynamic";

/**
 * Public read-only JSON index for the Mimicry App Intelligence section.
 * `?view=hub` returns the compact hub cards & stats without repeating the full 100-app inventory.
 */
export async function GET(request: Request) {
  const view = new URL(request.url).searchParams.get("view");
  const hub = await loadMimicryHubIndex();

  if (view === "hub") {
    return NextResponse.json(
      {
        generatedAt: hub.generatedAt,
        totalShipped: hub.totalShipped,
        totalInventory: hub.totalInventory,
        cards: hub.cards,
      },
      {
        headers: {
          "Cache-Control": "public, max-age=300, s-maxage=900, stale-while-revalidate=3600",
        },
      },
    );
  }

  return NextResponse.json(
    {
      disclaimer:
        "Independent product teardowns derived from public App Store / Google Play reviews and public financial filings. All trademarks belong to their respective owners; proposed challenger names are illustrative concepts.",
      qualificationGates: {
        minUsersOrDownloads: "1,000,000 users or 500,000 downloads",
        minAnnualRevenueUsd: 200_000,
      },
      categories: MIMICRY_CATEGORIES,
      stats: {
        totalShipped: hub.totalShipped,
        totalInventory: hub.totalInventory,
        totalWeaknessesAudited: hub.totalWeaknessesAudited,
        totalReviewsSampled: hub.totalReviewsSampled,
        totalSolutionsMapped: hub.totalSolutionsMapped,
        totalSourcesVerified: hub.totalSourcesVerified,
      },
      teardowns: hub.cards,
      inventory: getMasterInventoryWithStatus(),
    },
    {
      headers: {
        "Cache-Control": "public, max-age=300, s-maxage=900, stale-while-revalidate=3600",
      },
    },
  );
}
