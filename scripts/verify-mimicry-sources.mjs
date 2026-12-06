#!/usr/bin/env node
/**
 * Verifies every external source URL on every Mimicry app teardown dossier.
 *
 *   npm run mimicry:verify-sources           -> verify, write lockfile, print report
 *   npx tsx scripts/verify-mimicry-sources.mjs --report -> report only
 *
 * Checks (network required):
 *  - apps.apple.com/.../id<ID>     Apple iTunes Lookup API verification (exact trackId exists)
 *  - play.google.com/store/apps... Live HTTP GET check (verifies app listing resolves 200)
 *  - All other HTTPS URLs          Live HTTP HEAD/GET check; bot-blocked domains verify via Wayback snapshot
 *
 * Output: src/lib/mimicry/sources-verified.json (enforced in src/lib/mimicry.test.ts).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOCK = path.join(ROOT, "src", "lib", "mimicry", "sources-verified.json");
const REPORT_ONLY = process.argv.includes("--report");
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";

const { loadAllStaticMimicryDossiersSync } = await import(
  pathToFileURL(path.join(ROOT, "src", "lib", "mimicry", "diskLoader.ts")).href
);
const DOSSIERS = loadAllStaticMimicryDossiersSync(ROOT);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const refs = new Map(); // url -> { title, slugs:Set }
for (const d of DOSSIERS) {
  for (const s of d.sources || []) {
    if (!refs.has(s.url)) refs.set(s.url, { title: s.title, slugs: new Set() });
    refs.get(s.url).slugs.add(d.slug);
  }
}
console.log(`dossiers: ${DOSSIERS.length} | unique source URLs: ${refs.size}`);

const result = {};

async function checkItunes(appId) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(`https://itunes.apple.com/lookup?id=${appId}&country=us`, {
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(15000),
      });
      if (!r.ok) {
        await sleep(500);
        continue;
      }
      const j = await r.json();
      const hit = j?.results?.[0];
      if (hit?.trackId) {
        return {
          status: "verified",
          method: "itunes-lookup",
          matchedTitle: hit.trackName,
          rating: hit.averageUserRating ? +hit.averageUserRating.toFixed(2) : undefined,
        };
      }
      return { status: "not-found", method: "itunes-lookup" };
    } catch {
      await sleep(700);
    }
  }
  return { status: "unverifiable", method: "itunes-lookup" };
}

async function checkHttp(url) {
  const h = {
    "User-Agent": UA,
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
  };
  try {
    let r = await fetch(url, {
      method: "HEAD",
      headers: h,
      redirect: "follow",
      signal: AbortSignal.timeout(12000),
    });
    if (r.status >= 400 || r.status === 405) {
      r = await fetch(url, {
        method: "GET",
        headers: h,
        redirect: "follow",
        signal: AbortSignal.timeout(15000),
      });
    }
    return r.status;
  } catch {
    return 0;
  }
}

async function checkWayback(url) {
  try {
    const r = await fetch(
      `https://archive.org/wayback/available?url=${encodeURIComponent(url)}`,
      { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(15000) },
    );
    if (!r.ok) return null;
    const j = await r.json();
    const snap = j?.archived_snapshots?.closest;
    return snap && snap.available && String(snap.status).startsWith("2")
      ? snap.url
      : null;
  } catch {
    return null;
  }
}

const queue = [...refs.keys()];

async function worker() {
  while (queue.length) {
    const url = queue.shift();
    const appleMatch = url.match(/apps\.apple\.com\/[^/]+\/app\/(?:[^/]+\/)?id(\d+)/i);
    if (appleMatch) {
      result[url] = await checkItunes(appleMatch[1]);
      continue;
    }

    const st = await checkHttp(url);
    if (st >= 200 && st < 400) {
      result[url] = { status: "verified", method: "http", http: st };
      continue;
    }
    if (st === 404 || st === 410) {
      result[url] = { status: "dead", method: "http", http: st };
      continue;
    }
    const wb = await checkWayback(url);
    if (wb) {
      result[url] = { status: "archived", method: "wayback", http: st, archived: wb };
    } else {
      result[url] = { status: "unverifiable", method: "http", http: st };
    }
  }
}

await Promise.all(Array.from({ length: 8 }, worker));

const counts = {};
for (const v of Object.values(result)) counts[v.status] = (counts[v.status] || 0) + 1;
const failing = Object.entries(result).filter(([, v]) =>
  ["not-found", "dead", "unverifiable"].includes(v.status),
);
const failingByDossier = {};
for (const [url] of failing) {
  for (const slug of refs.get(url).slugs) (failingByDossier[slug] ||= []).push(url);
}

console.log("status counts:", counts);
console.log(
  `failing sources: ${failing.length} | dossiers affected: ${Object.keys(failingByDossier).length}`,
);

const lock = {
  generatedAt: new Date().toISOString().slice(0, 10),
  counts,
  refs: Object.fromEntries(Object.entries(result).sort(([a], [b]) => a.localeCompare(b))),
};

if (!REPORT_ONLY) {
  fs.writeFileSync(LOCK, JSON.stringify(lock, null, 1) + "\n", "utf8");
  console.log("wrote", LOCK);
}

fs.writeFileSync(
  path.join(ROOT, ".verify-mimicry-last.json"),
  JSON.stringify(
    {
      counts,
      failing: failing.map(([url, v]) => ({
        url,
        ...v,
        slugs: [...refs.get(url).slugs],
        claimed: refs.get(url).title,
      })),
      failingByDossier,
    },
    null,
    1,
  ),
);

process.exit(failing.length ? 2 : 0);
