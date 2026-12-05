/**
 * Public corrections log for the Health & Mind Atlas.
 * Newest first. Add an entry whenever published guidance, a citation, or a claim is corrected.
 */
export interface HealthCorrection {
  /** ISO date (YYYY-MM-DD). */
  date: string;
  title: string;
  /** Plain-language description of what was wrong and what changed. */
  detail: string;
  /** Number of guides touched, when applicable. */
  guidesAffected?: number;
}

export const HEALTH_CORRECTIONS: readonly HealthCorrection[] = [
  {
    date: "2026-12-05",
    title: "Citation audit: all 1,245 unique references verified against PubMed, PubMed Central, Crossref, and live HTTP",
    detail:
      "A full audit checked every reference across all 339 guides against the primary registry hosting it. Roughly one in five PubMed references pointed to a different paper than the title shown, and 24 publisher pages were dead. All 187 mismatched or dead references were removed and replaced with verified sources checked against real abstracts, titles and publication years were normalized to registry records, and an automated verification lockfile now blocks unverified references before publication. Where the verified systematic review was weaker than a guide's wording (including post-acid tooth-brushing timing), the claim grade and critique were updated to reflect the mixed evidence.",
    guidesAffected: 290,
  },
  {
    date: "2026-12-05",
    title: "Related-video and reference-image matching tightened",
    detail:
      "Generic anatomy fallback plates and off-topic related videos were removed across affected guides and replaced with topical material where available. Photo galleries and video strips now appear only when relevant verified items exist.",
    guidesAffected: 293,
  },
];
