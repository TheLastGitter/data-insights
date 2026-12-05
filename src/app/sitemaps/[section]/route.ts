import {
  SITEMAP_SECTIONS,
  buildSitemapSection,
  renderUrlset,
  type SitemapSection,
} from "@/lib/sitemapSections";

export const dynamic = "force-dynamic";

/** `/sitemaps/health.xml`, `/sitemaps/stories.xml`, `/sitemaps/ideas.xml`, `/sitemaps/pages.xml` */
export async function GET(_req: Request, { params }: { params: Promise<{ section: string }> }) {
  const { section: raw } = await params;
  const section = raw.replace(/\.xml$/, "") as SitemapSection;
  if (!SITEMAP_SECTIONS.includes(section)) {
    return new Response("Not found", { status: 404 });
  }
  const xml = renderUrlset(await buildSitemapSection(section));
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=900, stale-while-revalidate=3600",
    },
  });
}
