import Link from "next/link";
import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { SiteNavServer as SiteNav } from "@/components/SiteNavServer";
import { MimicryHubClient } from "@/components/mimicry/MimicryHubClient";
import { MIMICRY_CATEGORIES } from "@/lib/mimicry/taxonomy";
import {
  getMasterInventoryWithStatus,
  loadMimicryHubIndex,
} from "@/lib/mimicry/registry";
import { absUrl } from "@/lib/siteUrl";
import { buildPageMetadata } from "@/lib/seoMeta";
import type { MimicryCategoryId } from "@/lib/mimicry/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type Props = {
  searchParams: Promise<{
    cat?: string | string[];
    q?: string | string[];
  }>;
};

function firstParam(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const sp = await searchParams;
  const rawCat = firstParam(sp.cat);
  const rawQ = (firstParam(sp.q) ?? "").trim();
  const cat = MIMICRY_CATEGORIES.find((c) => c.id === rawCat);

  const path = cat ? `/mimicry?cat=${cat.id}` : "/mimicry";
  const title = cat
    ? `${cat.label} App Teardowns — Mimicry Intelligence`
    : "Mimicry: Famous App Teardowns, Weaknesses & Challenger Blueprints";
  const description = cat
    ? `Forensic teardowns of famous ${cat.label.toLowerCase()} apps ($200K+ revenue, 500K+ downloads): real store reviews, weaknesses, challenger concepts, and dual developer advice.`
    : "Forensic teardowns of 100 qualified famous apps ($200K+ to $50B+ revenue, 1M+ users or 500K+ downloads): real user complaints, challenger blueprints, and advice for existing and new developers.";

  const base = buildPageMetadata({
    title,
    description,
    path,
    ogImage: "/mimicry/mimicry-hub-hero.jpg",
    maxTitleLen: 70,
  });

  return rawQ ? { ...base, robots: { index: false, follow: true } } : base;
}

export default async function MimicryHubPage({ searchParams }: Props) {
  const sp = await searchParams;
  const rawCat = firstParam(sp.cat);
  const rawQ = (firstParam(sp.q) ?? "").trim();
  const validCat: MimicryCategoryId | "all" = MIMICRY_CATEGORIES.some(
    (c) => c.id === rawCat,
  )
    ? (rawCat as MimicryCategoryId)
    : "all";

  const hub = await loadMimicryHubIndex();
  const inventory = getMasterInventoryWithStatus();

  return (
    <div className="min-h-screen bg-[#FCFCFA] text-[#121212]">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "Mimicry — Famous App Teardowns & Challenger Blueprints",
          url: absUrl(validCat === "all" ? "/mimicry" : `/mimicry?cat=${validCat}`),
          description:
            "Verified teardowns of high-scale revenue-generating apps with live store reviews, weakness audits, proposed challenger blueprints, and strategic advice for incumbent and new developers.",
          numberOfItems: hub.cards.length,
        }}
      />

      <SiteNav />

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <MimicryHubClient
          cards={hub.cards}
          inventory={inventory}
          stats={{
            totalShipped: hub.totalShipped,
            totalInventory: hub.totalInventory,
            totalWeaknessesAudited: hub.totalWeaknessesAudited,
            totalReviewsSampled: hub.totalReviewsSampled,
            totalSolutionsMapped: hub.totalSolutionsMapped,
            totalSourcesVerified: hub.totalSourcesVerified,
          }}
          initialCategory={validCat}
          initialQuery={rawQ}
        />

        {/* Discreet legal & methodology footer line */}
        <footer className="mt-12 border-t border-[#D4D4D8] pt-5 text-[11.5px] leading-5 text-[#52525B]">
          <p>
            Independent product intelligence derived from public App Store &amp; Google Play reviews
            and public filings. All product names and trademarks belong to their respective owners;
            proposed challenger names are illustrative concepts.{" "}
            <Link
              href="/about#how-we-work"
              className="font-bold text-[#121212] underline decoration-[#2563EB] underline-offset-4 hover:text-[#2563EB]"
            >
              How we work →
            </Link>
          </p>
        </footer>
      </main>
    </div>
  );
}
