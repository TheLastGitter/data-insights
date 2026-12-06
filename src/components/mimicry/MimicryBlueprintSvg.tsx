import type { MimicryDossier } from "@/lib/mimicry/types";
import { computeWeaknessScorecard } from "@/lib/mimicry/hubSearch";

function clipSvgText(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  const slice = clean.slice(0, maxChars - 1);
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace >= Math.floor(maxChars * 0.5) ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[,;:(\-–—\s]+$/, "").trimEnd()}…`;
}

function wrapSvgLines(text: string, maxChars: number, maxLines = 2): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  let i = 0;
  for (; i < words.length; i++) {
    const w = words[i]!;
    const candidate = cur ? `${cur} ${w}` : w;
    if (candidate.length <= maxChars) {
      cur = candidate;
      continue;
    }
    if (lines.length >= maxLines - 1) break;
    if (cur) lines.push(cur);
    cur = w.length > maxChars ? w.slice(0, maxChars) : w;
  }
  if (cur) {
    if (i < words.length) {
      let last = cur;
      while (last.length + 1 > maxChars && last.includes(" ")) {
        last = last.slice(0, last.lastIndexOf(" "));
      }
      lines.push(`${last.replace(/[,;:(\-–—\s]+$/, "")}…`);
    } else {
      lines.push(cur);
    }
  }
  return lines.slice(0, maxLines);
}

/**
 * Deterministic editorial architecture blueprint SVG mapping:
 * Incumbent Weakness Clusters -> Challenger Product Solutions -> Dual-Developer Strategic Moves.
 */
export function MimicryBlueprintSvg({ dossier }: { dossier: MimicryDossier }) {
  const scorecard = computeWeaknessScorecard(dossier.weaknesses);
  const total = Math.max(1, scorecard.total);
  const barW = 230;
  const wChurn = Math.round((scorecard.criticalChurn / total) * barW);
  const wPay = Math.round((scorecard.monetizationBacklash / total) * barW);
  const wUx = Math.round((scorecard.uxReliability / total) * barW);
  const wTrust = Math.max(0, barW - wChurn - wPay - wUx);

  const topWeaknesses = dossier.weaknesses.slice(0, 3);
  const topSolutions = dossier.challenger.solutions.slice(0, 3);
  const quickFix =
    dossier.advisoryForExistingDevelopers[0]?.initiative ??
    "Repair top churn driver in 30 days";
  const newWedge = dossier.challenger.targetWedge;
  const heading = clipSvgText(
    `${dossier.appName.toUpperCase()} TEARDOWN → ${dossier.challenger.proposedName.toUpperCase()} ARCHITECTURE BLUEPRINT`,
    74,
  );

  return (
    <figure className="overflow-hidden rounded-xl border-2 border-[#18181B] bg-[#0b1324] text-white shadow-[4px_4px_0px_#18181B]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
        <span className="text-[10.5px] font-bold uppercase tracking-[0.2em] text-[#F3D27A]">
          Mimicry Architecture Schematic · Pain → Solution → Strategy
        </span>
        <span className="text-[11px] text-white/60">
          {dossier.weaknesses.length} Audited Weaknesses → {dossier.challenger.solutions.length}{" "}
          Mapped Solutions
        </span>
      </div>
      <div className="overflow-x-auto p-4 sm:p-6">
        <svg
          viewBox="0 0 880 356"
          role="img"
          aria-label={`Product teardown architecture map from ${dossier.appName} weaknesses to ${dossier.challenger.proposedName} solutions`}
          className="block h-auto w-[760px] max-w-none sm:w-full sm:min-w-[760px]"
        >
          <defs>
            <linearGradient id="mimBgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0f1b33" />
              <stop offset="100%" stopColor="#09101f" />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width="880" height="356" rx="10" fill="url(#mimBgGrad)" />
          <g stroke="rgba(255,255,255,0.05)" strokeWidth="1">
            <line x1="0" y1="88" x2="880" y2="88" />
            <line x1="0" y1="176" x2="880" y2="176" />
            <line x1="0" y1="264" x2="880" y2="264" />
            <line x1="296" y1="0" x2="296" y2="356" />
            <line x1="588" y1="0" x2="588" y2="356" />
          </g>

          <g fontFamily="system-ui, -apple-system, sans-serif">
            <text
              x="24"
              y="32"
              fill="#F3D27A"
              fontSize="12"
              fontWeight="700"
              letterSpacing="1.2"
            >
              {heading}
            </text>

            {/* Panel 1: Incumbent Weakness Clusters */}
            <rect
              x="24"
              y="50"
              width="260"
              height="284"
              rx="8"
              fill="#13223d"
              stroke="#E11D48"
              strokeOpacity="0.55"
            />
            <text x="40" y="74" fill="#FDA4AF" fontSize="11" fontWeight="700">
              01 · INCUMBENT PAIN CLUSTERS
            </text>

            {/* Proportional Severity Bar */}
            <rect x="40" y="86" width={barW} height="12" rx="6" fill="#0f172a" />
            {wChurn > 0 ? (
              <rect x="40" y="86" width={wChurn} height="12" rx="3" fill="#E11D48" />
            ) : null}
            {wPay > 0 ? (
              <rect x={40 + wChurn} y="86" width={wPay} height="12" fill="#F59E0B" />
            ) : null}
            {wUx > 0 ? (
              <rect x={40 + wChurn + wPay} y="86" width={wUx} height="12" fill="#3B82F6" />
            ) : null}
            {wTrust > 0 ? (
              <rect
                x={40 + wChurn + wPay + wUx}
                y="86"
                width={wTrust}
                height="12"
                rx="3"
                fill="#A855F7"
              />
            ) : null}

            <text x="40" y="114" fill="#CBD5E1" fontSize="9.5" fontWeight="600">
              {scorecard.criticalChurn} Churn · {scorecard.monetizationBacklash} Billing ·{" "}
              {scorecard.uxReliability} UX · {scorecard.trustPrivacy} Trust
            </text>

            {topWeaknesses.map((w, idx) => (
              <g key={w.id} transform={`translate(40, ${126 + idx * 66})`}>
                <rect
                  x="0"
                  y="0"
                  width="228"
                  height="56"
                  rx="6"
                  fill="#231424"
                  stroke="#E11D48"
                  strokeOpacity="0.4"
                />
                <text x="10" y="16" fill="#FDA4AF" fontSize="9" fontWeight="700">
                  {clipSvgText(w.severity.toUpperCase(), 30)}
                </text>
                {wrapSvgLines(w.title, 33, 2).map((line, li) => (
                  <text key={li} x="10" y={32 + li * 14} fill="#F8FAFC" fontSize="10">
                    {line}
                  </text>
                ))}
              </g>
            ))}

            {/* Connector 1 -> 2 */}
            <path d="M286 192 L308 192" stroke="#F3D27A" strokeWidth="2.5" />
            <polygon points="305,186 316,192 305,198" fill="#F3D27A" />

            {/* Panel 2: Proposed Challenger Blueprint */}
            <rect
              x="318"
              y="50"
              width="260"
              height="284"
              rx="8"
              fill="#13223d"
              stroke="#10B981"
              strokeOpacity="0.6"
            />
            <text x="334" y="74" fill="#6EE7B7" fontSize="11" fontWeight="700">
              02 · {clipSvgText(dossier.challenger.proposedName.toUpperCase(), 18)} SOLUTIONS
            </text>
            <text x="334" y="92" fill="#94A3B8" fontSize="9.5">
              {clipSvgText(dossier.challenger.tagline, 38)}
            </text>

            {topSolutions.map((sol, idx) => (
              <g key={sol.solutionTitle} transform={`translate(334, ${108 + idx * 72})`}>
                <rect
                  x="0"
                  y="0"
                  width="228"
                  height="62"
                  rx="6"
                  fill="#0f2922"
                  stroke="#10B981"
                  strokeOpacity="0.45"
                />
                <text x="10" y="16" fill="#6EE7B7" fontSize="9" fontWeight="700">
                  FIX 0{idx + 1} · {clipSvgText(sol.weaknessAddressed, 24)}
                </text>
                {wrapSvgLines(sol.solutionTitle, 33, 2).map((line, li) => (
                  <text
                    key={li}
                    x="10"
                    y={33 + li * 14}
                    fill="#FFFFFF"
                    fontSize="10"
                    fontWeight="600"
                  >
                    {line}
                  </text>
                ))}
              </g>
            ))}

            {/* Connector 2 -> 3 */}
            <path d="M580 192 L602 192" stroke="#10B981" strokeWidth="2.5" />
            <polygon points="599,186 610,192 599,198" fill="#10B981" />

            {/* Panel 3: Dual Advisory Playbook */}
            <rect
              x="612"
              y="50"
              width="244"
              height="284"
              rx="8"
              fill="#13223d"
              stroke="#38BDF8"
              strokeOpacity="0.55"
            />
            <text x="628" y="74" fill="#7DD3FC" fontSize="11" fontWeight="700">
              03 · DUAL DEVELOPER PLAYBOOK
            </text>

            <rect
              x="628"
              y="92"
              width="212"
              height="96"
              rx="6"
              fill="#1e2438"
              stroke="#F59E0B"
              strokeOpacity="0.5"
            />
            <text x="638" y="110" fill="#FCD34D" fontSize="9.5" fontWeight="700">
              PART A · FOR EXISTING DEVS
            </text>
            {wrapSvgLines(quickFix, 31, 4).map((line, li) => (
              <text key={li} x="638" y={128 + li * 15} fill="#E2E8F0" fontSize="10">
                {line}
              </text>
            ))}

            <rect
              x="628"
              y="200"
              width="212"
              height="98"
              rx="6"
              fill="#0f2536"
              stroke="#38BDF8"
              strokeOpacity="0.5"
            />
            <text x="638" y="218" fill="#7DD3FC" fontSize="9.5" fontWeight="700">
              PART B · FOR NEW BUILDERS
            </text>
            {wrapSvgLines(newWedge, 31, 4).map((line, li) => (
              <text key={li} x="638" y={236 + li * 15} fill="#E2E8F0" fontSize="10">
                {line}
              </text>
            ))}

            <text x="628" y="320" fill="#94A3B8" fontSize="9.5">
              {dossier.storeTelemetry.sampledReviewsCount} live reviews sampled ·{" "}
              {dossier.sources.length} verified sources
            </text>
          </g>
        </svg>
      </div>
    </figure>
  );
}
