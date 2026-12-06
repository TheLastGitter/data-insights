# Mimicry App Intelligence — Architecture & Expansion Plan

## Overview
**Mimicry** (`/mimicry` and `/mimicry/[slug]`) is a free, source-verified product teardown and challenger-blueprint intelligence vertical inside **Navigators Insights** (`insights.navigatorslab.com`).

## Strict 3-Condition Qualification Gate
Every application admitted to the Mimicry Master Inventory and teardown pipeline MUST pass all three conditions (verified in `src/lib/mimicry.test.ts`):
1. **Scale Floor:** `>= 1,000,000` users **OR** `>= 500,000` verified downloads.
2. **Recognizability:** Widely adopted consumer or prosumer app with active public store review history.
3. **Revenue Floor:** `>= \$200,000` annual revenue to unlimited, transparently labeled by basis (`SEC Filing / Reported`, `Company Reported`, or `Analyst Estimate`).

## Launch Scope (Wave 1)
- **Master Qualified Inventory:** `100` famous apps spanning 8 categories (`Productivity & Notes`, `Finance & Investing`, `Health, Fitness & Wellness`, `Language & Education`, `Dating & Social`, `Media, Audio & Reading`, `Creator, Photo & Video`, `Travel, Mobility & Utility`).
- **Flagship Deep-Dive Teardowns:** `24` ultra-detailed dossiers (3 per category), each grounded in:
  - Live Apple iTunes Lookup telemetry & `6,800+` sampled recent App Store reviews (`2,780+` real dated 1–3★ critical reviews) plus live Google Play install brackets.
  - `5–7` audited weakness clusters categorized across `Critical Churn Driver`, `Monetization Backlash`, `UX & Reliability`, and `Trust & Privacy Risk`.
  - `5–6` real dated critical user review snapshots.
  - A named **Proposed Challenger App** blueprint with `6–8` concrete 1-to-1 engineering & product solutions + dynamic inline architecture schematic (`MimicryBlueprintSvg`).
  - **Dual Strategic Advisory:**
    - **Part A — Insights & Roadmap for Existing Developers** (`0–30 Days`, `30–90 Days`, `90–180 Days` horizons, revenue protection, risk of inaction, KPIs).
    - **Part B — Advice for New Developers** (entry wedges, architecture/cost pitfalls to avoid, distribution moats, first 14-day validation steps).
  - `>= 5` live-verified external sources locked in `src/lib/mimicry/sources-verified.json` via `npm run mimicry:verify-sources`.
  - Bespoke `1440×810` text-free editorial hero photography (`public/mimicry/heroes/hero-<slug>.jpg` + `public/mimicry/mimicry-hub-hero.jpg`).
  - Per-teardown moderated community discussion (`GET`/`POST /api/mimicry/[slug]/comments`).

## Zero-Worker-Bloat Static Assets Architecture
Following the Health Atlas pattern, teardown batch payloads live in `public/mimicry/catalog/batches/batch-01.json` and `public/mimicry/catalog/hub-index.json`, loaded at runtime via Cloudflare `env.ASSETS` (with local `fs` fallback for tests/dev). Only the tiny `src/lib/mimicry/shippedManifest.json` enters the Worker bundle.

## Expansion Cadence (Waves 2–4)
The remaining `76` apps in `MIMICRY_MASTER_INVENTORY` ship cleanly as `batch-02.json` through `batch-04.json` (~24–26 apps per wave) with zero route changes — simply run `npm run mimicry:index` and `npm run mimicry:verify-sources`.
