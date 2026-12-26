import { toast } from "@heroui/react";

import type { UtmTags } from "../../../server/links";


/**
 * Copies a short link, with a share code or UTM tags if there are any.
 */
export async function copyLink(slug: string, parameters: Record<string, string> = {}) {
  const query = new URLSearchParams(parameters).toString();
  const address = `${location.host}/${slug}${query === "" ? "" : `?${query}`}`;

  try {
    await navigator.clipboard.writeText(`${location.protocol}//${address}`);
    toast.success(`Copied ${address}`);
  } catch {
    // The browser refuses if the page is not in front.
    toast(address);
  }
}

export function buildUtmParameters(tags: UtmTags): Record<string, string> {
  return Object.fromEntries(Object.entries(tags).map(([name, value]) => [`utm_${name}`, value]));
}

/**
 * Describes the tags as "linkedin · social · launch".
 */
export function describeUtmTags({ source, medium, campaign, content }: UtmTags): string {
  return [source, medium, campaign, content].filter(Boolean).join(" · ");
}
