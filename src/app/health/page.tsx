import Link from "next/link";
import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { SiteNavServer as SiteNav } from "@/components/SiteNavServer";
import {
  HealthHubConceptBClient,
  type HubAuditClip,
} from "@/components/health/HealthHubConceptBClient";
import {
  HEALTH_SECTIONS,
  HEALTH_SUBTOPICS,
  HEALTH_WINGS,
  inferSubTopicForEntry,
  sectionMetaFor,
} from "@/lib/health/taxonomy";
import { mergeHealthAtlasEntries } from "@/lib/health/catalog/registry";
import { toHubGuide, searchHubGuides, type HubGuide } from "@/lib/health/hubSearch";
import { readDynamicHealthEntries } from "@/lib/health/dailyPipeline";
import { readArchiveStories } from "@/lib/storyArchive";
import { storyPath } from "@/lib/storySlug";
import { absUrl } from "@/lib/siteUrl";
import { buildPageMetadata } from "@/lib/seoMeta";
import type {
  HealthAtlasEntry,
  HealthSectionId,
  HealthSubTopicId,
  HealthWing,
} from "@/lib/health/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const GUIDES_PER_PAGE = 24;

function firstParam(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

const hubGuideCache = new Map<string, HubGuide>();
function cachedHubGuide(entry: HealthAtlasEntry): HubGuide {
  const hit = hubGuideCache.get(entry.slug);
  if (hit) return hit;
  const g = toHubGuide(entry);
  hubGuideCache.set(entry.slug, g);
  return g;
}

const LIVE_WIRE_TTL_MS = 300_000;
let liveWireCache: { at: number; stories: Awaited<ReturnType<typeof readArchiveStories>> } | null = null;
async function readHealthLiveWireStories() {
  const now = Date.now();
  if (liveWireCache && now - liveWireCache.at < LIVE_WIRE_TTL_MS) {
    return liveWireCache.stories;
  }
  const allStories = await readArchiveStories();
  const filtered = allStories
    .filter((s) =>
      (s.categories ?? []).some(
        (c) => c === "Biotech & Health" || c === "Motivation & Mindset",
      ),
    )
    .slice(0, 8);
  liveWireCache = { at: now, stories: filtered };
  return filtered;
}

/**
 * Every distinct, useful view of the hub gets its own title, description and canonical so search
 * engines can index topic hubs (`?sub=`, `?section=`, `?wing=`) and numbered pages, while free-text
 * searches and stacked filters stay out of the index.
 */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const sp = await searchParams;
  const rawSub = firstParam(sp.sub);
  const rawSection = firstParam(sp.section);
  const rawWing = firstParam(sp.wing);
  const rawQuery = (firstParam(sp.q) ?? "").trim();
  const parsedPage = Number.parseInt(firstParam(sp.page) ?? "1", 10);
  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const sub = HEALTH_SUBTOPICS.find((s) => s.id === rawSub);
  const section = HEALTH_SECTIONS.find((s) => s.id === rawSection);
  const wing = rawWing === "body" || rawWing === "mind" ? rawWing : undefined;
  const activeFilters = [sub, section, wing].filter(Boolean).length;

  const merged = mergeHealthAtlasEntries(await readDynamicHealthEntries());
  const matches = merged.filter((e) => {
    if (sub && inferSubTopicForEntry(e) !== sub.id) return false;
    if (section && e.sectionId !== section.id) return false;
    if (wing && e.wing !== wing) return false;
    return true;
  }).length;
  const totalPages = Math.max(1, Math.ceil(matches / GUIDES_PER_PAGE));
  const safePage = Math.min(page, totalPages);

  let basePath = "/health";
  let title = "Health & Mind Evidence Atlas: Claims vs. Clinical Evidence";
  let description =
    "Search symptoms, supplements, sleep, stress and confidence claims and see what peer-reviewed research and public-health guidance actually support.";
  if (activeFilters === 1 && sub) {
    basePath = `/health?sub=${sub.id}`;
    title = `${sub.label}: Evidence-Checked Guides (${matches})`;
    description = `${matches} guides on ${sub.label.toLowerCase()} comparing popular claims with clinical evidence: what works, common myths, and when to see a clinician.`;
  } else if (activeFilters === 1 && section) {
    basePath = `/health?section=${section.id}`;
    title = `${section.shortLabel}: Evidence-Checked Guides (${matches})`;
    description = `${matches} ${section.shortLabel.toLowerCase()} guides comparing popular claims with clinical evidence: what works, common myths, and when to see a clinician.`;
  } else if (activeFilters === 1 && wing) {
    basePath = `/health?wing=${wing}`;
    title = wing === "body" ? `Body & Health: ${matches} Evidence-Checked Guides` : `Mind & Leadership: ${matches} Evidence-Checked Guides`;
    description = `${matches} ${wing === "body" ? "body and health" : "mind, confidence and leadership"} guides comparing popular claims with clinical evidence.`;
  }
  if (safePage > 1) {
    const cleanBase = title.split(":")[0]!.trim();
    const shortBase = cleanBase.length > 46 ? cleanBase.slice(0, 46).replace(/\s+\S*$/, "") : cleanBase;
    title = `${shortBase} – Page ${safePage}`;
  }

  const path = safePage > 1 ? `${basePath}${basePath.includes("?") ? "&" : "?"}page=${safePage}` : basePath;
  const base = buildPageMetadata({
    title,
    description,
    path,
    ogImage: "/health-atlas/hub-body-mind-map.jpg",
    maxTitleLen: 70,
  });
  const noindex = Boolean(rawQuery) || activeFilters > 1;
  return noindex ? { ...base, robots: { index: false, follow: true } } : base;
}

type Props = {
  searchParams: Promise<{
    section?: string | string[];
    sub?: string | string[];
    wing?: string | string[];
    q?: string | string[];
    page?: string | string[];
  }>;
};

function buildHubAuditClips(entries: readonly HealthAtlasEntry[]): HubAuditClip[] {
  const preferredOrder = [
    { slug: "lone-star-tick-alpha-gal-heartland-guide", deskLabel: "Tick & Alpha-Gal" },
    { slug: "mouth-taping-sleep-apnea-magnesium-audit", deskLabel: "Sleep Lab" },
    { slug: "seed-oils-inflammation-rct-audit", deskLabel: "Nutrition RCTs" },
    { slug: "burnout-allostatic-load-nervous-system-recovery", deskLabel: "Mind & Stress" },
    { slug: "high-stakes-confidence-executive-presence", deskLabel: "Confidence" },
  ];

  const clips: HubAuditClip[] = [];
  for (const item of preferredOrder) {
    if (clips.length >= 4) break;
    const entry = entries.find((e) => e.slug === item.slug);
    const vid = entry?.viralAudit.sampledVideos[0];
    if (entry && vid) {
      clips.push({ video: vid, slug: entry.slug, deskLabel: item.deskLabel });
    }
  }
  for (const entry of entries) {
    if (clips.length >= 4) break;
    if (clips.some((c) => c.slug === entry.slug)) continue;
    const vid = entry.viralAudit.sampledVideos[0];
    if (vid) {
      clips.push({
        video: vid,
        slug: entry.slug,
        deskLabel: sectionMetaFor(entry.sectionId).shortLabel,
      });
    }
  }
  return clips;
}

export default async function HealthAtlasHubPage({ searchParams }: Props) {
  const sp = await searchParams;
  const rawSection = Array.isArray(sp.section) ? sp.section[0] : sp.section;
  const rawSub = Array.isArray(sp.sub) ? sp.sub[0] : sp.sub;
  const rawWing = Array.isArray(sp.wing) ? sp.wing[0] : sp.wing;
  const rawQuery = (Array.isArray(sp.q) ? sp.q[0] : sp.q) ?? "";
  const rawPage = Array.isArray(sp.page) ? sp.page[0] : sp.page;

  const validSection: HealthSectionId | "all" = HEALTH_SECTIONS.some((s) => s.id === rawSection)
    ? (rawSection as HealthSectionId)
    : "all";
  const validSubTopic: HealthSubTopicId | "all" = HEALTH_SUBTOPICS.some((s) => s.id === rawSub)
    ? (rawSub as HealthSubTopicId)
    : "all";
  const validWing: HealthWing | "all" =
    rawWing === "body" || rawWing === "mind" ? rawWing : "all";
  const parsedPage = Number.parseInt(rawPage ?? "1", 10);
  const validPage = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const [dynamicEntries, liveWireStories] = await Promise.all([
    readDynamicHealthEntries(),
    readHealthLiveWireStories(),
  ]);

  const entries = mergeHealthAtlasEntries(dynamicEntries);
  const totalRefs = entries.reduce((sum, e) => sum + e.references.length, 0);
  const auditClips = buildHubAuditClips(entries);
  const hubGuides = entries.map(cachedHubGuide);
  const allMatches = searchHubGuides(hubGuides, rawQuery.trim(), {
    wing: validWing,
    sectionId: validSection,
    subTopic: validSubTopic,
  });
  const totalPages = Math.max(1, Math.ceil(allMatches.length / GUIDES_PER_PAGE));
  const safePage = Math.min(validPage, totalPages);
  const pageHits = allMatches.slice((safePage - 1) * GUIDES_PER_PAGE, safePage * GUIDES_PER_PAGE);

  const isUnfiltered =
    !rawQuery.trim() && validWing === "all" && validSection === "all" && validSubTopic === "all";
  const featuredRightSlugs = [
    "lone-star-tick-alpha-gal-heartland-guide",
    "rosemary-oil-vs-minoxidil-hair-regrowth-guide",
    "hydroxyapatite-vs-fluoride-toothpaste-remineralization",
  ];
  const initialRightRail = isUnfiltered
    ? [
        ...featuredRightSlugs
          .map((slug) => allMatches.find((m) => m.entry.slug === slug))
          .filter((m): m is NonNullable<typeof m> => Boolean(m)),
        ...allMatches.filter((m) => !featuredRightSlugs.includes(m.entry.slug)),
      ].slice(0, 3)
    : allMatches.slice(0, 4);

  const wingCounts: Record<HealthWing, number> = { body: 0, mind: 0 };
  const subTopicCounts: Partial<Record<HealthSubTopicId, number>> = {};
  for (const g of hubGuides) {
    wingCounts[g.wing] += 1;
    subTopicCounts[g.subTopic] = (subTopicCounts[g.subTopic] ?? 0) + 1;
  }

  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Navigators Insights — Holistic Health, Symptom & Human Performance Atlas",
    url: absUrl("/health"),
    image: absUrl("/health-atlas/hub-body-mind-map.jpg"),
    description:
      "Interactive Body & Brain guide spanning bites/vectors, biomarkers, nutrition, sleep, confidence, leadership, motivation, and burnout recovery.",
    isAccessibleForFree: true,
    // Only the guides on the requested page: listing all 340 here added ~115 KB to every request.
    hasPart: pageHits.map(({ entry: g }) => ({
      "@type": g.wing === "body" ? "MedicalWebPage" : "Article",
      name: g.title,
      url: absUrl(`/health/${g.slug}`),
      image: g.hero ? (g.hero.startsWith("/") ? absUrl(g.hero) : g.hero) : undefined,
    })),
  };

  // Strip search-only fields from the SSR page slice; client filtering fetches the full index once.
  const stripForSsr = (h: (typeof pageHits)[number]) => ({
    ...h,
    entry: { ...h.entry, keywords: [], haystack: "" },
  });
  const ssrPageHits = pageHits.map(stripForSsr);
  const ssrRightRail = initialRightRail.map(stripForSsr);

  return (
    <main className="min-h-full bg-[#FCFCFA] pb-16 text-[#121212]">
      <JsonLd data={collectionJsonLd} />
      <SiteNav />

      {/* Hub Concept B Interactive Body & Brain Map Hero + Popular Claims Strip + Server-Paginated Directory */}
      <HealthHubConceptBClient
        initialPageHits={ssrPageHits}
        initialRightRail={ssrRightRail}
        totalCount={hubGuides.length}
        totalMatched={allMatches.length}
        wingCounts={wingCounts}
        initialSubTopicCounts={subTopicCounts}
        auditClips={auditClips}
        totalRefs={totalRefs}
        initialSection={validSection}
        initialSubTopic={validSubTopic}
        initialWing={validWing}
        initialQuery={rawQuery.trim()}
        initialPage={safePage}
      />

      <div className="mx-auto max-w-7xl space-y-12 px-4 pt-12 sm:px-8">
        {/* Holistic 2-Wing / 8-Section Architecture Directory */}
        <section aria-labelledby="sections-heading" className="space-y-6">
          <div className="border-b-2 border-[#18181B] pb-4">
            <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#2563EB]">
              BODY &amp; MIND DIRECTORY · 8 SECTIONS
            </div>
            <h2
              id="sections-heading"
              className="mt-1 font-serif-display text-2xl font-black text-[#121212] sm:text-3xl"
            >
              All 8 Health, Mind &amp; Leadership Sections
            </h2>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {HEALTH_WINGS.map((w) => {
              const wingSections = HEALTH_SECTIONS.filter((s) => s.wing === w.id);
              return (
                <div
                  key={w.id}
                  className="rounded-xl border-2 border-[#18181B] bg-white p-5 shadow-[4px_4px_0px_#18181B] sm:p-6"
                >
                  <div className="text-[10.5px] font-black uppercase tracking-[0.18em] text-[#E11D48]">
                    {w.kicker}
                  </div>
                  <h3 className="mt-1 font-serif-display text-xl font-black text-[#121212]">
                    {w.label}
                  </h3>
                  <p className="mt-1.5 text-xs leading-5 text-[#52525B]">{w.description}</p>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {wingSections.map((sec) => {
                      const secEntries = entries.filter((e) => e.sectionId === sec.id);
                      return (
                        <div
                          key={sec.id}
                          className="flex flex-col rounded-lg border-[1.5px] border-[#18181B] bg-[#FCFCFA] p-3.5"
                          style={{ borderTop: `4px solid ${sec.accent}` }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-black text-[#121212]">
                              <span aria-hidden className="mr-1.5">
                                {sec.icon}
                              </span>
                              {sec.shortLabel}
                            </span>
                            <span className="tnum rounded-full border border-[#18181B] bg-white px-2 py-0.5 text-[10px] font-extrabold text-[#121212]">
                              {secEntries.length} {secEntries.length === 1 ? "guide" : "guides"}
                            </span>
                          </div>
                          <p className="mt-1.5 text-[11.5px] leading-5 text-[#52525B]">
                            {sec.description}
                          </p>
                          <div className="mt-3 space-y-0.5 border-t border-[#E4E4E7] pt-2">
                            {secEntries.slice(0, 6).map((entry) => (
                              <Link
                                key={entry.slug}
                                href={`/health/${entry.slug}`}
                                className="block truncate py-1.5 text-[12px] font-bold text-[#121212] hover:text-[#E11D48]"
                              >
                                → {entry.title}
                              </Link>
                            ))}
                            {secEntries.length > 6 ? (
                              <Link
                                href={`/health?section=${sec.id}#all-evidence-dossiers`}
                                className="block py-1.5 text-[11.5px] font-black text-[#1D4ED8] hover:underline"
                              >
                                View all {secEntries.length} {sec.shortLabel} guides →
                              </Link>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Latest Health & Psychology Stories */}
        {liveWireStories.length > 0 ? (
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-[#18181B] pb-3">
              <div>
                <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#2563EB]">
                  RECENT COVERAGE · BIOTECH, HEALTH &amp; MINDSET
                </div>
                <h2 className="mt-1 font-serif-display text-2xl font-black text-[#121212]">
                  Latest Health &amp; Psychology Stories
                </h2>
              </div>
              <div className="flex gap-3 text-xs font-extrabold">
                <Link
                  href="/category/biotech-health"
                  className="text-[#121212] underline decoration-[#E11D48] decoration-2 underline-offset-4 hover:text-[#E11D48]"
                >
                  Biotech &amp; Health Desk →
                </Link>
                <Link
                  href="/category/motivation-mindset"
                  className="text-[#121212] underline decoration-[#2563EB] decoration-2 underline-offset-4 hover:text-[#2563EB]"
                >
                  Motivation &amp; Mindset Desk →
                </Link>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {liveWireStories.map((story) => (
                <Link
                  key={story.id}
                  href={storyPath(story)}
                  className="flex flex-col rounded-xl border-2 border-[#18181B] bg-white p-4 shadow-[3px_3px_0px_#18181B] transition hover:-translate-y-0.5 hover:bg-[#FFFDF5]"
                >
                  <span className="text-[10px] font-black uppercase tracking-[0.14em] text-[#2563EB]">
                    {story.categories?.[0] ?? "Health"} · {story.source}
                  </span>
                  <h3 className="mt-1.5 line-clamp-3 font-serif-display text-[15px] font-black leading-snug text-[#121212]">
                    {story.title}
                  </h3>
                  {story.enrichment?.summary || story.excerpt ? (
                    <p className="mt-2 line-clamp-3 text-xs leading-5 text-[#52525B]">
                      {story.enrichment?.summary || story.excerpt}
                    </p>
                  ) : null}
                  <span className="mt-auto pt-3 text-[11px] font-black text-[#E11D48]">
                    Read Story →
                  </span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {/* Single Discreet Bottom Line: Medical Note + Dedicated About Link */}
        <p className="border-t border-[#D4D4D8] pt-5 text-xs text-[#52525B]">
          For educational reference only — not medical advice; consult a licensed physician (call
          911 for emergencies).{" "}
          <Link
            href="/about#how-we-work"
            className="font-bold text-[#121212] underline decoration-[#E11D48] underline-offset-4 hover:text-[#E11D48]"
          >
            How we work →
          </Link>
        </p>
      </div>
    </main>
  );
}
