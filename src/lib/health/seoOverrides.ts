import seoRaw from "./seoOverrides.json";

export interface HealthSeoOverride {
  /** <= 60 chars, complete, keyword-first. */
  seoTitle: string;
  /** 115-155 chars, ends in a full sentence. */
  metaDescription: string;
}

const SEO = seoRaw as unknown as Record<string, HealthSeoOverride>;

/** Hand-written SERP title/description for a guide, if one exists. Server-only (JSON is not shipped to the client). */
export function getHealthSeo(slug: string): HealthSeoOverride | undefined {
  return SEO[slug];
}
