import type { Context } from "./app.ts";
import { isBot } from "./bots.ts";
import { getIpAddress, redirect, respondWithHtml } from "./http.ts";
import { loadImageInfo } from "./image_info.ts";
import { findLink, isUnderRateLimit } from "./link_store.ts";
import { LONGEST_SLUG, normalizeSlug } from "./links.ts";
import type { StoredLink } from "./links.ts";
import { loadPagePreview, mergePreviews } from "./page_preview.ts";
import {
  renderExpiredPage,
  renderNotFoundPage,
  renderPasswordPage,
  renderPreviewPage,
} from "./pages.ts";
import { verifyPassword } from "./passwords.ts";
import { recordVisit } from "./telemetry.ts";


const MOST_ATTEMPTS = 10;
const ATTEMPT_SECONDS = 15 * 60;

/**
 * Answers a visit to a short link, such as mre.to/talks/2026.
 */
export async function openLink(
  request: Request,
  url: URL,
  path: string,
  context: Context,
): Promise<Response> {
  const slug = readSlug(path);
  const link = slug === null ? null : await findLink(context.redis, slug);

  if (link === null) {
    return respondWithHtml(renderNotFoundPage(), 404);
  }

  if (link.expiresAt !== undefined && link.expiresAt <= Date.now()) {
    return respondWithHtml(renderExpiredPage(), 410);
  }

  const allowedMethods = link.passwordHash ? ["GET", "HEAD", "POST"] : ["GET", "HEAD"];

  if (!allowedMethods.includes(request.method)) {
    return new Response(null, { status: 405, headers: { Allow: allowedMethods.join(", ") } });
  }

  const destination = buildDestination(link, url.searchParams);

  if (link.passwordHash) {
    return openProtectedLink(request, url, link, link.passwordHash, destination, context);
  }

  // Without a preview of its own, a link shows the one of its destination.
  if (link.preview && isBot(request)) {
    const destinationPreview = await loadPagePreview(context.redis, link.url);
    const preview = mergePreviews(link.preview, destinationPreview);
    const imageInfo = preview.image
      ? await loadImageInfo(context.redis, preview.image)
      : undefined;
    return respondWithHtml(
      renderPreviewPage(getShortUrl(request, url, link), preview, imageInfo, destination),
    );
  }

  if (request.method === "GET" && isOpenedByPerson(request)) {
    recordOpening(request, url, link, context);
  }

  return redirect(destination);
}

function readSlug(path: string): string | null {
  try {
    const slug = normalizeSlug(decodeURIComponent(path));
    return slug === "" || slug.length > LONGEST_SLUG ? null : slug;
  } catch {
    return null;
  }
}

function getShortUrl(request: Request, url: URL, link: StoredLink): string {
  return `https://${request.headers.get("x-forwarded-host") ?? url.host}/${link.slug}`;
}

async function openProtectedLink(
  request: Request,
  url: URL,
  link: StoredLink,
  passwordHash: string,
  destination: string,
  context: Context,
): Promise<Response> {
  if (request.method !== "POST") {
    // The destination stays private, so the preview only has what the link itself says.
    const page = isBot(request)
      ? renderPreviewPage(getShortUrl(request, url, link), mergePreviews(link.preview))
      : renderPasswordPage();
    return respondWithHtml(page);
  }

  const attemptKey = `unlock:${link.slug}:${getIpAddress(request)}`;

  if (!(await isUnderRateLimit(context.redis, attemptKey, MOST_ATTEMPTS, ATTEMPT_SECONDS))) {
    return respondWithHtml(renderPasswordPage("Too many attempts. Try again later."), 429);
  }

  const fields = await request.formData().catch(() => new FormData());
  const password = String(fields.get("password") ?? "");

  if (!(await verifyPassword(password, passwordHash))) {
    return respondWithHtml(renderPasswordPage("Wrong password."), 401);
  }

  recordOpening(request, url, link, context);

  // Makes every browser open the destination with a GET.
  return redirect(destination, 303);
}

function recordOpening(request: Request, url: URL, link: StoredLink, context: Context) {
  const referrer = request.headers.get("referer") ?? "";
  recordVisit(
    { name: "link.opened", tags: { link: link.slug }, referrer, request, url },
    context,
  );
}

/**
 * Whether a person opened the link, and not a bot, a browser that loads it ahead, or a
 * program that acts like a browser.
 */
function isOpenedByPerson(request: Request): boolean {
  const { headers } = request;
  const isLoadedAhead = /prefetch|prerender/i.test(
    `${headers.get("sec-purpose")} ${headers.get("purpose")} ${headers.get("x-moz")}`,
  );
  const isPage = [null, "document"].includes(headers.get("sec-fetch-dest"));
  return headers.has("accept-language") && isPage && !isLoadedAhead && !isBot(request);
}

/**
 * Passes the visit's parameters on to the destination, except for `code`, which only
 * says where the link was shared.
 */
export function buildDestination(link: StoredLink, parameters: URLSearchParams): string {
  const passedOn = [...parameters].filter(([name]) => name !== "code");

  if (passedOn.length === 0) {
    return link.url;
  }

  const destination = new URL(link.url);

  for (const [name] of passedOn) {
    destination.searchParams.delete(name);
  }

  for (const [name, value] of passedOn) {
    destination.searchParams.append(name, value);
  }

  return destination.toString();
}
