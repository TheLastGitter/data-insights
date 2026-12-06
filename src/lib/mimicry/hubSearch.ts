import type {
  MimicryCategoryId,
  MimicryDossier,
  MimicryRevenueBasis,
} from "./types";

export interface MimicrySeverityCounts {
  criticalChurn: number;
  monetizationBacklash: number;
  uxReliability: number;
  trustPrivacy: number;
  total: number;
}

export function computeWeaknessScorecard(
  weaknesses: MimicryDossier["weaknesses"],
): MimicrySeverityCounts {
  let criticalChurn = 0;
  let monetizationBacklash = 0;
  let uxReliability = 0;
  let trustPrivacy = 0;
  for (const w of weaknesses) {
    if (w.severity === "Critical Churn Driver") criticalChurn += 1;
    else if (w.severity === "Monetization Backlash") monetizationBacklash += 1;
    else if (w.severity === "UX & Reliability") uxReliability += 1;
    else trustPrivacy += 1;
  }
  return {
    criticalChurn,
    monetizationBacklash,
    uxReliability,
    trustPrivacy,
    total: weaknesses.length,
  };
}

export interface MimicryHubCard {
  slug: string;
  appName: string;
  publisher: string;
  categoryId: MimicryCategoryId;
  platforms: readonly ("iOS" | "Android" | "Web" | "Desktop")[];
  headline: string;
  subtitle: string;
  hero: string;
  heroAlt: string;
  badge: string;
  readMinutes: number;
  updatedAt: string;
  usersOrDownloadsLabel: string;
  revenueLabel: string;
  revenueBasis: MimicryRevenueBasis;
  iosRating: number;
  iosRatingCount: number;
  androidDownloads: string;
  proposedChallengerName: string;
  proposedTagline: string;
  topWeaknessTitle: string;
  severityCounts: MimicrySeverityCounts;
  solutionsCount: number;
  sourcesCount: number;
  keywords: string[];
  haystack: string;
}

export function toMimicryHubCard(d: MimicryDossier): MimicryHubCard {
  const haystack = [
    d.appName,
    d.publisher,
    d.challenger.proposedName,
    d.challenger.tagline,
    ...d.weaknesses.map((w) => w.title),
    ...d.challenger.solutions.map((s) => s.solutionTitle),
    ...d.keywords,
  ]
    .join(" ")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 700);

  return {
    slug: d.slug,
    appName: d.appName,
    publisher: d.publisher,
    categoryId: d.categoryId,
    platforms: d.platforms,
    headline: d.consumerHeadline,
    subtitle: d.subtitle,
    hero: d.heroImageUrl,
    heroAlt: d.heroImageAlt,
    badge: d.heroScaleBadge,
    readMinutes: d.readMinutes,
    updatedAt: d.updatedAt,
    usersOrDownloadsLabel: d.qualification.usersOrDownloadsLabel,
    revenueLabel: d.qualification.revenueLabel,
    revenueBasis: d.qualification.revenueBasis,
    iosRating: d.storeTelemetry.iosRating,
    iosRatingCount: d.storeTelemetry.iosRatingCount,
    androidDownloads: d.storeTelemetry.androidDownloads,
    proposedChallengerName: d.challenger.proposedName,
    proposedTagline: d.challenger.tagline,
    topWeaknessTitle: d.weaknesses[0]?.title ?? "",
    severityCounts: computeWeaknessScorecard(d.weaknesses),
    solutionsCount: d.challenger.solutions.length,
    sourcesCount: d.sources.length,
    keywords: d.keywords,
    haystack,
  };
}

export function filterMimicryCards(
  cards: readonly MimicryHubCard[],
  query: string,
  categoryId: MimicryCategoryId | "all" = "all",
): MimicryHubCard[] {
  const byCat =
    categoryId === "all" ? [...cards] : cards.filter((c) => c.categoryId === categoryId);
  const q = query.trim().toLowerCase();
  if (!q) return byCat;
  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  return byCat
    .map((card) => {
      let score = 0;
      const appLower = card.appName.toLowerCase();
      const chLower = card.proposedChallengerName.toLowerCase();
      if (appLower.includes(q)) score += 50;
      if (chLower.includes(q)) score += 35;
      if (card.headline.toLowerCase().includes(q)) score += 25;
      for (const tok of tokens) {
        if (appLower.includes(tok)) score += 20;
        if (chLower.includes(tok)) score += 15;
        if (card.haystack.includes(tok)) score += 8;
      }
      return { card, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.card.appName.localeCompare(b.card.appName))
    .map((x) => x.card);
}
