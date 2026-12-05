#!/usr/bin/env node
/**
 * Verifies every reference on every Health & Mind Atlas guide against primary registries.
 *
 *   npx tsx scripts/verify-health-references.mjs            -> verify, write lock file, print report
 *   npx tsx scripts/verify-health-references.mjs --report   -> verify and print only (no write)
 *
 * Checks (network required):
 *  - pubmed.ncbi.nlm.nih.gov/<PMID>        NCBI esummary: ID must exist and title must match the claimed title
 *  - pmc.ncbi.nlm.nih.gov/articles/PMC<id> NCBI esummary (db=pmc): same title check
 *  - doi.org/<DOI>                         Crossref: DOI must exist and title must match
 *  - everything else                       HTTP status; sites that block bots fall back to a Wayback snapshot check
 *
 * Output: src/lib/health/references-verified.json  (consumed by an offline unit test).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOCK = path.join(ROOT, "src", "lib", "health", "references-verified.json");
const REPORT_ONLY = process.argv.includes("--report");
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const MAILTO = "contact@navigatorslab.com";

const { loadAllStaticFlagshipEntriesSync } = await import(
  pathToFileURL(path.join(ROOT, "src", "lib", "health", "catalog", "diskLoader.ts")).href
);
const FLAGSHIP_HEALTH_ENTRIES = loadAllStaticFlagshipEntriesSync(ROOT);

const STOP = new Set("the and of in for on with from into than that this study trial effect effects among versus after before using use between during review systematic meta analysis".split(" "));
const toks = (s) => new Set((s || "").toLowerCase().replace(/<[^>]+>/g, " ").replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length >= 4 && !STOP.has(w)));
const overlap = (a, b) => { let i = 0; for (const x of a) if (b.has(x)) i++; return i / Math.max(1, Math.min(a.size, b.size)); };
const TITLE_OK = 0.34;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const getJson = async (u, headers = {}) => {
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(u, { headers, signal: AbortSignal.timeout(25000) }); if (r.status === 404) return { __404: true }; return await r.json(); } catch { await sleep(1200); }
  }
  return null;
};

const refs = new Map(); // url -> { title, slugs:Set }
for (const e of FLAGSHIP_HEALTH_ENTRIES) for (const r of e.references) {
  if (!refs.has(r.url)) refs.set(r.url, { title: r.title, slugs: new Set() });
  refs.get(r.url).slugs.add(e.slug);
}
console.log(`guides: ${FLAGSHIP_HEALTH_ENTRIES.length} | unique reference URLs: ${refs.size}`);

const result = {};
const pubmedIds = new Map(), pmcIds = new Map(), dois = new Map(), others = [];
for (const [url, meta] of refs) {
  let m;
  if ((m = url.match(/pubmed\.ncbi\.nlm\.nih\.gov\/(\d+)/))) pubmedIds.set(url, m[1]);
  else if ((m = url.match(/(?:pmc\.ncbi\.nlm\.nih\.gov\/articles|ncbi\.nlm\.nih\.gov\/pmc\/articles)\/PMC(\d+)/i))) pmcIds.set(url, m[1]);
  else if ((m = url.match(/^https?:\/\/(?:dx\.)?doi\.org\/(10\.\S+)$/i))) dois.set(url, decodeURIComponent(m[1]));
  else others.push(url);
}

async function esummary(db, idList) {
  const out = {};
  for (let i = 0; i < idList.length; i += 100) {
    const chunk = idList.slice(i, i + 100);
    const j = await getJson(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=${db}&retmode=json&id=${chunk.join(",")}`);
    for (const id of chunk) out[id] = j?.result?.[id] ?? null;
    await sleep(400);
  }
  return out;
}

// PubMed
const pm = await esummary("pubmed", [...new Set(pubmedIds.values())]);
for (const [url, id] of pubmedIds) {
  const s = pm[id];
  if (!s || s.error || !s.title) { result[url] = { status: "not-found", method: "pubmed" }; continue; }
  const sc = overlap(toks(refs.get(url).title), toks(s.title));
  result[url] = sc >= TITLE_OK ? { status: "verified", method: "pubmed", score: +sc.toFixed(2), matchedTitle: s.title, year: (s.pubdate || "").slice(0, 4), journal: s.source } : { status: "wrong-title", method: "pubmed", matchedTitle: s.title, score: +sc.toFixed(2), year: (s.pubdate || "").slice(0, 4), journal: s.source };
}
// PMC
const pc = await esummary("pmc", [...new Set(pmcIds.values())]);
for (const [url, id] of pmcIds) {
  const s = pc[id];
  if (!s || s.error || !s.title) { result[url] = { status: "not-found", method: "pmc" }; continue; }
  const sc = overlap(toks(refs.get(url).title), toks(s.title));
  result[url] = sc >= TITLE_OK ? { status: "verified", method: "pmc", score: +sc.toFixed(2), matchedTitle: s.title, year: (s.pubdate || "").slice(0, 4), journal: s.source } : { status: "wrong-title", method: "pmc", matchedTitle: s.title, score: +sc.toFixed(2), year: (s.pubdate || "").slice(0, 4), journal: s.source };
}
// DOI via Crossref
for (const [url, doi] of dois) {
  const j = await getJson(`https://api.crossref.org/works/${encodeURIComponent(doi)}?mailto=${MAILTO}`);
  await sleep(150);
  const title = j?.message?.title?.[0];
  if (!j || j.__404 || !title) {
    // Not in Crossref (could be DataCite etc.): fall back to doi.org resolution
    let ok = false;
    try { const r = await fetch(url, { method: "GET", redirect: "follow", headers: { "User-Agent": UA }, signal: AbortSignal.timeout(15000) }); ok = r.status >= 200 && r.status < 400; } catch {}
    result[url] = ok ? { status: "verified", method: "doi-resolve" } : { status: "not-found", method: "doi" };
    continue;
  }
  const sc = overlap(toks(refs.get(url).title), toks(title));
  const cy = j?.message?.issued?.["date-parts"]?.[0]?.[0];
  const cj = j?.message?.["container-title"]?.[0];
  result[url] = sc >= TITLE_OK ? { status: "verified", method: "crossref", score: +sc.toFixed(2), matchedTitle: title, year: cy ? String(cy) : undefined, journal: cj } : { status: "wrong-title", method: "crossref", matchedTitle: title, score: +sc.toFixed(2), year: cy ? String(cy) : undefined, journal: cj };
}
// Others
async function http(url) {
  const h = { "User-Agent": UA, Accept: "text/html,application/pdf,*/*" };
  try {
    let r = await fetch(url, { method: "HEAD", headers: h, redirect: "follow", signal: AbortSignal.timeout(12000) });
    if (r.status >= 400) r = await fetch(url, { method: "GET", headers: h, redirect: "follow", signal: AbortSignal.timeout(15000) });
    return r.status;
  } catch { return 0; }
}
async function wayback(url) {
  const j = await getJson(`https://archive.org/wayback/available?url=${encodeURIComponent(url)}`);
  const snap = j?.archived_snapshots?.closest;
  return snap && snap.available && String(snap.status).startsWith("2") ? snap.url : null;
}
const queue = [...others];
async function worker() {
  while (queue.length) {
    const url = queue.shift();
    const st = await http(url);
    if (st >= 200 && st < 400) { result[url] = { status: "verified", method: "http", http: st }; continue; }
    if (st === 404 || st === 410) {
      const wb = await wayback(url);
      result[url] = wb ? { status: "dead", method: "http", http: st, archived: wb } : { status: "dead", method: "http", http: st };
      continue;
    }
    const wb = await wayback(url);
    if (!wb && (st === 403 || st === 412 || st === 500 || st === 0)) {
      // Publisher blocks bots: confirm the paper exists by title search in Crossref.
      const cj = await getJson(`https://api.crossref.org/works?query.bibliographic=${encodeURIComponent(refs.get(url).title)}&rows=3&mailto=${MAILTO}`);
      const hit = (cj?.message?.items || []).map((it) => ({ t: it.title?.[0] || "", sc: overlap(toks(refs.get(url).title), toks(it.title?.[0] || "")) })).sort((a, b) => b.sc - a.sc)[0];
      if (hit && hit.sc >= 0.6) { result[url] = { status: "verified", method: "crossref-search", http: st, score: +hit.sc.toFixed(2), matchedTitle: hit.t }; continue; }
    }
    result[url] = wb ? { status: "archived", method: "wayback", http: st, archived: wb } : { status: "unverifiable", method: "http", http: st };
  }
}
await Promise.all(Array.from({ length: 8 }, worker));

const counts = {};
for (const v of Object.values(result)) counts[v.status] = (counts[v.status] || 0) + 1;
const failing = Object.entries(result).filter(([, v]) => ["not-found", "wrong-title", "dead", "unverifiable"].includes(v.status));
const failingByGuide = {};
for (const [url] of failing) for (const slug of refs.get(url).slugs) (failingByGuide[slug] ||= []).push(url);
console.log("status counts:", counts);
console.log(`failing refs: ${failing.length} | guides affected: ${Object.keys(failingByGuide).length}`);

const lock = { generatedAt: new Date().toISOString().slice(0, 10), counts, refs: Object.fromEntries(Object.entries(result).sort(([a], [b]) => a.localeCompare(b))) };
if (!REPORT_ONLY) {
  fs.writeFileSync(LOCK, JSON.stringify(lock, null, 1) + "\n", "utf8");
  console.log("wrote", LOCK);
}
fs.writeFileSync(process.env.VERIFY_REFS_REPORT || path.join(ROOT, ".verify-refs-last.json"), JSON.stringify({ counts, failing: failing.map(([url, v]) => ({ url, ...v, slugs: [...refs.get(url).slugs], claimed: refs.get(url).title })), failingByGuide, results: result }, null, 1));
process.exit(failing.length ? 2 : 0);
