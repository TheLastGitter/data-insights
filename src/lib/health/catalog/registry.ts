import { readFile } from "node:fs/promises";
import path from "node:path";
import { BODY_ENTRIES_A } from "./bodyEntriesA";
import { BODY_ENTRIES_B } from "./bodyEntriesB";
import { MIND_ENTRIES } from "./mindEntries";
import shippedManifestRaw from "./shippedManifest.json";
import { toHubGuide, type HubGuide } from "../hubSearch";
import { sectionMetaFor } from "../taxonomy";
import {
  MASTER_HEALTH_TOPIC_BLUEPRINTS,
  interleaveTopicsBySubTopic,
} from "../topicBlueprint800";
import type {
  HealthAtlasEntry,
  QueuedHealthTopic,
  SampledYoutubeVideo,
} from "../types";

export {
  computeTruthScorecard,
  searchHealthDictionary,
  type HealthSearchHit,
  type TruthScorecardCounts,
} from "../search";

interface ShippedManifest {
  generatedAt: string;
  totalStatic: number;
  batches: string[];
  originalSlugs: string[];
  slugToBatch: Record<string, string>;
}

export interface HealthCatalogAuditClip {
  video: SampledYoutubeVideo;
  slug: string;
  deskLabel: string;
}

export interface HealthCatalogSlugMeta {
  updatedAt: string;
  trendingBadge: string;
  origin: HealthAtlasEntry["origin"];
  vlogsReviewed: number;
}

export interface HealthHubCatalogIndex {
  generatedAt: string;
  totalStatic: number;
  totalRefs: number;
  auditClips: HealthCatalogAuditClip[];
  guides: HubGuide[];
  metaBySlug: Record<string, HealthCatalogSlugMeta>;
}

export interface MergedHealthHub {
  guides: HubGuide[];
  totalRefs: number;
  auditClips: HealthCatalogAuditClip[];
  metaBySlug: Record<string, HealthCatalogSlugMeta>;
}

interface AssetsBindingLike {
  fetch(input: RequestInfo | URL): Promise<Response>;
}

const SHIPPED_MANIFEST = shippedManifestRaw as unknown as ShippedManifest;

export const ORIGINAL_HEALTH_ENTRIES: readonly HealthAtlasEntry[] = [
  ...BODY_ENTRIES_A,
  ...BODY_ENTRIES_B,
  ...MIND_ENTRIES,
];

const ORIGINAL_BY_SLUG = new Map<string, HealthAtlasEntry>(
  ORIGINAL_HEALTH_ENTRIES.map((e) => [e.slug, e]),
);

const FLAGSHIP_SLUG_SET = new Set<string>([
  ...SHIPPED_MANIFEST.originalSlugs,
  ...Object.keys(SHIPPED_MANIFEST.slugToBatch),
]);

export const SHIPPED_STATIC_HEALTH_COUNT: number = SHIPPED_MANIFEST.totalStatic;

/**
 * 800+ prioritized holistic dictionary topics spanning all 16 sub-topics across
 * Body & Mind, excluding slugs already shipped in static flagship batches.
 */
export const UPCOMING_HEALTH_TOPICS: readonly QueuedHealthTopic[] =
  interleaveTopicsBySubTopic(
    MASTER_HEALTH_TOPIC_BLUEPRINTS.filter((t) => !FLAGSHIP_SLUG_SET.has(t.slug)),
  );

export function hasStaticHealthSlug(slug: string): boolean {
  return FLAGSHIP_SLUG_SET.has(slug.trim().toLowerCase());
}

function assetsBindingFromGlobalScope(): AssetsBindingLike | null {
  try {
    const ctx = (
      globalThis as Record<symbol, { env?: Record<string, unknown> } | undefined>
    )[Symbol.for("__cloudflare-context__")];
    const binding = ctx?.env?.ASSETS as { fetch?: unknown } | undefined;
    return binding && typeof binding.fetch === "function"
      ? (binding as AssetsBindingLike)
      : null;
  } catch {
    return null;
  }
}

async function assetsBindingFromOpenNext(): Promise<AssetsBindingLike | null> {
  try {
    const specifier = "@opennextjs/cloudflare";
    const mod = (await import(/* webpackIgnore: true */ specifier)) as {
      getCloudflareContext?: () => { env?: Record<string, unknown> };
    };
    const binding = mod.getCloudflareContext?.().env?.ASSETS as
      | { fetch?: unknown }
      | undefined;
    return binding && typeof binding.fetch === "function"
      ? (binding as AssetsBindingLike)
      : null;
  } catch {
    return null;
  }
}

async function readStaticCatalogJson<T>(relativeAssetPath: string): Promise<T | null> {
  const cleanRel = relativeAssetPath.replace(/^\/+/, "");
  const assets =
    assetsBindingFromGlobalScope() ?? (await assetsBindingFromOpenNext());
  if (assets) {
    try {
      const res = await assets.fetch(new Request(`https://assets.local/${cleanRel}`));
      if (res.ok) {
        return (await res.json()) as T;
      }
    } catch {
      // Fall through to filesystem fallback when running locally
    }
  }
  try {
    const diskPath = path.join(process.cwd(), "public", ...cleanRel.split("/"));
    const raw = await readFile(diskPath, "utf8");
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

let cachedHubIndex: HealthHubCatalogIndex | null = null;
let hubIndexPromise: Promise<HealthHubCatalogIndex> | null = null;

function buildOriginalsFallbackIndex(): HealthHubCatalogIndex {
  const guides = ORIGINAL_HEALTH_ENTRIES.map(toHubGuide);
  const totalRefs = ORIGINAL_HEALTH_ENTRIES.reduce((s, e) => s + e.references.length, 0);
  const metaBySlug: Record<string, HealthCatalogSlugMeta> = {};
  const auditClips: HealthCatalogAuditClip[] = [];
  for (const e of ORIGINAL_HEALTH_ENTRIES) {
    metaBySlug[e.slug] = {
      updatedAt: e.updatedAt,
      trendingBadge: e.trendingBadge,
      origin: e.origin,
      vlogsReviewed: e.viralAudit.vlogsAndShortsReviewed,
    };
    if (auditClips.length < 4 && e.viralAudit.sampledVideos[0]) {
      auditClips.push({
        video: e.viralAudit.sampledVideos[0],
        slug: e.slug,
        deskLabel: sectionMetaFor(e.sectionId).shortLabel,
      });
    }
  }
  return {
    generatedAt: SHIPPED_MANIFEST.generatedAt,
    totalStatic: ORIGINAL_HEALTH_ENTRIES.length,
    totalRefs,
    auditClips,
    guides,
    metaBySlug,
  };
}

/**
 * Loads the precomputed slim Hub catalog (`public/health-atlas/catalog/hub-index.json`)
 * once per Worker isolate via `env.ASSETS` (or local `public/` in Node). Keeps all batch
 * JSON payloads 100% outside the Cloudflare Worker JS bundle.
 */
export async function loadStaticHubIndex(): Promise<HealthHubCatalogIndex> {
  if (cachedHubIndex) return cachedHubIndex;
  if (!hubIndexPromise) {
    hubIndexPromise = readStaticCatalogJson<HealthHubCatalogIndex>(
      "health-atlas/catalog/hub-index.json",
    )
      .then((loaded) => {
        const resolved = loaded && Array.isArray(loaded.guides) ? loaded : buildOriginalsFallbackIndex();
        if (loaded && Array.isArray(loaded.guides)) {
          cachedHubIndex = resolved;
        }
        return resolved;
      })
      .finally(() => {
        hubIndexPromise = null;
      });
  }
  return hubIndexPromise;
}

export async function loadMergedHealthHub(
  dynamicEntries: readonly HealthAtlasEntry[] = [],
): Promise<MergedHealthHub> {
  const base = await loadStaticHubIndex();
  if (dynamicEntries.length === 0) {
    return {
      guides: base.guides,
      totalRefs: base.totalRefs,
      auditClips: base.auditClips,
      metaBySlug: base.metaBySlug,
    };
  }

  const seen = new Set(base.guides.map((g) => g.slug));
  const guides: HubGuide[] = [...base.guides];
  const metaBySlug: Record<string, HealthCatalogSlugMeta> = { ...base.metaBySlug };
  let totalRefs = base.totalRefs;
  const auditClips: HealthCatalogAuditClip[] = [...base.auditClips];

  for (const d of dynamicEntries) {
    if (seen.has(d.slug)) continue;
    seen.add(d.slug);
    guides.push(toHubGuide(d));
    totalRefs += d.references.length;
    metaBySlug[d.slug] = {
      updatedAt: d.updatedAt,
      trendingBadge: d.trendingBadge,
      origin: d.origin,
      vlogsReviewed: d.viralAudit.vlogsAndShortsReviewed,
    };
    if (auditClips.length < 4 && d.viralAudit.sampledVideos[0]) {
      auditClips.push({
        video: d.viralAudit.sampledVideos[0],
        slug: d.slug,
        deskLabel: sectionMetaFor(d.sectionId).shortLabel,
      });
    }
  }

  return { guides, totalRefs, auditClips, metaBySlug };
}

const MAX_CACHED_BATCHES = 8;
const batchCache = new Map<string, Map<string, HealthAtlasEntry>>();

async function loadBatchMap(batchCode: string): Promise<Map<string, HealthAtlasEntry> | null> {
  const hit = batchCache.get(batchCode);
  if (hit) {
    // Refresh LRU order
    batchCache.delete(batchCode);
    batchCache.set(batchCode, hit);
    return hit;
  }

  const arr = await readStaticCatalogJson<HealthAtlasEntry[]>(
    `health-atlas/catalog/batches/batch-${batchCode}.json`,
  );
  if (!Array.isArray(arr)) return null;

  const map = new Map<string, HealthAtlasEntry>();
  for (const entry of arr) {
    if (entry?.slug) map.set(entry.slug, entry);
  }
  if (batchCache.size >= MAX_CACHED_BATCHES) {
    const oldestKey = batchCache.keys().next().value;
    if (oldestKey !== undefined) batchCache.delete(oldestKey);
  }
  batchCache.set(batchCode, map);
  return map;
}

/**
 * Loads a single full HealthAtlasEntry by slug, reading only the single batch JSON
 * containing that slug from Cloudflare Static Assets (`env.ASSETS`) or local disk.
 */
export async function loadHealthEntryBySlug(
  slug: string,
  dynamicEntries: readonly HealthAtlasEntry[] = [],
): Promise<HealthAtlasEntry | undefined> {
  const normalized = slug.trim().toLowerCase();
  const original = ORIGINAL_BY_SLUG.get(normalized);
  if (original) return original;

  const batchCode = SHIPPED_MANIFEST.slugToBatch[normalized];
  if (batchCode) {
    const map = await loadBatchMap(batchCode);
    const hit = map?.get(normalized);
    if (hit) return hit;
  }

  return dynamicEntries.find((e) => e.slug === normalized);
}
