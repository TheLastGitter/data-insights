import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { SiteNavServer as SiteNav } from "@/components/SiteNavServer";
import { MimicryBlueprintSvg } from "@/components/mimicry/MimicryBlueprintSvg";
import { MimicryDiscussionSection } from "@/components/mimicry/MimicryDiscussionSection";
import {
  mimicryCategoryMetaFor,
  SEVERITY_STYLES,
} from "@/lib/mimicry/taxonomy";
import {
  computeWeaknessScorecard,
  type MimicryHubCard,
} from "@/lib/mimicry/hubSearch";
import {
  loadMimicryDossierBySlug,
  loadMimicryHubIndex,
} from "@/lib/mimicry/registry";
import {
  readMimicryComments,
  visibleMimicryComments,
} from "@/lib/mimicry/comments";
import { absUrl } from "@/lib/siteUrl";
import { buildPageMetadata } from "@/lib/seoMeta";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type Props = { params: Promise<{ slug: string }> };

function renderStars(rating: 1 | 2 | 3): string {
  return `${"★".repeat(rating)}${"☆".repeat(5 - rating)}`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const dossier = await loadMimicryDossierBySlug(slug);
  if (!dossier) notFound();

  return buildPageMetadata({
    title: dossier.seoTitle,
    description: dossier.metaDescription,
    path: `/mimicry/${dossier.slug}`,
    type: "article",
    publishedTime: dossier.publishedAt,
    ogImage: dossier.heroImageUrl,
    maxTitleLen: 70,
  });
}

export default async function MimicryDossierPage({ params }: Props) {
  const { slug } = await params;
  const [dossier, hub] = await Promise.all([
    loadMimicryDossierBySlug(slug),
    loadMimicryHubIndex(),
  ]);
  if (!dossier) notFound();

  const initialComments = visibleMimicryComments(await readMimicryComments(dossier.slug));
  const catMeta = mimicryCategoryMetaFor(dossier.categoryId);
  const scorecard = computeWeaknessScorecard(dossier.weaknesses);

  // Ring-linked related teardowns (same category first, then global ring)
  const allCards = hub.cards;
  const sameCat = allCards.filter((c) => c.categoryId === dossier.categoryId);
  const related: MimicryHubCard[] = [];
  for (const c of sameCat) {
    if (c.slug !== dossier.slug && related.length < 2) related.push(c);
  }
  const selfIdx = allCards.findIndex((c) => c.slug === dossier.slug);
  for (let step = 1; step < allCards.length && related.length < 4; step++) {
    const cand = allCards[(Math.max(0, selfIdx) + step) % allCards.length]!;
    if (cand.slug !== dossier.slug && !related.some((r) => r.slug === cand.slug)) {
      related.push(cand);
    }
  }

  const horizonColor: Record<string, string> = {
    "0–30 Days (Quick Trust Win)": "bg-[#ECFDF5] text-[#047857] border-[#059669]",
    "30–90 Days (Structural Fix)": "bg-[#FEF3C7] text-[#92400E] border-[#D97706]",
    "90–180 Days (Moat Rebuild)": "bg-[#EFF6FF] text-[#1D4ED8] border-[#2563EB]",
  };

  return (
    <div className="min-h-screen bg-[#FCFCFA] text-[#121212]">
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "Article",
            headline: dossier.consumerHeadline,
            description: dossier.metaDescription,
            datePublished: dossier.publishedAt,
            dateModified: dossier.updatedAt,
            image: absUrl(dossier.heroImageUrl),
            author: { "@type": "Organization", name: "Navigators Insights" },
            publisher: { "@type": "Organization", name: "NavigatorsLab" },
            mainEntityOfPage: absUrl(`/mimicry/${dossier.slug}`),
            about: {
              "@type": "SoftwareApplication",
              name: dossier.appName,
              applicationCategory: catMeta.label,
              operatingSystem: dossier.platforms.join(", "),
            },
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: absUrl("/") },
              { "@type": "ListItem", position: 2, name: "Mimicry", item: absUrl("/mimicry") },
              {
                "@type": "ListItem",
                position: 3,
                name: catMeta.label,
                item: absUrl(`/mimicry?cat=${dossier.categoryId}`),
              },
              {
                "@type": "ListItem",
                position: 4,
                name: dossier.appName,
                item: absUrl(`/mimicry/${dossier.slug}`),
              },
            ],
          },
        ]}
      />

      <SiteNav />

      <main className="mx-auto max-w-6xl space-y-10 px-4 py-7 sm:px-6 lg:px-8 lg:py-10">
        {/* BREADCRUMB */}
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#52525B]">
          <Link href="/mimicry" className="hover:text-[#2563EB] hover:underline">
            Mimicry
          </Link>
          <span aria-hidden>/</span>
          <Link
            href={`/mimicry?cat=${dossier.categoryId}`}
            className="hover:text-[#2563EB] hover:underline"
          >
            {catMeta.label}
          </Link>
          <span aria-hidden>/</span>
          <span className="text-[#121212]">{dossier.appName}</span>
        </nav>

        {/* ASYMMETRIC CONCEPT 5 HERO */}
        <header className="rounded-2xl border-2 border-[#18181B] bg-white p-5 shadow-[6px_6px_0px_#18181B] sm:p-8">
          <div className="grid items-center gap-7 lg:grid-cols-[1.08fr_0.92fr]">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border-[1.5px] border-[#18181B] bg-[#121212] px-3 py-1 text-[10.5px] font-black uppercase tracking-[0.16em] text-[#F3D27A]">
                  {catMeta.shortLabel} TEARDOWN
                </span>
                <span className="tnum rounded-full border-[1.5px] border-[#18181B] bg-[#ECFDF5] px-3 py-1 text-[10.5px] font-extrabold text-[#047857]">
                  {dossier.heroScaleBadge}
                </span>
                <span className="tnum text-[11px] font-bold text-[#52525B]">
                  {dossier.readMinutes} min read · Updated {dossier.updatedAt}
                </span>
              </div>

              <h1 className="mt-3.5 font-serif-display text-3xl font-black leading-[1.08] tracking-tight text-[#121212] sm:text-4xl lg:text-[42px]">
                {dossier.consumerHeadline}
              </h1>

              <p className="mt-3 text-sm leading-6 text-[#3F3F46] sm:text-[15.5px] sm:leading-7">
                {dossier.subtitle}
              </p>

              {/* Weakness Severity Scorecard */}
              <div className="mt-5 flex flex-wrap gap-2">
                <span className="tnum rounded-md border-[1.5px] border-[#18181B] bg-[#FFF1F2] px-2.5 py-1 text-[11px] font-black text-[#BE123C]">
                  {scorecard.criticalChurn} Critical Churn
                </span>
                <span className="tnum rounded-md border-[1.5px] border-[#18181B] bg-[#FEF3C7] px-2.5 py-1 text-[11px] font-black text-[#92400E]">
                  {scorecard.monetizationBacklash} Paywall / Billing
                </span>
                <span className="tnum rounded-md border-[1.5px] border-[#18181B] bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-black text-[#1D4ED8]">
                  {scorecard.uxReliability} UX / Reliability
                </span>
                {scorecard.trustPrivacy > 0 ? (
                  <span className="tnum rounded-md border-[1.5px] border-[#18181B] bg-[#F5F3FF] px-2.5 py-1 text-[11px] font-black text-[#6D28D9]">
                    {scorecard.trustPrivacy} Trust / Privacy
                  </span>
                ) : null}
              </div>

              {/* Jump Links */}
              <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 border-t border-[#E4E4E7] pt-4 text-xs font-extrabold text-[#121212]">
                <a href="#weaknesses" className="underline decoration-[#E11D48] decoration-2 underline-offset-4 hover:text-[#E11D48]">
                  02 Weaknesses
                </a>
                <a href="#reviews" className="underline decoration-[#D97706] decoration-2 underline-offset-4 hover:text-[#D97706]">
                  03 Live Reviews
                </a>
                <a href="#challenger" className="underline decoration-[#059669] decoration-2 underline-offset-4 hover:text-[#059669]">
                  04 {dossier.challenger.proposedName}
                </a>
                <a href="#existing-devs" className="underline decoration-[#2563EB] decoration-2 underline-offset-4 hover:text-[#2563EB]">
                  05A Existing Devs
                </a>
                <a href="#new-devs" className="underline decoration-[#7C3AED] decoration-2 underline-offset-4 hover:text-[#7C3AED]">
                  05B New Builders
                </a>
                <a href="#sources" className="underline decoration-[#52525B] decoration-2 underline-offset-4 hover:text-[#121212]">
                  06 Sources ({dossier.sources.length})
                </a>
              </div>
            </div>

            <figure className="overflow-hidden rounded-xl border-2 border-[#18181B] bg-[#F3F2EC] shadow-[4px_4px_0px_#18181B]">
              <div className="aspect-[16/9] w-full overflow-hidden">
                <img
                  src={dossier.heroImageUrl}
                  alt={dossier.heroImageAlt}
                  width={1440}
                  height={810}
                  className="h-full w-full object-cover"
                />
              </div>
              <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-[#18181B] bg-[#FCFCFA] px-3.5 py-2.5 text-[11px] font-semibold text-[#52525B]">
                <span>
                  Target: <strong className="text-[#121212]">{dossier.appName}</strong> → Challenger:{" "}
                  <strong className="text-[#047857]">{dossier.challenger.proposedName}</strong>
                </span>
                <a
                  href={dossier.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-extrabold text-[#2563EB] hover:underline"
                >
                  Official App ↗
                </a>
              </figcaption>
            </figure>
          </div>
        </header>

        {/* 4-STEP EXECUTIVE STRIP */}
        <section
          aria-label="Executive teardown summary"
          className="rounded-xl border-2 border-[#18181B] bg-[#F3F2EC] p-5 shadow-[4px_4px_0px_#18181B]"
        >
          <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#121212]">
            {dossier.actionStripTitle}
          </div>
          <div className="mt-3.5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {dossier.shortSteps.slice(0, 4).map((step, idx) => (
              <div
                key={step.stepTitle}
                className="rounded-lg border-[1.5px] border-[#18181B] bg-white p-3.5"
              >
                <div className="tnum text-[10px] font-black uppercase tracking-[0.16em] text-[#2563EB]">
                  STEP 0{idx + 1}
                </div>
                <h2 className="mt-1 text-sm font-black text-[#121212]">{step.stepTitle}</h2>
                <p className="mt-1.5 text-xs leading-5 text-[#3F3F46]">{step.summary}</p>
              </div>
            ))}
          </div>
        </section>

        {/* SECTION 01: WHAT IT DOES, WHY IT WON & VERIFIED ECONOMICS */}
        <section
          id="overview"
          aria-labelledby="sec-overview-heading"
          className="rounded-xl border-2 border-[#18181B] bg-white p-5 shadow-[4px_4px_0px_#18181B] sm:p-8"
        >
          <div className="border-b-2 border-[#18181B] pb-4">
            <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#2563EB]">
              01 · WHAT IT DOES, WHY IT WON &amp; VERIFIED SCALE
            </div>
            <h2
              id="sec-overview-heading"
              className="mt-1 font-serif-display text-2xl font-black text-[#121212] sm:text-3xl"
            >
              Inside {dossier.appName}: Market Moat &amp; Verified Economics
            </h2>
          </div>

          <div className="mt-6 grid gap-7 lg:grid-cols-[1.25fr_0.75fr]">
            <div className="space-y-4 text-sm leading-7 text-[#27272A] sm:text-[15.5px]">
              {dossier.whatItDoesAndWhyItWon.map((para, idx) => (
                <p key={idx}>{para}</p>
              ))}
            </div>

            <aside className="rounded-xl border-2 border-[#18181B] bg-[#FCFCFA] p-4 sm:p-5">
              <div className="text-[10.5px] font-black uppercase tracking-[0.16em] text-[#059669]">
                QUALIFICATION &amp; LIVE STORE TELEMETRY
              </div>
              <dl className="mt-3 divide-y divide-[#E4E4E7] text-xs">
                <div className="py-2.5">
                  <dt className="font-bold text-[#52525B]">Publisher &amp; Launch</dt>
                  <dd className="mt-0.5 font-extrabold text-[#121212]">
                    {dossier.publisher} ({dossier.launchYear})
                  </dd>
                </div>
                <div className="py-2.5">
                  <dt className="font-bold text-[#52525B]">Verified Scale Gate</dt>
                  <dd className="tnum mt-0.5 font-extrabold text-[#121212]">
                    {dossier.qualification.usersOrDownloadsLabel}
                  </dd>
                </div>
                <div className="py-2.5">
                  <dt className="font-bold text-[#52525B]">
                    Annual Revenue ({dossier.qualification.revenueBasis})
                  </dt>
                  <dd className="tnum mt-0.5 font-extrabold text-[#047857]">
                    {dossier.qualification.revenueLabel}
                  </dd>
                </div>
                <div className="py-2.5">
                  <dt className="font-bold text-[#52525B]">Pricing Structure</dt>
                  <dd className="mt-0.5 font-semibold leading-5 text-[#27272A]">
                    {dossier.qualification.pricingModel}
                  </dd>
                </div>
                <div className="py-2.5">
                  <dt className="font-bold text-[#52525B]">Apple App Store (Live)</dt>
                  <dd className="tnum mt-0.5 font-extrabold text-[#121212]">
                    ★ {dossier.storeTelemetry.iosRating.toFixed(2)} across{" "}
                    {dossier.storeTelemetry.iosRatingCount.toLocaleString()} ratings (v
                    {dossier.storeTelemetry.iosVersion})
                  </dd>
                </div>
                <div className="py-2.5">
                  <dt className="font-bold text-[#52525B]">Google Play (Live)</dt>
                  <dd className="tnum mt-0.5 font-extrabold text-[#121212]">
                    {dossier.storeTelemetry.androidDownloads} installs
                    {dossier.storeTelemetry.androidRating
                      ? ` · ★ ${dossier.storeTelemetry.androidRating.toFixed(1)}`
                      : ""}
                  </dd>
                </div>
                <div className="py-2.5">
                  <dt className="font-bold text-[#52525B]">Recent Review Audit Sample</dt>
                  <dd className="tnum mt-0.5 font-extrabold text-[#BE123C]">
                    {dossier.storeTelemetry.criticalReviewsInSample} critical (1–3★) of{" "}
                    {dossier.storeTelemetry.sampledReviewsCount} recent reviews sampled (
                    {dossier.storeTelemetry.fetchedAt})
                  </dd>
                </div>
              </dl>
            </aside>
          </div>
        </section>

        {/* SECTION 02: AUDITED WEAKNESSES & COMPLAINT CLUSTERS */}
        <section
          id="weaknesses"
          aria-labelledby="sec-weaknesses-heading"
          className="rounded-xl border-2 border-[#18181B] bg-white p-5 shadow-[4px_4px_0px_#18181B] sm:p-8"
        >
          <div className="border-b-2 border-[#18181B] pb-4">
            <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#E11D48]">
              02 · AUDITED WEAKNESSES &amp; USER PAIN CLUSTERS
            </div>
            <h2
              id="sec-weaknesses-heading"
              className="mt-1 font-serif-display text-2xl font-black text-[#121212] sm:text-3xl"
            >
              Where {dossier.appName} Breaks Down ({dossier.weaknesses.length} Structural Cracks)
            </h2>
          </div>

          <div className="mt-6 grid gap-5 md:grid-cols-2">
            {dossier.weaknesses.map((w, idx) => {
              const st = SEVERITY_STYLES[w.severity];
              return (
                <article
                  key={w.id}
                  className="flex flex-col rounded-xl border-2 border-[#18181B] bg-[#FCFCFA] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`rounded-md border border-[#18181B] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-[0.12em] ${st.badgeBg} ${st.badgeText}`}
                    >
                      {st.shortLabel}
                    </span>
                    <span className="tnum text-[11px] font-bold text-[#52525B]">
                      Cluster 0{idx + 1} · {w.frequencySignal}
                    </span>
                  </div>

                  <h3 className="mt-3 font-serif-display text-xl font-black text-[#121212]">
                    {w.title}
                  </h3>

                  <div className="mt-3 space-y-3 text-xs leading-6 text-[#27272A] sm:text-[13.5px]">
                    <div>
                      <span className="font-black uppercase tracking-[0.08em] text-[#121212]">
                        Root Cause:{" "}
                      </span>
                      {w.rootCause}
                    </div>
                    <div>
                      <span className="font-black uppercase tracking-[0.08em] text-[#BE123C]">
                        User Pain:{" "}
                      </span>
                      {w.userPainDetail}
                    </div>
                    <div className="rounded-lg border border-[#E4E4E7] bg-white p-3 text-xs leading-5 text-[#3F3F46]">
                      <span className="font-black uppercase tracking-[0.08em] text-[#2563EB]">
                        Audited Evidence:{" "}
                      </span>
                      {w.evidenceSummary}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* SECTION 03: REAL VERIFIED USER REVIEW SNAPSHOTS */}
        <section
          id="reviews"
          aria-labelledby="sec-reviews-heading"
          className="rounded-xl border-2 border-[#18181B] bg-white p-5 shadow-[4px_4px_0px_#18181B] sm:p-8"
        >
          <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-[#18181B] pb-4">
            <div>
              <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#D97706]">
                03 · REAL USER VOICES FROM PUBLIC STORES
              </div>
              <h2
                id="sec-reviews-heading"
                className="mt-1 font-serif-display text-2xl font-black text-[#121212] sm:text-3xl"
              >
                Verified Critical Reviews Driving Churn
              </h2>
            </div>
            <div className="flex flex-wrap gap-2 text-xs font-extrabold">
              <a
                href={dossier.storeTelemetry.iosUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg border-[1.5px] border-[#18181B] bg-[#FCFCFA] px-3 py-1.5 hover:bg-[#121212] hover:text-white"
              >
                Apple App Store ↗
              </a>
              <a
                href={dossier.storeTelemetry.androidUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg border-[1.5px] border-[#18181B] bg-[#FCFCFA] px-3 py-1.5 hover:bg-[#121212] hover:text-white"
              >
                Google Play ↗
              </a>
            </div>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {dossier.reviewSnapshots.map((rev, idx) => (
              <blockquote
                key={`${rev.date}-${idx}`}
                className="flex flex-col rounded-xl border-[1.5px] border-[#18181B] bg-[#FCFCFA] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-sm font-black tracking-wider text-[#E11D48]"
                    aria-label={`${rev.rating} out of 5 stars`}
                  >
                    {renderStars(rev.rating)}
                  </span>
                  <span className="rounded-full border border-[#18181B] bg-white px-2.5 py-0.5 text-[10px] font-extrabold text-[#121212]">
                    {rev.themeTag}
                  </span>
                </div>
                <div className="mt-2.5 text-sm font-black text-[#121212]">
                  &ldquo;{rev.title}&rdquo;
                </div>
                <p className="mt-2 flex-1 text-xs leading-6 text-[#3F3F46]">
                  &ldquo;{rev.excerpt}&rdquo;
                </p>
                <footer className="tnum mt-3 border-t border-[#E4E4E7] pt-2 text-[10.5px] font-semibold text-[#52525B]">
                  {rev.platform} · {rev.date}
                  {rev.appVersion ? ` · v${rev.appVersion}` : ""}
                </footer>
              </blockquote>
            ))}
          </div>
        </section>

        {/* SECTION 04: PROPOSED CHALLENGER APP BLUEPRINT */}
        <section
          id="challenger"
          aria-labelledby="sec-challenger-heading"
          className="space-y-6 rounded-2xl border-2 border-[#18181B] bg-white p-5 shadow-[6px_6px_0px_#18181B] sm:p-8"
        >
          <div className="rounded-xl border-2 border-[#18181B] bg-[#0B1324] p-5 text-white sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full border border-[#10B981] bg-[#10B981]/20 px-3 py-1 text-[10.5px] font-black uppercase tracking-[0.18em] text-[#6EE7B7]">
                04 · PROPOSED NEW CHALLENGER APP
              </span>
              <span className="text-xs font-semibold text-white/70">
                Illustrative Blueprint Solving {dossier.appName}&rsquo;s Core Weaknesses
              </span>
            </div>

            <h2
              id="sec-challenger-heading"
              className="mt-3 font-serif-display text-3xl font-black text-white sm:text-4xl"
            >
              {dossier.challenger.proposedName}
            </h2>
            <p className="mt-1 text-base font-bold text-[#F3D27A]">
              {dossier.challenger.tagline}
            </p>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-white/85">
              {dossier.challenger.positioning}
            </p>

            <div className="mt-5 grid gap-3.5 md:grid-cols-3">
              <div className="rounded-lg border border-white/15 bg-white/5 p-3.5">
                <div className="text-[10px] font-black uppercase tracking-[0.16em] text-[#7DD3FC]">
                  Initial Entry Wedge
                </div>
                <p className="mt-1 text-xs leading-5 text-white/90">
                  {dossier.challenger.targetWedge}
                </p>
              </div>
              <div className="rounded-lg border border-white/15 bg-white/5 p-3.5">
                <div className="text-[10px] font-black uppercase tracking-[0.16em] text-[#6EE7B7]">
                  Ethical Business Model
                </div>
                <p className="mt-1 text-xs leading-5 text-white/90">
                  {dossier.challenger.ethicalBusinessModel}
                </p>
              </div>
              <div className="rounded-lg border border-white/15 bg-white/5 p-3.5">
                <div className="text-[10px] font-black uppercase tracking-[0.16em] text-[#F3D27A]">
                  Defensible Moat Thesis
                </div>
                <p className="mt-1 text-xs leading-5 text-white/90">
                  {dossier.challenger.coreMoatThesis}
                </p>
              </div>
            </div>
          </div>

          <MimicryBlueprintSvg dossier={dossier} />

          <div>
            <h3 className="font-serif-display text-2xl font-black text-[#121212]">
              Complete Solution Architecture ({dossier.challenger.solutions.length} Mapped Fixes)
            </h3>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {dossier.challenger.solutions.map((sol, idx) => (
                <article
                  key={sol.solutionTitle}
                  className="rounded-xl border-2 border-[#18181B] bg-[#FCFCFA] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="tnum rounded-md border border-[#18181B] bg-[#10B981] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-[0.12em] text-[#052E16]">
                      SOLUTION 0{idx + 1}
                    </span>
                    <span className="text-[11px] font-bold text-[#BE123C]">
                      Fixes: {sol.weaknessAddressed}
                    </span>
                  </div>
                  <h4 className="mt-2.5 font-serif-display text-lg font-black text-[#121212]">
                    {sol.solutionTitle}
                  </h4>
                  <div className="mt-3 space-y-2.5 text-xs leading-6 text-[#27272A] sm:text-[13px]">
                    <p>
                      <strong className="text-[#121212]">Product Mechanism: </strong>
                      {sol.productMechanism}
                    </p>
                    <p>
                      <strong className="text-[#1D4ED8]">Engineering Stack / Architecture: </strong>
                      {sol.technicalArchitecture}
                    </p>
                    <p className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2 text-[#065F46]">
                      <strong>Expected Outcome: </strong>
                      {sol.measurableOutcome}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 05: DUAL DEVELOPER ADVISORY (PART A + PART B) */}
        <div className="space-y-8">
          {/* PART A: FOR EXISTING DEVELOPERS */}
          <section
            id="existing-devs"
            aria-labelledby="sec-existing-devs-heading"
            className="rounded-xl border-2 border-[#18181B] bg-white p-5 shadow-[4px_4px_0px_#18181B] sm:p-8"
          >
            <div className="border-b-2 border-[#18181B] pb-4">
              <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#2563EB]">
                05A · ADVISORY FOR EXISTING DEVELOPERS ({dossier.appName.toUpperCase()} TEAM)
              </div>
              <h2
                id="sec-existing-devs-heading"
                className="mt-1 font-serif-display text-2xl font-black text-[#121212] sm:text-3xl"
              >
                How the Incumbent Team Can Stop Churn Without Breaking Revenue
              </h2>
            </div>

            <div className="mt-6 space-y-4">
              {dossier.advisoryForExistingDevelopers.map((item, idx) => (
                <article
                  key={`${item.initiative}-${idx}`}
                  className="rounded-xl border-[1.5px] border-[#18181B] bg-[#FCFCFA] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`rounded-full border px-3 py-0.5 text-[10.5px] font-black uppercase tracking-[0.1em] ${
                        horizonColor[item.horizon] ?? "bg-[#F3F2EC] text-[#121212] border-[#18181B]"
                      }`}
                    >
                      {item.horizon}
                    </span>
                    <span className="tnum text-[11px] font-bold text-[#52525B]">
                      KPI: {item.kpiToTrack}
                    </span>
                  </div>
                  <h3 className="mt-2.5 font-serif-display text-xl font-black text-[#121212]">
                    {item.initiative}
                  </h3>
                  <p className="mt-2 text-xs leading-6 text-[#27272A] sm:text-[14px]">
                    {item.executionPlan}
                  </p>
                  <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-xs leading-5 text-[#065F46]">
                      <strong className="block text-[10px] uppercase tracking-[0.12em]">
                        Revenue Protection Logic
                      </strong>
                      <span className="mt-0.5 block">{item.revenueProtectionNote}</span>
                    </div>
                    <div className="rounded-lg border border-[#FECDD3] bg-[#FFF1F2] p-3 text-xs leading-5 text-[#9F1239]">
                      <strong className="block text-[10px] uppercase tracking-[0.12em]">
                        Risk of Inaction
                      </strong>
                      <span className="mt-0.5 block">{item.riskOfInaction}</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* PART B: FOR NEW DEVELOPERS */}
          <section
            id="new-devs"
            aria-labelledby="sec-new-devs-heading"
            className="rounded-xl border-2 border-[#18181B] bg-white p-5 shadow-[4px_4px_0px_#18181B] sm:p-8"
          >
            <div className="border-b-2 border-[#18181B] pb-4">
              <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#7C3AED]">
                05B · ADVISORY FOR NEW DEVELOPERS &amp; CHALLENGER FOUNDERS
              </div>
              <h2
                id="sec-new-devs-heading"
                className="mt-1 font-serif-display text-2xl font-black text-[#121212] sm:text-3xl"
              >
                Playbook If You Build a Challenger Like {dossier.challenger.proposedName}
              </h2>
            </div>

            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {dossier.advisoryForNewDevelopers.map((item, idx) => (
                <article
                  key={`${item.pillar}-${idx}`}
                  className="flex flex-col rounded-xl border-[1.5px] border-[#18181B] bg-[#FCFCFA] p-5"
                >
                  <div className="text-[10.5px] font-black uppercase tracking-[0.16em] text-[#7C3AED]">
                    BUILDER PILLAR 0{idx + 1}
                  </div>
                  <h3 className="mt-1 font-serif-display text-xl font-black text-[#121212]">
                    {item.pillar}
                  </h3>
                  <p className="mt-2 text-xs leading-6 text-[#27272A] sm:text-[13.5px]">
                    {item.guidance}
                  </p>
                  <div className="mt-3.5 space-y-2.5 text-xs leading-5">
                    <div className="rounded-lg border border-[#FDE68A] bg-[#FEFCE8] p-3 text-[#854D0E]">
                      <strong className="block text-[10px] uppercase tracking-[0.12em]">
                        Pitfall to Avoid
                      </strong>
                      {item.pitfallToAvoid}
                    </div>
                    <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-3 text-[#1E3A8A]">
                      <strong className="block text-[10px] uppercase tracking-[0.12em]">
                        Distribution &amp; Defensibility
                      </strong>
                      {item.distributionAndMoatNote}
                    </div>
                    <div className="rounded-lg border border-[#18181B] bg-white p-3 text-[#121212]">
                      <strong className="block text-[10px] uppercase tracking-[0.12em] text-[#047857]">
                        First 14-Day Validation Step
                      </strong>
                      {item.firstValidationStep}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>

        {/* SECTION 06: VERIFIED SOURCES */}
        <section
          id="sources"
          aria-labelledby="sec-sources-heading"
          className="rounded-xl border-2 border-[#18181B] bg-white p-5 shadow-[4px_4px_0px_#18181B] sm:p-8"
        >
          <div className="border-b-2 border-[#18181B] pb-4">
            <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#059669]">
              06 · VERIFIED EVIDENCE &amp; SOURCE REGISTRY
            </div>
            <h2
              id="sec-sources-heading"
              className="mt-1 font-serif-display text-2xl font-black text-[#121212] sm:text-3xl"
            >
              Primary Store Listings, Filings &amp; Public Disclosures ({dossier.sources.length})
            </h2>
          </div>

          <ol className="mt-5 divide-y divide-[#E4E4E7]">
            {dossier.sources.map((src, idx) => (
              <li key={src.url} className="py-3.5">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="tnum font-black text-[#2563EB]">[{idx + 1}]</span>
                  <span className="rounded-md border border-[#18181B] bg-[#F3F2EC] px-2 py-0.5 text-[10px] font-extrabold text-[#121212]">
                    {src.kind}
                  </span>
                  <span className="font-bold text-[#52525B]">
                    {src.publisher} · {src.year}
                  </span>
                </div>
                <a
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-block text-sm font-black text-[#121212] underline decoration-[#2563EB] decoration-2 underline-offset-4 hover:text-[#2563EB]"
                >
                  {src.title} ↗
                </a>
                <p className="mt-1 text-xs leading-5 text-[#3F3F46]">{src.takeaway}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* SECTION 07: COMMUNITY DISCUSSION */}
        <MimicryDiscussionSection
          slug={dossier.slug}
          appName={dossier.appName}
          proposedChallengerName={dossier.challenger.proposedName}
          initialComments={initialComments}
        />

        {/* RELATED MIMICRY TEARDOWNS */}
        {related.length > 0 ? (
          <section aria-labelledby="related-mimicry-heading" className="space-y-4">
            <div className="flex items-end justify-between border-b-2 border-[#18181B] pb-3">
              <div>
                <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#52525B]">
                  CONTINUE EXPLORING MIMICRY
                </div>
                <h2
                  id="related-mimicry-heading"
                  className="mt-1 font-serif-display text-2xl font-black text-[#121212]"
                >
                  More Famous App Teardowns
                </h2>
              </div>
              <Link
                href="/mimicry"
                className="text-xs font-black text-[#2563EB] underline underline-offset-4"
              >
                View All 100 Inventory Apps →
              </Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {related.map((card) => (
                <Link
                  key={card.slug}
                  href={`/mimicry/${card.slug}`}
                  className="group overflow-hidden rounded-xl border-2 border-[#18181B] bg-white shadow-[3px_3px_0px_#18181B] transition hover:-translate-y-0.5"
                >
                  <div className="aspect-[16/9] w-full overflow-hidden border-b-[1.5px] border-[#18181B] bg-[#F3F2EC]">
                    <img
                      src={card.hero}
                      alt={card.heroAlt}
                      loading="lazy"
                      width={1440}
                      height={810}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="p-3.5">
                    <div className="text-[10px] font-black uppercase tracking-[0.12em] text-[#52525B]">
                      {card.appName} → {card.proposedChallengerName}
                    </div>
                    <h3 className="mt-1 line-clamp-2 font-serif-display text-sm font-black text-[#121212] group-hover:text-[#2563EB]">
                      {card.headline}
                    </h3>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {/* DISCREET LEGAL & METHODOLOGY LINE */}
        <footer className="border-t border-[#D4D4D8] pt-5 text-[11.5px] leading-5 text-[#52525B]">
          <p>
            Independent product analysis based on public reviews and disclosures. {dossier.appName}{" "}
            is a trademark of {dossier.publisher}; {dossier.challenger.proposedName} is an
            illustrative challenger concept.{" "}
            <Link
              href="/about#how-we-work"
              className="font-bold text-[#121212] underline decoration-[#2563EB] underline-offset-4 hover:text-[#2563EB]"
            >
              How we work →
            </Link>
          </p>
        </footer>
      </main>
    </div>
  );
}
