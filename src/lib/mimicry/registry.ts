import { readFile } from "node:fs/promises";
import path from "node:path";
import shippedManifestRaw from "./shippedManifest.json";
import { MIMICRY_MASTER_INVENTORY } from "./inventoryBlueprint";
import type { MimicryHubCard } from "./hubSearch";
import type { MimicryDossier, MimicryInventoryItem } from "./types";

interface MimicryShippedManifest {
  generatedAt: string;
  totalShipped: number;
  batches: string[];
  slugToBatch: Record<string, string>;
}

export interface MimicryHubCatalogIndex {
  generatedAt: string;
  totalShipped: number;
  totalInventory: number;
  totalWeaknessesAudited: number;
  totalReviewsSampled: number;
  totalSolutionsMapped: number;
  totalSourcesVerified: number;
  cards: MimicryHubCard[];
}

interface AssetsBindingLike {
  fetch(input: RequestInfo | URL): Promise<Response>;
}

const MANIFEST = shippedManifestRaw as unknown as MimicryShippedManifest;
const SHIPPED_SLUGS = new Set<string>(Object.keys(MANIFEST.slugToBatch));

export const SHIPPED_MIMICRY_COUNT: number = MANIFEST.totalShipped;

export function hasStaticMimicrySlug(slug: string): boolean {
  return SHIPPED_SLUGS.has(slug.trim().toLowerCase());
}

export function getMasterInventoryWithStatus(): (MimicryInventoryItem & {
  status: "teardown-live" | "queued-inventory";
})[] {
  return MIMICRY_MASTER_INVENTORY.map((item) => ({
    ...item,
    status: SHIPPED_SLUGS.has(item.slug) ? "teardown-live" : "queued-inventory",
  }));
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

async function readStaticMimicryJson<T>(relativeAssetPath: string): Promise<T | null> {
  const cleanRel = relativeAssetPath.replace(/^\/+/, "");
  const assets =
    assetsBindingFromGlobalScope() ?? (await assetsBindingFromOpenNext());
  if (assets) {
    try {
      const res = await assets.fetch(new Request(`https://assets.local/${cleanRel}`));
      if (res.ok) return (await res.json()) as T;
    } catch {
      // fall through to local disk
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

let cachedHub: MimicryHubCatalogIndex | null = null;
let hubPromise: Promise<MimicryHubCatalogIndex> | null = null;

export async function loadMimicryHubIndex(): Promise<MimicryHubCatalogIndex> {
  if (cachedHub) return cachedHub;
  if (!hubPromise) {
    hubPromise = readStaticMimicryJson<MimicryHubCatalogIndex>(
      "mimicry/catalog/hub-index.json",
    )
      .then((loaded) => {
        if (loaded && Array.isArray(loaded.cards)) {
          cachedHub = loaded;
          return loaded;
        }
        return {
          generatedAt: MANIFEST.generatedAt,
          totalShipped: 0,
          totalInventory: MIMICRY_MASTER_INVENTORY.length,
          totalWeaknessesAudited: 0,
          totalReviewsSampled: 0,
          totalSolutionsMapped: 0,
          totalSourcesVerified: 0,
          cards: [],
        };
      })
      .finally(() => {
        hubPromise = null;
      });
  }
  return hubPromise;
}

const MAX_CACHED_BATCHES = 6;
const batchCache = new Map<string, Map<string, MimicryDossier>>();

async function loadBatchMap(batchCode: string): Promise<Map<string, MimicryDossier> | null> {
  const hit = batchCache.get(batchCode);
  if (hit) {
    batchCache.delete(batchCode);
    batchCache.set(batchCode, hit);
    return hit;
  }
  const arr = await readStaticMimicryJson<MimicryDossier[]>(
    `mimicry/catalog/batches/batch-${batchCode}.json`,
  );
  if (!Array.isArray(arr)) return null;
  const map = new Map<string, MimicryDossier>();
  for (const d of arr) {
    if (d?.slug) map.set(d.slug, d);
  }
  if (batchCache.size >= MAX_CACHED_BATCHES) {
    const oldest = batchCache.keys().next().value;
    if (oldest !== undefined) batchCache.delete(oldest);
  }
  batchCache.set(batchCode, map);
  return map;
}

export async function loadMimicryDossierBySlug(
  slug: string,
): Promise<MimicryDossier | undefined> {
  const normalized = slug.trim().toLowerCase();
  const batchCode = MANIFEST.slugToBatch[normalized];
  if (!batchCode) return undefined;
  const map = await loadBatchMap(batchCode);
  return map?.get(normalized);
}
