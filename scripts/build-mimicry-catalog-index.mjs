#!/usr/bin/env node
/**
 * Generates static-asset catalog artifacts for the Mimicry App Intelligence section:
 *  1. `src/lib/mimicry/shippedManifest.json` (tiny manifest imported by Worker)
 *  2. `public/mimicry/catalog/hub-index.json` (served via env.ASSETS at $0 Worker bundle cost)
 *
 * Run via: npm run mimicry:index
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BATCHES_DIR = path.join(ROOT, "public", "mimicry", "catalog", "batches");
const HUB_INDEX_PATH = path.join(ROOT, "public", "mimicry", "catalog", "hub-index.json");
const MANIFEST_PATH = path.join(ROOT, "src", "lib", "mimicry", "shippedManifest.json");

const { MIMICRY_MASTER_INVENTORY } = await import(
  pathToFileURL(path.join(ROOT, "src", "lib", "mimicry", "inventoryBlueprint.ts")).href
);
const { toMimicryHubCard } = await import(
  pathToFileURL(path.join(ROOT, "src", "lib", "mimicry", "hubSearch.ts")).href
);

const batchFiles = fs.existsSync(BATCHES_DIR)
  ? fs
      .readdirSync(BATCHES_DIR)
      .filter((f) => /^batch-\d{2}\.json$/.test(f))
      .sort((a, b) => a.localeCompare(b))
  : [];

const batches = [];
const slugToBatch = {};
const allDossiers = [];
const seenSlugs = new Set();

for (const file of batchFiles) {
  const code = file.match(/^batch-(\d{2})\.json$/)?.[1];
  if (!code) continue;
  batches.push(code);
  const parsed = JSON.parse(fs.readFileSync(path.join(BATCHES_DIR, file), "utf8"));
  if (!Array.isArray(parsed)) {
    throw new Error(`Expected JSON array in ${file}`);
  }
  for (const dossier of parsed) {
    if (!dossier?.slug) throw new Error(`Missing slug in ${file}`);
    if (seenSlugs.has(dossier.slug)) {
      throw new Error(`Duplicate mimicry slug "${dossier.slug}" in ${file}`);
    }
    seenSlugs.add(dossier.slug);
    slugToBatch[dossier.slug] = code;
    allDossiers.push(dossier);
  }
}

const cards = allDossiers.map((d) => toMimicryHubCard(d));
const totalWeaknessesAudited = allDossiers.reduce(
  (sum, d) => sum + (d.weaknesses?.length ?? 0),
  0,
);
const totalReviewsSampled = allDossiers.reduce(
  (sum, d) => sum + (d.storeTelemetry?.sampledReviewsCount ?? 0),
  0,
);
const totalSolutionsMapped = allDossiers.reduce(
  (sum, d) => sum + (d.challenger?.solutions?.length ?? 0),
  0,
);
const totalSourcesVerified = allDossiers.reduce(
  (sum, d) => sum + (d.sources?.length ?? 0),
  0,
);

const today = new Date().toISOString().slice(0, 10);

const manifest = {
  generatedAt: today,
  totalShipped: allDossiers.length,
  batches,
  slugToBatch,
};

const hubIndex = {
  generatedAt: today,
  totalShipped: allDossiers.length,
  totalInventory: MIMICRY_MASTER_INVENTORY.length,
  totalWeaknessesAudited,
  totalReviewsSampled,
  totalSolutionsMapped,
  totalSourcesVerified,
  cards,
};

fs.mkdirSync(path.dirname(MANIFEST_PATH), { recursive: true });
fs.mkdirSync(path.dirname(HUB_INDEX_PATH), { recursive: true });
fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + "\n", "utf8");
fs.writeFileSync(HUB_INDEX_PATH, JSON.stringify(hubIndex) + "\n", "utf8");

console.log(
  `Built Mimicry catalog index: ${allDossiers.length} teardowns across ${batches.length} batch(es) | ${MIMICRY_MASTER_INVENTORY.length} master inventory apps`,
);
console.log(
  `- ${path.relative(ROOT, MANIFEST_PATH)}: ${(fs.statSync(MANIFEST_PATH).size / 1024).toFixed(1)} KB`,
);
console.log(
  `- ${path.relative(ROOT, HUB_INDEX_PATH)}: ${(fs.statSync(HUB_INDEX_PATH).size / 1024).toFixed(1)} KB`,
);
