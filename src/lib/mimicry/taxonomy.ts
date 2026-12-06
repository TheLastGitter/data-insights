import type { MimicryCategoryId, MimicryWeaknessSeverity } from "./types";

export interface MimicryCategoryMeta {
  id: MimicryCategoryId;
  label: string;
  shortLabel: string;
  accent: string;
  description: string;
}

export const MIMICRY_CATEGORIES: readonly MimicryCategoryMeta[] = [
  {
    id: "productivity-notes",
    label: "Productivity & Notes",
    shortLabel: "Productivity",
    accent: "#2563EB",
    description: "Workspaces, note-taking, tasks, and knowledge apps slowed by bloat, sync breaks, or paywall shocks.",
  },
  {
    id: "finance-investing",
    label: "Finance & Investing",
    shortLabel: "Finance",
    accent: "#059669",
    description: "Brokerages, budgeting apps, and P2P wallets scrutinized for support lockouts, sync drops, and fee creep.",
  },
  {
    id: "health-fitness",
    label: "Health, Fitness & Wellness",
    shortLabel: "Health & Fitness",
    accent: "#DC2626",
    description: "Calorie trackers, GPS training networks, and sleep apps facing barcode paywalls and renewal backlash.",
  },
  {
    id: "language-education",
    label: "Language & Education",
    shortLabel: "Education",
    accent: "#7C3AED",
    description: "Learning, flashcard, and digital notebook giants battling punitive limits, ad overload, and subscription shifts.",
  },
  {
    id: "dating-social",
    label: "Dating & Social",
    shortLabel: "Dating & Social",
    accent: "#DB2777",
    description: "Swipe apps and community platforms hit by pay-to-be-seen algorithms, bot spam, and UI overhauls.",
  },
  {
    id: "media-audio-reading",
    label: "Media, Audio & Reading",
    shortLabel: "Media & Audio",
    accent: "#D97706",
    description: "Music, audiobook, and ebook ecosystems criticized for DRM lock-in, feed clutter, and credit traps.",
  },
  {
    id: "creator-photo-video",
    label: "Creator, Photo & Video",
    shortLabel: "Creator Tools",
    accent: "#0891B2",
    description: "Editing and design suites facing retroactive Pro locks, seat pricing shocks, and cancellation fees.",
  },
  {
    id: "travel-daily-utility",
    label: "Travel, Mobility & Utility",
    shortLabel: "Travel & Utility",
    accent: "#4F46E5",
    description: "Rideshare, stays, and outdoor navigation leaders challenged by hidden fees, offline paywalls, and support gaps.",
  },
];

export const MIMICRY_CATEGORY_MAP: Record<MimicryCategoryId, MimicryCategoryMeta> =
  Object.fromEntries(MIMICRY_CATEGORIES.map((c) => [c.id, c])) as Record<
    MimicryCategoryId,
    MimicryCategoryMeta
  >;

export function mimicryCategoryMetaFor(id: MimicryCategoryId): MimicryCategoryMeta {
  return MIMICRY_CATEGORY_MAP[id] ?? MIMICRY_CATEGORIES[0]!;
}

export const SEVERITY_STYLES: Record<
  MimicryWeaknessSeverity,
  { badgeBg: string; badgeText: string; border: string; shortLabel: string }
> = {
  "Critical Churn Driver": {
    badgeBg: "bg-[#E11D48]",
    badgeText: "text-white",
    border: "border-[#E11D48]",
    shortLabel: "CRITICAL CHURN",
  },
  "Monetization Backlash": {
    badgeBg: "bg-[#F59E0B]",
    badgeText: "text-[#121212]",
    border: "border-[#D97706]",
    shortLabel: "PAYWALL / BILLING",
  },
  "UX & Reliability": {
    badgeBg: "bg-[#1D4ED8]",
    badgeText: "text-white",
    border: "border-[#1D4ED8]",
    shortLabel: "UX / RELIABILITY",
  },
  "Trust & Privacy Risk": {
    badgeBg: "bg-[#7C3AED]",
    badgeText: "text-white",
    border: "border-[#7C3AED]",
    shortLabel: "TRUST / PRIVACY",
  },
};
