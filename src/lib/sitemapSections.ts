import { absUrl } from "@/lib/siteUrl";
import { readArchiveStories } from "@/lib/storyArchive";
import { readPeople } from "@/lib/inspiration/store";
import { navRooms } from "@/lib/navRooms";
import { NEWS_CATEGORIES } from "@/lib/categories";
import { categorySlug } from "@/lib/themes";
import { SOURCES, TOPICS } from "@/lib/types";
import { listDailyReports } from "@/lib/storage";
import { listPublicLaunches } from "@/lib/productLaunches";
import { readTrendBoard } from "@/lib/trendPulseStore";
import { isOffTopicTrend } from "@/lib/trendHygiene";
import { isDisallowedTrend } from "@/lib/trendPulseCollect";
import { isSafePublicRecord } from "@/lib/contentSafety";
import { readAllIdeas } from "@/lib/ideaStore";
import { ideaPath } from "@/lib/ideaSlug";
import { storyPath } from "@/lib/storySlug";
import { loadMergedHealthHub } from "@/lib/health/catalog/registry";
import { readDynamicHealthEntries } from "@/lib/health/dailyPipeline";
import { HEALTH_CORRECTIONS } from "@/lib/health/corrections";
import { HEALTH_SECTIONS, HEALTH_SUBTOPICS } from "@/lib/health/taxonomy";
import { loadMimicryHubIndex } from "@/lib/mimicry/registry";
import { MIMICRY_CATEGORIES } from "@/lib/mimicry/taxonomy";

/**
 * Sitemap sections. `/sitemap.xml` is a sitemap index that points at one file per section so
 * indexing can be monitored per content type in Search Console, and `lastmod` is the real date
 * of the underlying content (Google ignores `changefreq`/`priority`, so they are not emitted).
 */
export type SitemapSection = "pages" | "health" | "mimicry" | "stories" | "ideas";
export const SITEMAP_SECTIONS: readonly SitemapSection[] = [
  "pages",
  "health",
  "mimicry",
  "stories",
  "ideas",
];

export interface SitemapUrl {
  loc: string;
  lastmod: Date;
}

/** Last meaningful edit of the evergreen legal/about pages. Bump when their copy changes. */
const STATIC_DOCS_LASTMOD = new Date("2026-12-05T00:00:00Z");

function topicSlug(topic: string): string {
  return topic.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function maxDate(dates: readonly Date[], fallback: Date): Date {
  let best = 0;
  for (const d of dates) {
    const t = d.getTime();
    if (Number.isFinite(t) && t > best) best = t;
  }
  return best > 0 ? new Date(best) : fallback;
}

async function healthSection(): Promise<SitemapUrl[]> {
  const { guides, metaBySlug } = await loadMergedHealthHub(await readDynamicHealthEntries());
  const guideDates = guides.map(
    (g) => new Date(`${metaBySlug[g.slug]?.updatedAt ?? "2026-12-05"}T12:00:00Z`),
  );
  const hubDate = maxDate(guideDates, STATIC_DOCS_LASTMOD);
  const policyDate = maxDate(
    [STATIC_DOCS_LASTMOD, ...HEALTH_CORRECTIONS.map((c) => new Date(`${c.date}T12:00:00Z`))],
    STATIC_DOCS_LASTMOD,
  );
  return [
    { loc: absUrl("/health"), lastmod: hubDate },
    // Indexable topic hubs (each has its own title, description and self-canonical).
    ...HEALTH_SUBTOPICS.map((s) => ({ loc: absUrl(`/health?sub=${s.id}`), lastmod: hubDate })),
    ...HEALTH_SECTIONS.map((s) => ({ loc: absUrl(`/health?section=${s.id}`), lastmod: hubDate })),
    { loc: absUrl("/health?wing=body"), lastmod: hubDate },
    { loc: absUrl("/health?wing=mind"), lastmod: hubDate },
    { loc: absUrl("/editorial-policy"), lastmod: policyDate },
    { loc: absUrl("/corrections"), lastmod: policyDate },
    ...guides.map((g) => ({
      loc: absUrl(`/health/${g.slug}`),
      lastmod: new Date(`${metaBySlug[g.slug]?.updatedAt ?? "2026-12-05"}T12:00:00Z`),
    })),
  ];
}

async function mimicrySection(): Promise<SitemapUrl[]> {
  const hub = await loadMimicryHubIndex();
  const cardDates = hub.cards.map(
    (c) => new Date(`${c.updatedAt || "2026-12-06"}T12:00:00Z`),
  );
  const hubDate = maxDate(cardDates, STATIC_DOCS_LASTMOD);
  return [
    { loc: absUrl("/mimicry"), lastmod: hubDate },
    ...MIMICRY_CATEGORIES.map((c) => ({
      loc: absUrl(`/mimicry?cat=${c.id}`),
      lastmod: hubDate,
    })),
    ...hub.cards.map((c) => ({
      loc: absUrl(`/mimicry/${c.slug}`),
      lastmod: new Date(`${c.updatedAt || "2026-12-06"}T12:00:00Z`),
    })),
  ];
}

async function storiesSection(): Promise<SitemapUrl[]> {
  const stories = await readArchiveStories().catch(() => []);
  return [...stories]
    .filter((s) => isSafePublicRecord(s.title, s.summary, s.url))
    .sort((a, b) => b.publishedAt - a.publishedAt)
    .slice(0, 2500)
    .map((story) => ({
      loc: absUrl(storyPath(story)),
      lastmod: new Date(story.updatedAt || story.publishedAt),
    }));
}

async function ideasSection(): Promise<SitemapUrl[]> {
  const ideas = await readAllIdeas().catch(() => []);
  return [...ideas]
    .filter((idea) => isSafePublicRecord(idea.title, idea.problem, idea.description))
    .sort((a, b) => b.generatedAt - a.generatedAt)
    .slice(0, 10000)
    .map((idea) => ({ loc: absUrl(ideaPath(idea)), lastmod: new Date(idea.generatedAt) }));
}

async function pagesSection(): Promise<SitemapUrl[]> {
  const [stories, people, launches, dailyFiles, globalBoard, rooms] = await Promise.all([
    readArchiveStories().catch(() => []),
    readPeople().catch(() => []),
    listPublicLaunches().catch(() => []),
    listDailyReports().catch(() => [] as string[]),
    readTrendBoard("global").catch(() => null),
    navRooms().catch(() => ({ showInspiration: false })),
  ]);

  const newest = maxDate(
    stories.map((s) => new Date(s.updatedAt || s.publishedAt)),
    STATIC_DOCS_LASTMOD,
  );
  const trendsDate = globalBoard?.generatedAt ? new Date(globalBoard.generatedAt) : newest;

  const liveRooms: SitemapUrl[] = [
    "/",
    "/categories",
    "/analytics",
    "/creators",
    "/launch",
    "/report",
    "/ideas",
    "/weekly",
    "/atrium",
    "/sources",
  ].map((p) => ({ loc: absUrl(p), lastmod: newest }));

  const docs: SitemapUrl[] = ["/about", "/contact", "/privacy", "/terms"].map((p) => ({
    loc: absUrl(p),
    lastmod: STATIC_DOCS_LASTMOD,
  }));

  const historyDates = dailyFiles
    .map((f) => f.replace("daily-", "").replace(".json", ""))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .slice(0, 365);

  const trends: SitemapUrl[] = globalBoard?.items?.length
    ? globalBoard.items
        .filter((i) => !isDisallowedTrend(i.title) && !isOffTopicTrend(i.title) && isSafePublicRecord(i.title, i.summary))
        .map((i) => ({ loc: absUrl(`/trends/${encodeURIComponent(i.key)}`), lastmod: trendsDate }))
    : [];

  return [
    { loc: absUrl("/trends"), lastmod: trendsDate },
    { loc: absUrl("/history"), lastmod: historyDates[0] ? new Date(`${historyDates[0]}T12:00:00Z`) : newest },
    ...liveRooms,
    ...docs,
    ...(rooms.showInspiration
      ? [
          { loc: absUrl("/inspiration"), lastmod: newest },
          { loc: absUrl("/inspiration/patterns"), lastmod: newest },
        ]
      : []),
    ...TOPICS.map((t) => ({ loc: absUrl(`/topics/${topicSlug(t)}`), lastmod: newest })),
    ...NEWS_CATEGORIES.filter((c) => c.id !== "Top News" && c.id !== "Other").map((c) => ({
      loc: absUrl(`/category/${categorySlug(c.id)}`),
      lastmod: newest,
    })),
    ...Object.keys(SOURCES).map((id) => ({ loc: absUrl(`/sources/${id}`), lastmod: newest })),
    ...trends,
    ...launches.map((l) => ({ loc: absUrl(`/launch/${l.id}`), lastmod: new Date(l.createdAt) })),
    ...historyDates.map((d) => ({ loc: absUrl(`/history/${d}`), lastmod: new Date(`${d}T12:00:00Z`) })),
    ...people
      .filter((p) => p.status === "ready")
      .map((p) => ({ loc: absUrl(`/inspiration/${p.id}`), lastmod: new Date(p.researchedAt || newest.getTime()) })),
  ];
}

export async function buildSitemapSection(section: SitemapSection): Promise<SitemapUrl[]> {
  try {
    switch (section) {
      case "health":
        return await healthSection();
      case "mimicry":
        return await mimicrySection();
      case "stories":
        return await storiesSection();
      case "ideas":
        return await ideasSection();
      case "pages":
        return await pagesSection();
    }
  } catch {
    // Never 500 a sitemap on a cold/empty KV store.
    return [];
  }
}

export function escXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function iso(d: Date): string {
  return Number.isFinite(d.getTime()) ? d.toISOString() : STATIC_DOCS_LASTMOD.toISOString();
}

export function renderUrlset(urls: readonly SitemapUrl[]): string {
  const body = urls
    .map((u) => `  <url><loc>${escXml(u.loc)}</loc><lastmod>${iso(u.lastmod)}</lastmod></url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

export function renderSitemapIndex(items: readonly { loc: string; lastmod: Date }[]): string {
  const body = items
    .map((i) => `  <sitemap><loc>${escXml(i.loc)}</loc><lastmod>${iso(i.lastmod)}</lastmod></sitemap>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>\n`;
}

export async function buildSitemapIndex(): Promise<{ loc: string; lastmod: Date }[]> {
  const built = await Promise.all(
    SITEMAP_SECTIONS.map(async (section) => ({ section, urls: await buildSitemapSection(section) })),
  );
  return built
    .filter((b) => b.urls.length > 0)
    .map((b) => ({
      loc: absUrl(`/sitemaps/${b.section}.xml`),
      lastmod: maxDate(b.urls.map((u) => u.lastmod), STATIC_DOCS_LASTMOD),
    }));
}
