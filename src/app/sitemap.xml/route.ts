import { buildSitemapIndex, renderSitemapIndex } from "@/lib/sitemapSections";

export const dynamic = "force-dynamic";

/** Sitemap index: one child sitemap per content section (see `/sitemaps/[section]`). */
export async function GET() {
  const xml = renderSitemapIndex(await buildSitemapIndex());
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=900, stale-while-revalidate=3600",
    },
  });
}
