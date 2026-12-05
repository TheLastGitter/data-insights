import Link from "next/link";
import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { SiteNavServer as SiteNav } from "@/components/SiteNavServer";
import { buildBreadcrumbLd, buildPageMetadata } from "@/lib/seoMeta";

export const metadata: Metadata = buildPageMetadata({
  title: "Editorial & Medical Review Policy | Health & Mind Atlas",
  description:
    "How Health & Mind Atlas guides are researched, graded, cited, corrected, and reviewed, and what they can and cannot be used for.",
  path: "/editorial-policy",
});

const GRADES = [
  { label: "Supported", cls: "bg-[#10B981] text-[#052E16]", body: "Backed by randomized trials, systematic reviews, or established clinical guidance." },
  { label: "Nuanced / Overhyped", cls: "bg-[#F59E0B] text-[#121212]", body: "Partly true, but the popular version overstates the size, certainty, or applicability of the effect." },
  { label: "Unproven Marketing", cls: "bg-[#F97316] text-[#121212]", body: "Promoted confidently, but no good human evidence supports the claim." },
  { label: "Dangerous Myth", cls: "bg-[#BE123C] text-white", body: "Contradicted by evidence and capable of causing harm if followed." },
] as const;

export default function EditorialPolicyPage() {
  return (
    <main className="min-h-full bg-[#FCFCFA] pb-16 text-[#121212]">
      <JsonLd
        data={[
          buildBreadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Health & Mind Atlas", path: "/health" },
            { name: "Editorial & Medical Review Policy", path: "/editorial-policy" },
          ]),
        ]}
      />
      <SiteNav />
      <div className="mx-auto max-w-3xl px-4 pt-10 sm:px-8">
        <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#2563EB]">
          Health &amp; Mind Atlas
        </div>
        <h1 className="mt-1 font-serif-display text-3xl font-black leading-tight sm:text-4xl">
          Editorial &amp; Medical Review Policy
        </h1>
        <p className="mt-3 text-sm leading-7 text-[#3F3F46]">
          This page explains how our guides are made, how much trust they deserve, and what we do
          when we get something wrong. We would rather be plain about our limits than imply
          authority we do not have.
        </p>

        <section className="mt-8 space-y-3">
          <h2 className="font-serif-display text-2xl font-black">What these guides are, and are not</h2>
          <p className="text-sm leading-7 text-[#27272A]">
            Guides are educational summaries of what public research and public-health guidance say
            about common health claims. They are not medical advice, diagnosis, or treatment, and
            they cannot replace a licensed clinician who knows your history. If you may be having a
            medical emergency, call your local emergency number.
          </p>
        </section>

        <section className="mt-8 space-y-3">
          <h2 className="font-serif-display text-2xl font-black">How a guide is produced</h2>
          <ol className="list-decimal space-y-2 pl-5 text-sm leading-7 text-[#27272A]">
            <li>
              <strong>Topic selection.</strong> We pick topics people actually search for and
              argue about online: supplements, symptoms, routines, and popular advice.
            </li>
            <li>
              <strong>Claim collection.</strong> We note the specific claims made in popular
              videos and articles on the topic.
            </li>
            <li>
              <strong>Evidence comparison.</strong> Each claim is compared with peer-reviewed
              research and public-health guidance and given one of the grades below.
            </li>
            <li>
              <strong>Drafting.</strong> Guides are drafted with AI assistance and then pass
              automated checks. <strong>Unless a guide shows a named clinical reviewer, an
              individual clinician has not reviewed it.</strong>
            </li>
            <li>
              <strong>Citation verification.</strong> Before publication, every reference is
              checked against PubMed, PubMed Central, or Crossref: the identifier must exist and
              the title must match the registry record. Other links must resolve.
            </li>
          </ol>
        </section>

        <section className="mt-8 space-y-3">
          <h2 className="font-serif-display text-2xl font-black">How claims are graded</h2>
          <ul className="space-y-2">
            {GRADES.map((g) => (
              <li key={g.label} className="flex flex-wrap items-start gap-2 rounded-lg border-[1.5px] border-[#18181B] bg-white p-3 text-sm">
                <span className={`shrink-0 rounded-md border-[1.5px] border-[#121212] px-2 py-0.5 text-[11px] font-black uppercase tracking-[0.06em] ${g.cls}`}>
                  {g.label}
                </span>
                <span className="min-w-0 flex-1 leading-6 text-[#27272A]">{g.body}</span>
              </li>
            ))}
          </ul>
          <p className="text-sm leading-7 text-[#27272A]">
            Each grade also carries an evidence strength: high (randomized trials, public-health
            guidance, or meta-analysis), moderate (observational or mechanistic), or low
            (anecdotal).
          </p>
        </section>

        <section className="mt-8 space-y-3">
          <h2 className="font-serif-display text-2xl font-black">Clinician review</h2>
          <p className="text-sm leading-7 text-[#27272A]">
            Where a licensed clinician has reviewed a guide, the page names them with their
            credential and review date. We never display a reviewer who has not actually reviewed
            the page. If you are a licensed clinician and would like to review guides in your
            specialty, please{" "}
            <Link href="/contact" className="font-bold underline decoration-[#E11D48] underline-offset-4">
              contact us
            </Link>
            .
          </p>
        </section>

        <section className="mt-8 space-y-3">
          <h2 className="font-serif-display text-2xl font-black">Corrections</h2>
          <p className="text-sm leading-7 text-[#27272A]">
            If you find an error, a broken source, or a claim you believe is wrong,{" "}
            <Link href="/contact" className="font-bold underline decoration-[#E11D48] underline-offset-4">
              tell us
            </Link>
            . Substantive fixes are recorded publicly in our{" "}
            <Link href="/corrections" className="font-bold underline decoration-[#E11D48] underline-offset-4">
              corrections log
            </Link>
            .
          </p>
        </section>

        <section className="mt-8 space-y-3">
          <h2 className="font-serif-display text-2xl font-black">Independence and funding</h2>
          <p className="text-sm leading-7 text-[#27272A]">
            The site is supported by advertising. Advertisers do not influence which claims are
            examined or how they are graded, and we do not take payment from supplement, device,
            or treatment makers to feature or rate their products.
          </p>
        </section>

        <p className="mt-10 border-t border-[#D4D4D8] pt-5 text-xs text-[#52525B]">
          <Link href="/health" className="font-bold text-[#121212] underline decoration-[#E11D48] underline-offset-4">
            Back to the Health &amp; Mind Atlas
          </Link>{" "}
          ·{" "}
          <Link href="/about#how-we-work" className="font-bold text-[#121212] underline decoration-[#E11D48] underline-offset-4">
            How the wider site works
          </Link>
        </p>
      </div>
    </main>
  );
}
