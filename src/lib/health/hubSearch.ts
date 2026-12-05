import { computeTruthScorecard, type TruthScorecardCounts } from "./search";
import type {
  HealthAtlasEntry,
  HealthSectionId,
  HealthSubTopicId,
  HealthWing,
} from "./types";
import { inferSubTopicForEntry } from "./taxonomy";

/**
 * Minimal card projection sent to the /health browser bundle.
 *
 * The full `HealthAtlasEntry` (claims, protocols, references, long prose) is ~6 KB per guide, which
 * made the hub ship ~2 MB of framework data for 340 guides. A card only needs what it displays plus
 * a compact search haystack, so this keeps each guide to roughly 1.5 KB.
 */
export interface HubGuide {
  slug: string;
  title: string;
  /** consumerHeadline || title */
  headline: string;
  subtitle: string;
  sectionId: HealthSectionId;
  subTopic: HealthSubTopicId;
  wing: HealthWing;
  readMinutes: number;
  /** heroScaleBadge || "<n> min read" */
  badge: string;
  /** Hero (or first gallery) image URL */
  hero: string | null;
  heroAlt: string;
  keywords: string[];
  /** Same shape as the guide-page scorecard so cards render identically. */
  verdicts: TruthScorecardCounts;
  refs: number;
  visuals: number;
  moreLikely: string;
  redFlag: string;
  /** Lower-cased, de-duplicated vocabulary from claims, likelihood bands and triggers (search only). */
  haystack: string;
}

const HAYSTACK_STOP = new Set(
  "that this with from have been will their they them what when your about which would there these those than then also into more most such only over very much many some each other like just does doing being were was are for the and not but can may might could should".split(
    " ",
  ),
);
const HAYSTACK_MAX_TOKENS = 45;

function buildHaystack(entry: HealthAtlasEntry): string {
  const covered = new Set(
    `${entry.title} ${entry.subtitle} ${entry.symptomKeywords.join(" ")}`
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/\s+/),
  );
  const text = [
    ...entry.viralAudit.claims.map((c) => c.claim),
    ...entry.likelihoodMatrix.bands.flatMap((b) => [b.label, ...b.triggersAndClues]),
  ]
    .join(" ")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ");
  const seen = new Set<string>();
  for (const w of text.split(/\s+/)) {
    if (w.length < 4 || HAYSTACK_STOP.has(w) || covered.has(w) || seen.has(w)) continue;
    seen.add(w);
    if (seen.size >= HAYSTACK_MAX_TOKENS) break;
  }
  return [...seen].join(" ");
}

export function toHubGuide(entry: HealthAtlasEntry): HubGuide {
  const bands = entry.likelihoodMatrix.bands;
  return {
    slug: entry.slug,
    title: entry.title,
    headline: entry.consumerHeadline || entry.title,
    subtitle: entry.subtitle,
    sectionId: entry.sectionId,
    subTopic: inferSubTopicForEntry(entry),
    wing: entry.wing,
    readMinutes: entry.readMinutes,
    badge: entry.heroScaleBadge || `${entry.readMinutes} min read`,
    hero: entry.heroImageUrl ?? entry.visualGallery[0]?.url ?? null,
    heroAlt: entry.title,
    keywords: entry.symptomKeywords,
    verdicts: computeTruthScorecard(entry.viralAudit.claims),
    refs: entry.references.length,
    visuals: entry.visualGallery.length,
    moreLikely: (bands[0]?.label ?? "").replace(/^More Likely\s*·\s*/i, ""),
    redFlag: bands[2]?.triggersAndClues[0] ?? "",
    haystack: buildHaystack(entry),
  };
}

export interface HubSearchHit {
  entry: HubGuide;
  score: number;
  matchedTerms: string[];
}

/** Same ranking model as `searchHealthDictionary`, over the slim card projection. */
export function searchHubGuides(
  guides: readonly HubGuide[],
  query: string,
  filters?: {
    wing?: HealthWing | "all";
    sectionId?: HealthSectionId | "all";
    subTopic?: HealthSubTopicId | "all";
  },
): HubSearchHit[] {
  const filtered = guides.filter((g) => {
    if (filters?.wing && filters.wing !== "all" && g.wing !== filters.wing) return false;
    if (filters?.sectionId && filters.sectionId !== "all" && g.sectionId !== filters.sectionId) {
      return false;
    }
    if (filters?.subTopic && filters.subTopic !== "all" && g.subTopic !== filters.subTopic) {
      return false;
    }
    return true;
  });

  const clean = query.trim().toLowerCase();
  if (!clean) return filtered.map((entry) => ({ entry, score: 1, matchedTerms: [] }));

  const tokens = clean
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  const hits: HubSearchHit[] = [];
  for (const entry of filtered) {
    let score = 0;
    const matched = new Set<string>();
    const titleLower = entry.title.toLowerCase();
    const subLower = entry.subtitle.toLowerCase();
    const keywordsLower = entry.keywords.map((k) => k.toLowerCase());

    if (titleLower.includes(clean)) {
      score += 35;
      matched.add(clean);
    }
    for (const kw of keywordsLower) {
      if (kw.includes(clean) || clean.includes(kw)) {
        score += 30;
        matched.add(kw);
      }
    }
    for (const tok of tokens) {
      if (titleLower.includes(tok)) {
        score += 12;
        matched.add(tok);
      }
      if (keywordsLower.some((k) => k.includes(tok))) {
        score += 10;
        matched.add(tok);
      }
      if (subLower.includes(tok)) {
        score += 6;
        matched.add(tok);
      }
      if (entry.haystack.includes(tok)) {
        score += 5;
        matched.add(tok);
      }
    }
    if (score > 0) hits.push({ entry, score, matchedTerms: [...matched].slice(0, 5) });
  }
  return hits.sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title));
}
