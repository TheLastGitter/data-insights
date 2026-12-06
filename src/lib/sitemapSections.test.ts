import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildSitemapSection,
  escXml,
  renderSitemapIndex,
  renderUrlset,
} from "./sitemapSections";

test("escXml escapes XML special characters cleanly", () => {
  assert.equal(
    escXml("https://insights.navigatorslab.com/health?sub=hair-scalp&page=2"),
    "https://insights.navigatorslab.com/health?sub=hair-scalp&amp;page=2",
  );
  assert.equal(escXml(`<a title="x" alt='y'>`), "&lt;a title=&quot;x&quot; alt=&apos;y&apos;&gt;");
});

test("renderUrlset and renderSitemapIndex produce valid XML without ignored priority/changefreq tags", () => {
  const d = new Date("2026-12-05T12:00:00Z");
  const xml = renderUrlset([
    { loc: "https://insights.navigatorslab.com/health?sub=hair-scalp&page=2", lastmod: d },
  ]);
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  assert.match(xml, /<loc>https:\/\/insights\.navigatorslab\.com\/health\?sub=hair-scalp&amp;page=2<\/loc>/);
  assert.match(xml, /<lastmod>2026-12-05T12:00:00\.000Z<\/lastmod>/);
  assert.equal(xml.includes("<changefreq>"), false);
  assert.equal(xml.includes("<priority>"), false);

  const idx = renderSitemapIndex([
    { loc: "https://insights.navigatorslab.com/sitemaps/health.xml", lastmod: d },
  ]);
  assert.match(idx, /<sitemapindex xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  assert.match(idx, /<loc>https:\/\/insights\.navigatorslab\.com\/sitemaps\/health\.xml<\/loc>/);
});

test("health sitemap section includes hub, subtopics, trust pages, and all 339+ guides", async () => {
  const urls = await buildSitemapSection("health");
  const locs = new Set(urls.map((u) => u.loc));
  assert.ok(urls.length >= 360, `Expected >= 360 health sitemap URLs, got ${urls.length}`);
  assert.ok([...locs].some((u) => u.endsWith("/health")));
  assert.ok([...locs].some((u) => u.endsWith("/editorial-policy")));
  assert.ok([...locs].some((u) => u.endsWith("/corrections")));
  assert.ok([...locs].some((u) => u.includes("/health?sub=hair-scalp")));
  assert.ok([...locs].some((u) => u.includes("/health/lone-star-tick-alpha-gal-heartland-guide")));
});

test("mimicry sitemap section includes hub, 8 categories, and all 24+ flagship teardowns", async () => {
  const urls = await buildSitemapSection("mimicry");
  const locs = new Set(urls.map((u) => u.loc));
  assert.ok(urls.length >= 33, `Expected >= 33 mimicry sitemap URLs, got ${urls.length}`);
  assert.ok([...locs].some((u) => u.endsWith("/mimicry")));
  assert.ok([...locs].some((u) => u.includes("/mimicry?cat=productivity-notes")));
  assert.ok([...locs].some((u) => u.includes("/mimicry/notion")));
});
