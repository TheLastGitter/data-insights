import fs from "node:fs";
import path from "node:path";
import { BODY_ENTRIES_A } from "./bodyEntriesA";
import { BODY_ENTRIES_B } from "./bodyEntriesB";
import { MIND_ENTRIES } from "./mindEntries";
import type { HealthAtlasEntry } from "../types";

/**
 * Node-only synchronous loader for tests, reference verification, and build scripts.
 * Never import this module from App Router routes or Workers handlers so batch JSONs
 * stay 100% outside the Cloudflare Worker JS bundle (served via `env.ASSETS` instead).
 */
export function loadAllStaticFlagshipEntriesSync(rootDir = process.cwd()): HealthAtlasEntry[] {
  const originals: HealthAtlasEntry[] = [
    ...BODY_ENTRIES_A,
    ...BODY_ENTRIES_B,
    ...MIND_ENTRIES,
  ];
  const batchesDir = path.join(rootDir, "public", "health-atlas", "catalog", "batches");
  if (!fs.existsSync(batchesDir)) return originals;

  const files = fs
    .readdirSync(batchesDir)
    .filter((f) => /^batch-\d{2}\.json$/.test(f))
    .sort((a, b) => a.localeCompare(b));

  const out: HealthAtlasEntry[] = [...originals];
  for (const file of files) {
    const parsed = JSON.parse(
      fs.readFileSync(path.join(batchesDir, file), "utf8"),
    ) as HealthAtlasEntry[];
    if (Array.isArray(parsed)) {
      out.push(...parsed);
    }
  }
  return out;
}
