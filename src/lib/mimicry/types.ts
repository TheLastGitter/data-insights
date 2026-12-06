export type MimicryCategoryId =
  | "productivity-notes"
  | "finance-investing"
  | "health-fitness"
  | "language-education"
  | "dating-social"
  | "media-audio-reading"
  | "creator-photo-video"
  | "travel-daily-utility";

export type MimicryWeaknessSeverity =
  | "Critical Churn Driver"
  | "Monetization Backlash"
  | "UX & Reliability"
  | "Trust & Privacy Risk";

export type MimicryRevenueBasis =
  | "SEC Filing / Reported"
  | "Company Reported"
  | "Analyst Estimate";

export type MimicrySourceKind =
  | "App Store"
  | "Google Play"
  | "SEC / Financial"
  | "Press / Investigation"
  | "Official Pricing / Help"
  | "Community";

export interface MimicryQualification {
  usersOrDownloadsLabel: string;
  /** Numeric floor used by automated qualification gates (>= 500,000 downloads or >= 1,000,000 users). */
  scaleMetricCount: number;
  scaleKind: "users" | "downloads";
  revenueLabel: string;
  /** Numeric annual USD revenue floor (>= 200,000 required). */
  revenueAnnualUsdFloor: number;
  revenueBasis: MimicryRevenueBasis;
  pricingModel: string;
  fameSignal: string;
}

export interface MimicryStoreTelemetry {
  iosAppId: string;
  iosUrl: string;
  iosRating: number;
  iosRatingCount: number;
  iosVersion: string;
  androidPackageId: string;
  androidUrl: string;
  androidDownloads: string;
  androidRating: number | null;
  sampledReviewsCount: number;
  criticalReviewsInSample: number;
  fetchedAt: string;
}

export interface MimicryWeaknessCluster {
  id: string;
  title: string;
  severity: MimicryWeaknessSeverity;
  frequencySignal: string;
  rootCause: string;
  userPainDetail: string;
  evidenceSummary: string;
}

export interface MimicryReviewSnapshot {
  platform: "Apple App Store" | "Google Play" | "Public Web / Community";
  rating: 1 | 2 | 3;
  date: string;
  appVersion?: string;
  themeTag: string;
  title: string;
  excerpt: string;
}

export interface MimicryChallengerSolution {
  weaknessAddressed: string;
  solutionTitle: string;
  productMechanism: string;
  technicalArchitecture: string;
  measurableOutcome: string;
}

export interface MimicryChallengerBlueprint {
  proposedName: string;
  tagline: string;
  positioning: string;
  targetWedge: string;
  ethicalBusinessModel: string;
  coreMoatThesis: string;
  solutions: MimicryChallengerSolution[];
}

export interface MimicryExistingDevAdvice {
  horizon:
    | "0–30 Days (Quick Trust Win)"
    | "30–90 Days (Structural Fix)"
    | "90–180 Days (Moat Rebuild)";
  initiative: string;
  executionPlan: string;
  revenueProtectionNote: string;
  riskOfInaction: string;
  kpiToTrack: string;
}

export interface MimicryNewDevAdvice {
  pillar: string;
  guidance: string;
  pitfallToAvoid: string;
  distributionAndMoatNote: string;
  firstValidationStep: string;
}

export interface MimicrySourceRef {
  title: string;
  publisher: string;
  year: string;
  url: string;
  kind: MimicrySourceKind;
  takeaway: string;
}

export interface MimicryQuickTakeaway {
  stepTitle: string;
  summary: string;
}

export interface MimicryDossier {
  slug: string;
  appName: string;
  publisher: string;
  categoryId: MimicryCategoryId;
  platforms: readonly ("iOS" | "Android" | "Web" | "Desktop")[];
  launchYear: number;
  officialUrl: string;
  publishedAt: string;
  updatedAt: string;
  readMinutes: number;
  /** <= 60 chars, unique, zero ellipsis */
  seoTitle: string;
  /** 115-158 chars, complete sentence */
  metaDescription: string;
  /** Concept 5 display headline */
  consumerHeadline: string;
  subtitle: string;
  heroScaleBadge: string;
  heroImageUrl: string;
  heroImageAlt: string;
  actionStripTitle: string;
  shortSteps: MimicryQuickTakeaway[];
  keywords: string[];
  qualification: MimicryQualification;
  storeTelemetry: MimicryStoreTelemetry;
  /** Detailed 3-4 paragraph teardown of what the app does, why millions stay, and where cracks emerged. */
  whatItDoesAndWhyItWon: string[];
  /** 5-7 deeply analyzed weakness clusters grounded in live store & web complaints. */
  weaknesses: MimicryWeaknessCluster[];
  /** 5-6 real dated critical user review snapshots grounded in fetched store/web reviews. */
  reviewSnapshots: MimicryReviewSnapshot[];
  /** Proposed original challenger app name + 6-8 mapped product & engineering solutions. */
  challenger: MimicryChallengerBlueprint;
  /** Part A: Actionable engineering/product/pricing roadmap for the incumbent app's developers. */
  advisoryForExistingDevelopers: MimicryExistingDevAdvice[];
  /** Part B: Concrete build, moat, pricing, and risk playbook for new builders creating a challenger. */
  advisoryForNewDevelopers: MimicryNewDevAdvice[];
  /** Verified external sources (>= 5 live HTTPS URLs checked by verify-mimicry-sources). */
  sources: MimicrySourceRef[];
}

export interface MimicryInventoryItem {
  slug: string;
  appName: string;
  publisher: string;
  categoryId: MimicryCategoryId;
  platforms: readonly ("iOS" | "Android" | "Web" | "Desktop")[];
  usersOrDownloadsLabel: string;
  scaleMetricCount: number;
  scaleKind: "users" | "downloads";
  revenueLabel: string;
  revenueAnnualUsdFloor: number;
  revenueBasis: MimicryRevenueBasis;
  topKnownWeakness: string;
  proposedChallengerName: string;
  iosAppId?: string;
  androidPackageId?: string;
}

export type MimicryCommentTag =
  | "Current User Pain"
  | "Switched Away"
  | "Builder / Founder Note"
  | "Feature Idea";

export interface MimicryComment {
  id: string;
  slug: string;
  author: string;
  perspectiveTag: MimicryCommentTag;
  text: string;
  createdAt: number;
  status: "approved" | "pending" | "removed";
  moderationReason?: string;
}
