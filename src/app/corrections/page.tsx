import Link from "next/link";
import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { SiteNavServer as SiteNav } from "@/components/SiteNavServer";
import { HEALTH_CORRECTIONS } from "@/lib/health/corrections";
import { buildBreadcrumbLd, buildPageMetadata } from "@/lib/seoMeta";

export const metadata: Metadata = buildPageMetadata({
  title: "Corrections Log | Health & Mind Atlas",
  description:
    "A public record of corrections made to Health & Mind Atlas guides, including citation fixes and removed material.",
  path: "/corrections",
});

export default function CorrectionsPage() {
  return (
    <main className="min-h-full bg-[#FCFCFA] pb-16 text-[#121212]">
      <JsonLd
        data={[
          buildBreadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Health & Mind Atlas", path: "/health" },
            { name: "Corrections Log", path: "/corrections" },
          ]),
        ]}
      />
      <SiteNav />
      <div className="mx-auto max-w-3xl px-4 pt-10 sm:px-8">
        <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#E11D48]">
          Transparency
        </div>
        <h1 className="mt-1 font-serif-display text-3xl font-black leading-tight sm:text-4xl">
          Corrections Log
        </h1>
        <p className="mt-3 text-sm leading-7 text-[#3F3F46]">
          When we correct a guide, a source, or a claim, it is recorded here, newest first. See our{" "}
          <Link href="/editorial-policy" className="font-bold underline decoration-[#E11D48] underline-offset-4">
            editorial policy
          </Link>{" "}
          for how guides are made, or{" "}
          <Link href="/contact" className="font-bold underline decoration-[#E11D48] underline-offset-4">
            report an error
          </Link>
          .
        </p>
        <ol className="mt-8 space-y-4">
          {HEALTH_CORRECTIONS.map((c) => (
            <li
              key={`${c.date}-${c.title}`}
              className="rounded-xl border-2 border-[#18181B] bg-white p-5 shadow-[3px_3px_0px_#18181B]"
            >
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#52525B]">
                <time dateTime={c.date}>{c.date}</time>
                {c.guidesAffected ? <span>· {c.guidesAffected} guides</span> : null}
              </div>
              <h2 className="mt-1 font-serif-display text-xl font-black leading-snug">{c.title}</h2>
              <p className="mt-2 text-sm leading-7 text-[#27272A]">{c.detail}</p>
            </li>
          ))}
        </ol>
      </div>
    </main>
  );
}
