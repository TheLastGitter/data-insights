import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { MIMICRY_MASTER_INVENTORY } from "./mimicry/inventoryBlueprint";
import { MIMICRY_CATEGORIES } from "./mimicry/taxonomy";
import { loadAllStaticMimicryDossiersSync } from "./mimicry/diskLoader";
import {
  getMasterInventoryWithStatus,
  hasStaticMimicrySlug,
  loadMimicryDossierBySlug,
  loadMimicryHubIndex,
} from "./mimicry/registry";
import { filterMimicryCards, computeWeaknessScorecard } from "./mimicry/hubSearch";
import { normalizeMimicryTag } from "./mimicry/comments";

const ROOT = process.cwd();
const DOSSIERS = loadAllStaticMimicryDossiersSync(ROOT);

test("Mimicry Master Inventory contains 100 unique apps meeting all 3 qualification gates", () => {
  assert.equal(MIMICRY_MASTER_INVENTORY.length, 100);
  const slugs = new Set<string>();
  const names = new Set<string>();
  const challengers = new Set<string>();
  const validCats = new Set(MIMICRY_CATEGORIES.map((c) => c.id));

  for (const item of MIMICRY_MASTER_INVENTORY) {
    assert.ok(!slugs.has(item.slug), `Duplicate inventory slug: ${item.slug}`);
    slugs.add(item.slug);
    assert.ok(!names.has(item.appName), `Duplicate inventory appName: ${item.appName}`);
    names.add(item.appName);
    assert.ok(
      !challengers.has(item.proposedChallengerName),
      `Duplicate challenger concept name: ${item.proposedChallengerName}`,
    );
    challengers.add(item.proposedChallengerName);
    assert.ok(validCats.has(item.categoryId), `Invalid categoryId on ${item.slug}`);

    const scalePasses =
      (item.scaleKind === "users" && item.scaleMetricCount >= 1_000_000) ||
      (item.scaleKind === "downloads" && item.scaleMetricCount >= 500_000);
    assert.ok(
      scalePasses,
      `${item.slug} fails scale gate (${item.scaleKind}: ${item.scaleMetricCount})`,
    );
    assert.ok(
      item.revenueAnnualUsdFloor >= 200_000,
      `${item.slug} fails revenue gate (${item.revenueAnnualUsdFloor})`,
    );
  }
});

test("Mimicry ships >= 24 flagship teardowns spanning all 8 categories with full dual advisory", async () => {
  assert.ok(DOSSIERS.length >= 24, `Expected >= 24 dossiers, got ${DOSSIERS.length}`);

  const catCounts = new Map<string, number>();
  const seoTitles = new Set<string>();

  for (const d of DOSSIERS) {
    catCounts.set(d.categoryId, (catCounts.get(d.categoryId) ?? 0) + 1);
    assert.ok(hasStaticMimicrySlug(d.slug), `Manifest missing shipped slug: ${d.slug}`);

    // Qualification gates
    const scalePasses =
      (d.qualification.scaleKind === "users" && d.qualification.scaleMetricCount >= 1_000_000) ||
      (d.qualification.scaleKind === "downloads" && d.qualification.scaleMetricCount >= 500_000);
    assert.ok(scalePasses, `${d.slug} failed scale gate`);
    assert.ok(d.qualification.revenueAnnualUsdFloor >= 200_000, `${d.slug} failed revenue gate`);

    // SEO craft
    assert.ok(
      d.seoTitle.length >= 20 && d.seoTitle.length <= 60,
      `${d.slug} seoTitle length out of bounds (${d.seoTitle.length})`,
    );
    assert.ok(!d.seoTitle.includes("...") && !d.seoTitle.includes("…"), `${d.slug} ellipsis in seoTitle`);
    assert.ok(!seoTitles.has(d.seoTitle), `Duplicate seoTitle: ${d.seoTitle}`);
    seoTitles.add(d.seoTitle);

    assert.ok(
      d.metaDescription.length >= 115 && d.metaDescription.length <= 158,
      `${d.slug} metaDescription out of bounds (${d.metaDescription.length})`,
    );
    assert.match(d.metaDescription, /[.!?]$/);

    // Depth & zero shortcuts
    assert.equal(d.shortSteps.length, 4, `${d.slug} must have 4 shortSteps`);
    assert.ok(d.whatItDoesAndWhyItWon.length >= 3, `${d.slug} needs >= 3 overview paragraphs`);
    assert.ok(d.weaknesses.length >= 5, `${d.slug} needs >= 5 weakness clusters`);
    assert.ok(d.reviewSnapshots.length >= 5, `${d.slug} needs >= 5 real review snapshots`);
    assert.ok(d.challenger.proposedName.length >= 3, `${d.slug} needs challenger proposedName`);
    assert.ok(d.challenger.solutions.length >= 6, `${d.slug} needs >= 6 mapped solutions`);
    assert.ok(
      d.advisoryForExistingDevelopers.length >= 5,
      `${d.slug} needs >= 5 existing-dev advisories`,
    );
    assert.ok(
      d.advisoryForNewDevelopers.length >= 5,
      `${d.slug} needs >= 5 new-dev advisories`,
    );
    assert.ok(d.sources.length >= 5, `${d.slug} needs >= 5 verified sources`);

    const scorecard = computeWeaknessScorecard(d.weaknesses);
    assert.equal(scorecard.total, d.weaknesses.length);
  }

  for (const cat of MIMICRY_CATEGORIES) {
    assert.ok(
      (catCounts.get(cat.id) ?? 0) >= 3,
      `Category ${cat.id} must have >= 3 flagship teardowns`,
    );
  }

  // Registry async loader parity
  const hub = await loadMimicryHubIndex();
  assert.equal(hub.totalShipped, DOSSIERS.length);
  assert.equal(hub.cards.length, DOSSIERS.length);
  const sample = await loadMimicryDossierBySlug("notion");
  assert.equal(sample?.appName, "Notion");
  assert.equal(sample?.challenger.proposedName, "SlateLocal");

  const filtered = filterMimicryCards(hub.cards, "SlateLocal", "productivity-notes");
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0]?.slug, "notion");

  const invStatus = getMasterInventoryWithStatus();
  assert.equal(invStatus.filter((i) => i.status === "teardown-live").length, DOSSIERS.length);
});

test("Every Mimicry external source URL is verified in sources-verified.json lockfile", () => {
  const lockPath = path.join(ROOT, "src", "lib", "mimicry", "sources-verified.json");
  assert.ok(fs.existsSync(lockPath), "Missing src/lib/mimicry/sources-verified.json — run npm run mimicry:verify-sources");
  const lock = JSON.parse(fs.readFileSync(lockPath, "utf8")) as {
    refs: Record<string, { status: string }>;
  };

  for (const d of DOSSIERS) {
    for (const s of d.sources) {
      const rec = lock.refs[s.url];
      assert.ok(rec, `Unverified Mimicry source URL on ${d.slug}: ${s.url}`);
      assert.ok(
        rec.status === "verified" || rec.status === "archived",
        `Failing Mimicry source URL on ${d.slug}: ${s.url} (status=${rec.status})`,
      );
    }
  }
});

test("Mimicry hub hero and all 24 teardown heroes exist as valid non-truncated JPEGs", () => {
  const paths = [
    path.join(ROOT, "public", "mimicry", "mimicry-hub-hero.jpg"),
    ...DOSSIERS.map((d) => path.join(ROOT, "public", ...d.heroImageUrl.replace(/^\/+/, "").split("/"))),
  ];

  for (const p of paths) {
    assert.ok(fs.existsSync(p), `Missing Mimicry hero image: ${p}`);
    const buf = fs.readFileSync(p);
    assert.ok(buf.length >= 15_000, `Hero image suspiciously small (${buf.length} bytes): ${p}`);
    assert.equal(buf[0], 0xff, `Missing JPEG SOI 0xFF in ${p}`);
    assert.equal(buf[1], 0xd8, `Missing JPEG SOI 0xD8 in ${p}`);
    assert.equal(buf[buf.length - 2], 0xff, `Missing JPEG EOI 0xFF in ${p}`);
    assert.equal(buf[buf.length - 1], 0xd9, `Missing JPEG EOI 0xD9 in ${p}`);
  }
});

test("normalizeMimicryTag falls back safely on unknown input", () => {
  assert.equal(normalizeMimicryTag("Builder / Founder Note"), "Builder / Founder Note");
  assert.equal(normalizeMimicryTag("Switched Away"), "Switched Away");
  assert.equal(normalizeMimicryTag("unknown-tag"), "Current User Pain");
});
