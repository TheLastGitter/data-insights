import fs from "node:fs";
import path from "node:path";
import type { MimicryDossier } from "./types";

/**
 * Node-only synchronous loader for tests, source verification, and build scripts.
 * Never import from App Router routes so batch JSONs stay 100% outside the Worker JS bundle.
 */
export function loadAllStaticMimicryDossiersSync(rootDir = process.cwd()): MimicryDossier[] {
  const batchesDir = path.join(rootDir, "public", "mimicry", "catalog", "batches");
  if (!fs.existsSync(batchesDir)) return [];
  const files = fs
    .readdirSync(batchesDir)
    .filter((f) => /^batch-\d{2}\.json$/.test(f))
    .sort((a, b) => a.localeCompare(b));

  const out: MimicryDossier[] = [];
  for (const file of files) {
    const parsed = JSON.parse(
      fs.readFileSync(path.join(batchesDir, file), "utf8"),
    ) as MimicryDossier[];
    if (Array.isArray(parsed)) out.push(...parsed);
  }
  return out;
}
