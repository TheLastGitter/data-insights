import { NextResponse } from "next/server";
import { hasStaticMimicrySlug } from "@/lib/mimicry/registry";
import {
  addMimicryComment,
  normalizeMimicryTag,
  readMimicryComments,
  visibleMimicryComments,
} from "@/lib/mimicry/comments";
import { moderateComment } from "@/lib/moderation";
import { clientKey, RATE_LIMITS, takeToken, tooManyRequests } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const all = await readMimicryComments(slug);
  return NextResponse.json(
    {
      ok: true,
      slug,
      comments: visibleMimicryComments(all),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const limited = takeToken(clientKey(request, "comments"), RATE_LIMITS.comments);
  if (!limited.ok) return tooManyRequests(limited.retryAfterSec);

  const normalizedSlug = slug.trim().toLowerCase();
  if (!hasStaticMimicrySlug(normalizedSlug)) {
    return NextResponse.json({ ok: false, error: "teardown not found" }, { status: 404 });
  }

  let author = "";
  let text = "";
  let perspectiveTag = normalizeMimicryTag("Current User Pain");

  try {
    const body = (await request.json()) as {
      author?: unknown;
      text?: unknown;
      perspectiveTag?: unknown;
    };
    author = typeof body.author === "string" ? body.author : "";
    text = typeof body.text === "string" ? body.text : "";
    perspectiveTag = normalizeMimicryTag(body.perspectiveTag);
  } catch {
    return NextResponse.json({ ok: false, error: "invalid body" }, { status: 400 });
  }

  const trimmed = text.trim();
  if (trimmed.length < 3) {
    return NextResponse.json(
      { ok: false, error: "Please write at least a few words." },
      { status: 400 },
    );
  }
  if (trimmed.length > 800) {
    return NextResponse.json(
      { ok: false, error: "Comments are limited to 800 characters." },
      { status: 400 },
    );
  }

  const moderated = await moderateComment(trimmed);
  if (moderated.status === "removed") {
    return NextResponse.json(
      { ok: false, error: "comment_removed", reason: moderated.reason },
      { status: 422 },
    );
  }

  const comment = await addMimicryComment({
    slug: normalizedSlug,
    author,
    perspectiveTag,
    text: trimmed,
    status: moderated.status,
    moderationReason: moderated.reason,
  });

  return NextResponse.json(
    { ok: true, comment },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
