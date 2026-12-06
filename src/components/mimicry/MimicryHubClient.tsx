"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MIMICRY_CATEGORIES,
  mimicryCategoryMetaFor,
} from "@/lib/mimicry/taxonomy";
import { filterMimicryCards, type MimicryHubCard } from "@/lib/mimicry/hubSearch";
import type { MimicryCategoryId, MimicryInventoryItem } from "@/lib/mimicry/types";

type InventoryWithStatus = MimicryInventoryItem & {
  status: "teardown-live" | "queued-inventory";
};

const INVENTORY_PAGE_SIZE = 25;

export function MimicryHubClient({
  cards,
  inventory,
  stats,
  initialCategory = "all",
  initialQuery = "",
}: {
  cards: MimicryHubCard[];
  inventory: InventoryWithStatus[];
  stats: {
    totalShipped: number;
    totalInventory: number;
    totalWeaknessesAudited: number;
    totalReviewsSampled: number;
    totalSolutionsMapped: number;
    totalSourcesVerified: number;
  };
  initialCategory?: MimicryCategoryId | "all";
  initialQuery?: string;
}) {
  const router = useRouter();
  const [category, setCategory] = useState<MimicryCategoryId | "all">(initialCategory);
  const [query, setQuery] = useState(initialQuery);
  const [invFilter, setInvFilter] = useState<"all" | "teardown-live" | "queued-inventory">("all");
  const [invPage, setInvPage] = useState(1);

  const filteredCards = useMemo(
    () => filterMimicryCards(cards, query, category),
    [cards, query, category],
  );

  const filteredInventory = useMemo(() => {
    const q = query.trim().toLowerCase();
    return inventory.filter((item) => {
      if (category !== "all" && item.categoryId !== category) return false;
      if (invFilter !== "all" && item.status !== invFilter) return false;
      if (!q) return true;
      return (
        item.appName.toLowerCase().includes(q) ||
        item.publisher.toLowerCase().includes(q) ||
        item.proposedChallengerName.toLowerCase().includes(q) ||
        item.topKnownWeakness.toLowerCase().includes(q)
      );
    });
  }, [inventory, category, invFilter, query]);

  const invTotalPages = Math.max(1, Math.ceil(filteredInventory.length / INVENTORY_PAGE_SIZE));
  const safeInvPage = Math.min(invPage, invTotalPages);
  const pagedInventory = filteredInventory.slice(
    (safeInvPage - 1) * INVENTORY_PAGE_SIZE,
    safeInvPage * INVENTORY_PAGE_SIZE,
  );

  const countByCat = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of cards) map[c.categoryId] = (map[c.categoryId] ?? 0) + 1;
    return map;
  }, [cards]);

  function selectCategory(next: MimicryCategoryId | "all") {
    setCategory(next);
    setInvPage(1);
    const params = new URLSearchParams();
    if (next !== "all") params.set("cat", next);
    if (query.trim()) params.set("q", query.trim());
    const qs = params.toString();
    router.replace(qs ? `/mimicry?${qs}` : "/mimicry", { scroll: false });
  }

  return (
    <div className="space-y-12">
      {/* HERO STAGE */}
      <section className="rounded-2xl border-2 border-[#18181B] bg-white p-5 shadow-[6px_6px_0px_#18181B] sm:p-8">
        <div className="grid items-center gap-7 lg:grid-cols-[1.12fr_0.88fr]">
          <div>
            <div className="inline-flex flex-wrap items-center gap-2">
              <span className="rounded-full border-[1.5px] border-[#18181B] bg-[#121212] px-3 py-1 text-[10.5px] font-black uppercase tracking-[0.18em] text-[#F3D27A]">
                MIMICRY · APP INTELLIGENCE
              </span>
              <span className="rounded-full border-[1.5px] border-[#18181B] bg-[#ECFDF5] px-2.5 py-1 text-[10.5px] font-extrabold text-[#047857]">
                100% Free &amp; Source-Verified
              </span>
            </div>

            <h1 className="mt-3.5 font-serif-display text-3xl font-black leading-[1.06] tracking-tight text-[#121212] sm:text-5xl">
              Reverse-Engineering Famous Apps From Real User Pain
            </h1>

            <p className="mt-3.5 max-w-2xl text-sm leading-6 text-[#3F3F46] sm:text-[15.5px] sm:leading-7">
              We audit famous apps generating <strong className="text-[#121212]">$200K+ to billions</strong> with{" "}
              <strong className="text-[#121212]">1M+ users or 500K+ downloads</strong>, mine live App Store &amp;
              Google Play reviews for their real weaknesses, blueprint a named challenger app with
              concrete solutions, and advise both{" "}
              <strong className="text-[#121212]">existing developers</strong> and{" "}
              <strong className="text-[#121212]">new builders</strong>.
            </p>

            {/* 3 Qualification Gates */}
            <div className="mt-5 grid gap-2.5 sm:grid-cols-3">
              <div className="rounded-lg border-[1.5px] border-[#18181B] bg-[#FCFCFA] px-3 py-2.5">
                <div className="text-[10px] font-black uppercase tracking-[0.14em] text-[#2563EB]">
                  Gate 01 · Scale
                </div>
                <div className="mt-0.5 text-xs font-extrabold text-[#121212]">
                  1M+ Users or 500K+ Downloads
                </div>
              </div>
              <div className="rounded-lg border-[1.5px] border-[#18181B] bg-[#FCFCFA] px-3 py-2.5">
                <div className="text-[10px] font-black uppercase tracking-[0.14em] text-[#059669]">
                  Gate 02 · Revenue
                </div>
                <div className="mt-0.5 text-xs font-extrabold text-[#121212]">
                  $200K/yr to Unlimited
                </div>
              </div>
              <div className="rounded-lg border-[1.5px] border-[#18181B] bg-[#FCFCFA] px-3 py-2.5">
                <div className="text-[10px] font-black uppercase tracking-[0.14em] text-[#E11D48]">
                  Gate 03 · Proof
                </div>
                <div className="mt-0.5 text-xs font-extrabold text-[#121212]">
                  Live Reviews + Verified Filings
                </div>
              </div>
            </div>

            {/* Live Stats Strip */}
            <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-[#E4E4E7] pt-4 sm:grid-cols-4">
              <div>
                <dt className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#52525B]">
                  Qualified Inventory
                </dt>
                <dd className="tnum mt-0.5 font-serif-display text-2xl font-black text-[#121212]">
                  {stats.totalInventory}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#52525B]">
                  Deep Teardowns
                </dt>
                <dd className="tnum mt-0.5 font-serif-display text-2xl font-black text-[#2563EB]">
                  {stats.totalShipped}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#52525B]">
                  Reviews Sampled
                </dt>
                <dd className="tnum mt-0.5 font-serif-display text-2xl font-black text-[#059669]">
                  {stats.totalReviewsSampled.toLocaleString()}+
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#52525B]">
                  Mapped Solutions
                </dt>
                <dd className="tnum mt-0.5 font-serif-display text-2xl font-black text-[#121212]">
                  {stats.totalSolutionsMapped}
                </dd>
              </div>
            </dl>
          </div>

          <figure className="overflow-hidden rounded-xl border-2 border-[#18181B] bg-[#F3F2EC] shadow-[4px_4px_0px_#18181B]">
            <div className="aspect-[16/9] w-full overflow-hidden">
              <img
                src="/mimicry/mimicry-hub-hero.jpg"
                alt="Architectural exploded model representing app teardown analysis and challenger product design"
                width={1440}
                height={810}
                className="h-full w-full object-cover"
              />
            </div>
            <figcaption className="flex items-center justify-between border-t-2 border-[#18181B] bg-[#FCFCFA] px-3.5 py-2 text-[11px] font-semibold text-[#52525B]">
              <span>8 Categories · {stats.totalSourcesVerified} Verified Sources</span>
              <a
                href="#master-inventory"
                className="font-extrabold text-[#121212] underline decoration-[#2563EB] decoration-2 underline-offset-4 hover:text-[#2563EB]"
              >
                Jump to 100-App Inventory ↓
              </a>
            </figcaption>
          </figure>
        </div>
      </section>

      {/* SEARCH & CATEGORY FILTER BAR */}
      <section aria-label="Filter Mimicry teardowns" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-xl">
            <label htmlFor="mimicry-search" className="sr-only">
              Search apps, weaknesses, or challenger concepts
            </label>
            <input
              id="mimicry-search"
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setInvPage(1);
              }}
              placeholder="Search app (Notion, Tinder, CapCut), pain point (offline, cancel fee), or challenger..."
              className="w-full rounded-xl border-2 border-[#18181B] bg-white px-4 py-3 text-sm font-medium text-[#121212] shadow-[3px_3px_0px_#18181B] placeholder:text-[#71717A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>
          <div className="flex items-center gap-2 text-xs font-bold text-[#52525B]">
            <span>
              Showing <strong className="text-[#121212]">{filteredCards.length}</strong> of{" "}
              {cards.length} flagship teardowns
            </span>
            {(category !== "all" || query.trim()) && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  selectCategory("all");
                }}
                className="cursor-pointer rounded-full border border-[#18181B] bg-[#F3F2EC] px-3 py-1 text-[11px] font-extrabold text-[#121212] hover:bg-[#121212] hover:text-white"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => selectCategory("all")}
            aria-pressed={category === "all"}
            className={`cursor-pointer rounded-full border-[1.5px] px-3.5 py-1.5 text-xs font-extrabold transition ${
              category === "all"
                ? "border-[#18181B] bg-[#121212] text-white shadow-[2px_2px_0px_#2563EB]"
                : "border-[#18181B] bg-white text-[#121212] hover:bg-[#F3F2EC]"
            }`}
          >
            All Categories ({cards.length})
          </button>
          {MIMICRY_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => selectCategory(cat.id)}
                aria-pressed={active}
                className={`cursor-pointer rounded-full border-[1.5px] px-3.5 py-1.5 text-xs font-extrabold transition ${
                  active
                    ? "border-[#18181B] bg-[#121212] text-white shadow-[2px_2px_0px_#2563EB]"
                    : "border-[#18181B] bg-white text-[#121212] hover:bg-[#F3F2EC]"
                }`}
              >
                {cat.shortLabel} ({countByCat[cat.id] ?? 0})
              </button>
            );
          })}
        </div>
      </section>

      {/* FLAGSHIP DEEP-DIVE TEARDOWNS GRID */}
      <section aria-labelledby="flagship-teardowns-heading">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-2 border-b-2 border-[#18181B] pb-3">
          <div>
            <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#E11D48]">
              FLAGSHIP FORENSIC TEARDOWNS
            </div>
            <h2
              id="flagship-teardowns-heading"
              className="mt-1 font-serif-display text-2xl font-black text-[#121212] sm:text-3xl"
            >
              {category === "all"
                ? "24 Famous Apps Dissected — With Named Challenger Blueprints"
                : `${mimicryCategoryMetaFor(category).label} Teardowns`}
            </h2>
          </div>
          <span className="text-xs font-semibold text-[#52525B]">
            Each dossier includes live store reviews + advice for existing &amp; new developers
          </span>
        </div>

        {filteredCards.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-[#A1A1AA] bg-white p-10 text-center">
            <p className="font-serif-display text-xl font-black text-[#121212]">
              No teardowns matched &ldquo;{query}&rdquo;
            </p>
            <p className="mt-1 text-sm text-[#52525B]">
              Check the 100-App Master Inventory table below or clear your search filter.
            </p>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredCards.map((card) => {
              const catMeta = mimicryCategoryMetaFor(card.categoryId);
              return (
                <article
                  key={card.slug}
                  className="group flex flex-col overflow-hidden rounded-xl border-2 border-[#18181B] bg-white shadow-[4px_4px_0px_#18181B] transition hover:-translate-y-1 hover:shadow-[6px_6px_0px_#18181B]"
                >
                  <Link href={`/mimicry/${card.slug}`} className="block">
                    <div className="relative aspect-[16/9] w-full overflow-hidden border-b-2 border-[#18181B] bg-[#F3F2EC]">
                      <img
                        src={card.hero}
                        alt={card.heroAlt}
                        loading="lazy"
                        width={1440}
                        height={810}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                      />
                      <span
                        className="absolute left-3 top-3 rounded-md border-[1.5px] border-[#18181B] bg-white/95 px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.12em] text-[#121212]"
                      >
                        {catMeta.shortLabel}
                      </span>
                      <span className="tnum absolute right-3 top-3 rounded-md border-[1.5px] border-[#18181B] bg-[#121212] px-2.5 py-1 text-[10.5px] font-extrabold text-[#F3D27A]">
                        ★ {card.iosRating.toFixed(2)} iOS
                      </span>
                    </div>
                  </Link>

                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-black uppercase tracking-[0.14em] text-[#52525B]">
                        {card.appName} · {card.publisher}
                      </span>
                      <span className="tnum text-[11px] font-bold text-[#52525B]">
                        {card.readMinutes} min read
                      </span>
                    </div>

                    <h3 className="mt-2 font-serif-display text-xl font-black leading-snug text-[#121212] group-hover:text-[#2563EB]">
                      <Link href={`/mimicry/${card.slug}`}>{card.headline}</Link>
                    </h3>

                    <p className="mt-2 line-clamp-2 text-xs leading-5 text-[#3F3F46]">
                      {card.subtitle}
                    </p>

                    {/* Verified Qualification Pills */}
                    <div className="mt-3.5 space-y-1.5 rounded-lg border border-[#E4E4E7] bg-[#FCFCFA] p-2.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#52525B]">Scale</span>
                        <span className="tnum text-right font-extrabold text-[#121212]">
                          {card.usersOrDownloadsLabel.split("·")[0]?.trim()}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#52525B]">Revenue</span>
                        <span className="tnum text-right font-extrabold text-[#047857]">
                          {card.revenueLabel.replace(/\s*\([^)]*\)/, "")}
                        </span>
                      </div>
                    </div>

                    {/* Top Pain Callout */}
                    <div className="mt-3 text-[11.5px] leading-5 text-[#3F3F46]">
                      <span className="font-black uppercase tracking-[0.08em] text-[#E11D48]">
                        Top Crack:{" "}
                      </span>
                      {card.topWeaknessTitle}
                    </div>

                    {/* Proposed Challenger Footer Strip */}
                    <div className="mt-auto pt-4">
                      <Link
                        href={`/mimicry/${card.slug}`}
                        className="flex items-center justify-between rounded-lg border-[1.5px] border-[#18181B] bg-[#121212] px-3.5 py-2.5 text-white transition group-hover:bg-[#2563EB]"
                      >
                        <div>
                          <div className="text-[9.5px] font-bold uppercase tracking-[0.16em] text-[#F3D27A]">
                            Proposed Challenger App
                          </div>
                          <div className="text-sm font-black">{card.proposedChallengerName}</div>
                        </div>
                        <span className="text-xs font-extrabold">
                          {card.solutionsCount} Fixes →
                        </span>
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 100-APP QUALIFIED MASTER INVENTORY */}
      <section
        id="master-inventory"
        aria-labelledby="master-inventory-heading"
        className="rounded-2xl border-2 border-[#18181B] bg-white p-5 shadow-[5px_5px_0px_#18181B] sm:p-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-[#18181B] pb-4">
          <div>
            <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#059669]">
              QUALIFIED MASTER INVENTORY ({stats.totalInventory} APPS)
            </div>
            <h2
              id="master-inventory-heading"
              className="mt-1 font-serif-display text-2xl font-black text-[#121212] sm:text-3xl"
            >
              Every Qualified App Across All 8 Categories
            </h2>
            <p className="mt-1 text-xs leading-5 text-[#52525B]">
              Every listed app clears all three Mimicry thresholds: 1M+ users or 500K+ downloads,
              recognized category leader, and $200K+/yr documented or analyst-estimated revenue.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", `All (${inventory.length})`],
                ["teardown-live", `Live Teardowns (${stats.totalShipped})`],
                [
                  "queued-inventory",
                  `Queued (${inventory.length - stats.totalShipped})`,
                ],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setInvFilter(val);
                  setInvPage(1);
                }}
                aria-pressed={invFilter === val}
                className={`cursor-pointer rounded-full border-[1.5px] px-3 py-1.5 text-[11px] font-extrabold transition ${
                  invFilter === val
                    ? "border-[#18181B] bg-[#121212] text-white"
                    : "border-[#18181B] bg-[#FCFCFA] text-[#121212] hover:bg-[#F3F2EC]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Mobile-friendly card stack (< md) so 6 columns never compress on narrow phones */}
        <div className="mt-5 space-y-3 md:hidden">
          {pagedInventory.map((item) => {
            const cat = mimicryCategoryMetaFor(item.categoryId);
            return (
              <article
                key={item.slug}
                className="rounded-xl border-[1.5px] border-[#18181B] bg-[#FCFCFA] p-4 text-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-black text-[#121212]">{item.appName}</div>
                    <div className="mt-0.5 text-[11px] text-[#52525B]">
                      {item.publisher} · {cat.shortLabel}
                    </div>
                  </div>
                  {item.status === "teardown-live" ? (
                    <Link
                      href={`/mimicry/${item.slug}`}
                      className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md border-[1.5px] border-[#18181B] bg-[#121212] px-3 py-1.5 text-[11px] font-extrabold text-white transition hover:bg-[#2563EB]"
                    >
                      Read →
                    </Link>
                  ) : (
                    <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md border border-[#D4D4D8] bg-[#F4F4F5] px-2.5 py-1 text-[10.5px] font-bold text-[#52525B]">
                      Queued
                    </span>
                  )}
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-[#E4E4E7] bg-white p-2.5 text-[11px]">
                  <div>
                    <dt className="font-bold text-[#52525B]">Scale</dt>
                    <dd className="tnum mt-0.5 font-semibold text-[#121212]">
                      {item.usersOrDownloadsLabel}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-bold text-[#52525B]">Revenue ({item.revenueBasis})</dt>
                    <dd className="tnum mt-0.5 font-bold text-[#047857]">{item.revenueLabel}</dd>
                  </div>
                </dl>

                <p className="mt-2.5 leading-5 text-[#3F3F46]">
                  <strong className="text-[#BE123C]">Pain: </strong>
                  {item.topKnownWeakness}
                </p>
                <div className="mt-2 text-[11.5px] font-black text-[#121212]">
                  Challenger Concept:{" "}
                  <span className="text-[#2563EB]">{item.proposedChallengerName}</span>
                </div>
              </article>
            );
          })}
        </div>

        {/* Desktop & Tablet structured table (>= md) */}
        <div className="mt-5 hidden overflow-x-auto md:block">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b-2 border-[#18181B] bg-[#F3F2EC] text-[10.5px] font-black uppercase tracking-[0.12em] text-[#121212]">
                <th className="px-3 py-3">App &amp; Category</th>
                <th className="px-3 py-3">Verified Scale</th>
                <th className="px-3 py-3">Revenue Tier</th>
                <th className="px-3 py-3">Primary Audited Weakness</th>
                <th className="px-3 py-3">Challenger Concept</th>
                <th className="px-3 py-3 text-right">Dossier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7]">
              {pagedInventory.map((item) => {
                const cat = mimicryCategoryMetaFor(item.categoryId);
                return (
                  <tr key={item.slug} className="hover:bg-[#FCFCFA]">
                    <td className="px-3 py-3 align-top">
                      <div className="font-extrabold text-[#121212]">{item.appName}</div>
                      <div className="mt-0.5 text-[11px] text-[#52525B]">
                        {item.publisher} · {cat.shortLabel}
                      </div>
                    </td>
                    <td className="tnum px-3 py-3 align-top font-semibold text-[#27272A]">
                      {item.usersOrDownloadsLabel}
                    </td>
                    <td className="tnum px-3 py-3 align-top">
                      <div className="font-bold text-[#047857]">{item.revenueLabel}</div>
                      <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#71717A]">
                        {item.revenueBasis}
                      </div>
                    </td>
                    <td className="max-w-xs px-3 py-3 align-top leading-5 text-[#3F3F46]">
                      {item.topKnownWeakness}
                    </td>
                    <td className="px-3 py-3 align-top font-black text-[#121212]">
                      {item.proposedChallengerName}
                    </td>
                    <td className="px-3 py-3 align-top text-right">
                      {item.status === "teardown-live" ? (
                        <Link
                          href={`/mimicry/${item.slug}`}
                          className="inline-flex items-center whitespace-nowrap rounded-md border-[1.5px] border-[#18181B] bg-[#121212] px-3 py-1.5 text-[11px] font-extrabold text-white transition hover:bg-[#2563EB]"
                        >
                          Read →
                        </Link>
                      ) : (
                        <span className="inline-flex items-center whitespace-nowrap rounded-md border border-[#D4D4D8] bg-[#F4F4F5] px-2.5 py-1 text-[10.5px] font-bold text-[#52525B]">
                          Queued
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {invTotalPages > 1 ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E4E7] pt-4 text-xs">
            <span className="tnum font-semibold text-[#52525B]">
              Page {safeInvPage} of {invTotalPages} ({filteredInventory.length} qualified apps)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safeInvPage <= 1}
                onClick={() => setInvPage((p) => Math.max(1, p - 1))}
                className="cursor-pointer rounded-lg border-[1.5px] border-[#18181B] bg-white px-3 py-1.5 font-extrabold text-[#121212] hover:bg-[#F3F2EC] disabled:cursor-not-allowed disabled:opacity-40"
              >
                ← Prev
              </button>
              <button
                type="button"
                disabled={safeInvPage >= invTotalPages}
                onClick={() => setInvPage((p) => Math.min(invTotalPages, p + 1))}
                className="cursor-pointer rounded-lg border-[1.5px] border-[#18181B] bg-white px-3 py-1.5 font-extrabold text-[#121212] hover:bg-[#F3F2EC] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next →
              </button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
