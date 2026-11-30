"use server";

import { z } from "zod";
import { revalidateTag } from "next/cache";
import { requirePermission } from "@/lib/auth-utils";
import { SITE_URL } from "@/lib/site-url";
import { SHORT_LINKS_TAG, readShortLinks, writeShortLinks } from "@/lib/short-link-store";
import { MAX_SHORT_LINKS, shortLinkCodeSchema, targetFromInput, type ShortLinks } from "@/lib/short-links";

const saveSchema = z.object({ code: shortLinkCodeSchema, target: z.string().max(300) });

type Result = { ok: true; links: ShortLinks } | { ok: false; error: string };

/**
 * Adds a /go/<code> link or points an existing one somewhere else (Admin, Settings).
 * Read-modify-write of one small JSON map, like the personal express fees: two staff saving
 * at the same moment could overwrite each other, acceptable for a few links changed by hand.
 */
export async function saveShortLink(input: z.infer<typeof saveSchema>): Promise<Result> {
  await requirePermission("settings");
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Use 2 to 40 lower-case letters, digits or hyphens for the code, like gerbera-1800." };
  const target = targetFromInput(parsed.data.target, new URL(SITE_URL).hostname);
  if (!target) return { ok: false, error: "Choose a page on this site, or paste its sanguine-co.com address." };
  try {
    const current = await readShortLinks();
    if (!(parsed.data.code in current) && Object.keys(current).length >= MAX_SHORT_LINKS) {
      return { ok: false, error: `There are already ${MAX_SHORT_LINKS} links. Remove one you no longer use first.` };
    }
    const next: ShortLinks = { ...current, [parsed.data.code]: target };
    await writeShortLinks(next);
    revalidateTag(SHORT_LINKS_TAG);
    return { ok: true, links: next };
  } catch (err) {
    console.error("[short-links] could not save a link", err);
    return { ok: false, error: "Could not save just now. Please try again in a moment." };
  }
}

/** Removes a link; anyone who still opens it lands in the flowers shop. */
export async function removeShortLink(code: string): Promise<Result> {
  await requirePermission("settings");
  const parsed = shortLinkCodeSchema.safeParse(code);
  if (!parsed.success) return { ok: false, error: "Unknown link." };
  try {
    const current = await readShortLinks();
    const next: ShortLinks = Object.fromEntries(Object.entries(current).filter(([c]) => c !== parsed.data));
    await writeShortLinks(next);
    revalidateTag(SHORT_LINKS_TAG);
    return { ok: true, links: next };
  } catch (err) {
    console.error("[short-links] could not remove a link", err);
    return { ok: false, error: "Could not remove just now. Please try again in a moment." };
  }
}
