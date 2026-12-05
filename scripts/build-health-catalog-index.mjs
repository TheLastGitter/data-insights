#!/usr/bin/env node
/**
 * Generates static-asset catalog artifacts for the Health & Mind Atlas:
 *  1. `src/lib/health/catalog/shippedManifest.json` (~20 KB, imported by Worker)
 *  2. `public/health-atlas/catalog/hub-index.json` (served via env.ASSETS at $0 Worker bundle cost)
 *
 * Run via: npm run health:index
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BATCHES_DIR = path.join(ROOT, "public", "health-atlas", "catalog", "batches");
const HUB_INDEX_PATH = path.join(ROOT, "public", "health-atlas", "catalog", "hub-index.json");
const MANIFEST_PATH = path.join(ROOT, "src", "lib", "health", "catalog", "shippedManifest.json");

const { BODY_ENTRIES_A } = await import(
  pathToFileURL(path.join(ROOT, "src", "lib", "health", "catalog", "bodyEntriesA.ts")).href
);
const { BODY_ENTRIES_B } = await import(
  pathToFileURL(path.join(ROOT, "src", "lib", "health", "catalog", "bodyEntriesB.ts")).href
);
const { MIND_ENTRIES } = await import(
  pathToFileURL(path.join(ROOT, "src", "lib", "health", "catalog", "mindEntries.ts")).href
);
const { toHubGuide } = await import(
  pathToFileURL(path.join(ROOT, "src", "lib", "health", "hubSearch.ts")).href
);
const { sectionMetaFor } = await import(
  pathToFileURL(path.join(ROOT, "src", "lib", "health", "taxonomy.ts")).href
);

const originals = [...BODY_ENTRIES_A, ...BODY_ENTRIES_B, ...MIND_ENTRIES];
const originalSlugs = originals.map((e) => e.slug);

const batchFiles = fs.existsSync(BATCHES_DIR)
  ? fs
      .readdirSync(BATCHES_DIR)
      .filter((f) => /^batch-\d{2}\.json$/.test(f))
      .sort((a, b) => a.localeCompare(b))
  : [];

const batches = [];
const slugToBatch = {};
const allEntries = [...originals];
const seenSlugs = new Set(originalSlugs);

for (const file of batchFiles) {
  const code = file.match(/^batch-(\d{2})\.json$/)?.[1];
  if (!code) continue;
  batches.push(code);
  const parsed = JSON.parse(fs.readFileSync(path.join(BATCHES_DIR, file), "utf8"));
  if (!Array.isArray(parsed)) {
    throw new Error(`Expected JSON array in ${file}`);
  }
  for (const entry of parsed) {
    if (!entry?.slug) throw new Error(`Missing slug in ${file}`);
    if (seenSlugs.has(entry.slug)) {
      throw new Error(`Duplicate flagship slug "${entry.slug}" in ${file}`);
    }
    seenSlugs.add(entry.slug);
    slugToBatch[entry.slug] = code;
    allEntries.push(entry);
  }
}

function buildAuditClips(entries) {
  const preferredOrder = [
    { slug: "lone-star-tick-alpha-gal-heartland-guide", deskLabel: "Tick & Alpha-Gal" },
    { slug: "mouth-taping-sleep-apnea-magnesium-audit", deskLabel: "Sleep Lab" },
    { slug: "seed-oils-inflammation-rct-audit", deskLabel: "Nutrition RCTs" },
    { slug: "burnout-allostatic-load-nervous-system-recovery", deskLabel: "Mind & Stress" },
    { slug: "high-stakes-confidence-executive-presence", deskLabel: "Confidence" },
  ];
  const clips = [];
  for (const item of preferredOrder) {
    if (clips.length >= 4) break;
    const entry = entries.find((e) => e.slug === item.slug);
    const vid = entry?.viralAudit?.sampledVideos?.[0];
    if (entry && vid) {
      clips.push({ video: vid, slug: entry.slug, deskLabel: item.deskLabel });
    }
  }
  for (const entry of entries) {
    if (clips.length >= 4) break;
    if (clips.some((c) => c.slug === entry.slug)) continue;
    const vid = entry?.viralAudit?.sampledVideos?.[0];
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

const guides = allEntries.map((e) => toHubGuide(e));
const totalRefs = allEntries.reduce((sum, e) => sum + (e.references?.length ?? 0), 0);
const metaBySlug = {};
for (const e of allEntries) {
  metaBySlug[e.slug] = {
    updatedAt: e.updatedAt,
    trendingBadge: e.trendingBadge,
    origin: e.origin,
    vlogsReviewed: e.viralAudit?.vlogsAndShortsReviewed ?? 0,
  };
}

const today = new Date().toISOString().slice(0, 10);

const manifest = {
  generatedAt: today,
  totalStatic: allEntries.length,
  batches,
  originalSlugs,
  slugToBatch,
};

const hubIndex = {
  generatedAt: today,
  totalStatic: allEntries.length,
  totalRefs,
  auditClips: buildAuditClips(allEntries),
  guides,
  metaBySlug,
};

fs.mkdirSync(path.dirname(MANIFEST_PATH), { recursive: true });
fs.mkdirSync(path.dirname(HUB_INDEX_PATH), { recursive: true });
fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + "\n", "utf8");
fs.writeFileSync(HUB_INDEX_PATH, JSON.stringify(hubIndex) + "\n", "utf8");

console.log(
  `Built Health Atlas catalog index: ${allEntries.length} guides (${originals.length} original + ${batches.length} batches)`,
);
console.log(
  `- ${path.relative(ROOT, MANIFEST_PATH)}: ${(fs.statSync(MANIFEST_PATH).size / 1024).toFixed(1)} KB`,
);
console.log(
  `- ${path.relative(ROOT, HUB_INDEX_PATH)}: ${(fs.statSync(HUB_INDEX_PATH).size / 1024).toFixed(1)} KB`,
);
