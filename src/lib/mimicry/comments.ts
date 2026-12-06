import { readDoc, writeDoc } from "@/lib/storage";
import type { MimicryComment, MimicryCommentTag } from "./types";

const MAX_COMMENTS_PER_APP = 250;

const VALID_TAGS: readonly MimicryCommentTag[] = [
  "Current User Pain",
  "Switched Away",
  "Builder / Founder Note",
  "Feature Idea",
];

interface MimicryCommentDoc {
  slug: string;
  comments: MimicryComment[];
  updatedAt: number;
}

function docNameFor(slug: string): string {
  const safe = slug.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 96);
  return `mimicry-comments--${safe}.json`;
}

export function normalizeMimicryTag(raw: unknown): MimicryCommentTag {
  if (typeof raw === "string") {
    const found = VALID_TAGS.find((t) => t.toLowerCase() === raw.trim().toLowerCase());
    if (found) return found;
  }
  return "Current User Pain";
}

export async function readMimicryComments(slug: string): Promise<MimicryComment[]> {
  try {
    const doc = await readDoc<MimicryCommentDoc>(docNameFor(slug));
    return Array.isArray(doc?.comments) ? doc.comments : [];
  } catch {
    return [];
  }
}

export function visibleMimicryComments(
  comments: readonly MimicryComment[],
): MimicryComment[] {
  return [...comments]
    .filter((c) => c.status !== "removed")
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function addMimicryComment(input: {
  slug: string;
  author: string;
  perspectiveTag: MimicryCommentTag;
  text: string;
  status: MimicryComment["status"];
  moderationReason?: string;
}): Promise<MimicryComment> {
  const existing = await readMimicryComments(input.slug);
  const cleanAuthor = input.author.trim().slice(0, 48) || "Anonymous Builder";
  const comment: MimicryComment = {
    id: `mc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    slug: input.slug,
    author: cleanAuthor,
    perspectiveTag: input.perspectiveTag,
    text: input.text.trim().slice(0, 800),
    createdAt: Date.now(),
    status: input.status,
    moderationReason: input.moderationReason,
  };
  const next = [comment, ...existing].slice(0, MAX_COMMENTS_PER_APP);
  await writeDoc(docNameFor(input.slug), {
    slug: input.slug,
    comments: next,
    updatedAt: Date.now(),
  });
  return comment;
}
