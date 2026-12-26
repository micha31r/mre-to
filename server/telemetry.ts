import type { Context, Environment } from "./app.ts";
import { getIpAddress, isOnSameSite } from "./http.ts";
import { findSource, normalizeCode, readReferrerHost } from "./sources.ts";


const TIMEOUT_MILLISECONDS = 5000;

type Visit = {
  // The name of the telemetry item, and the tags that say what was visited.
  name: string;
  tags: Record<string, string>;

  // The address that the visitor came from, or empty.
  referrer: string;
  request: Request;
  url: URL;
};

/**
 * Sends a visit to the telemetry service while the visitor already has the response.
 */
export function recordVisit(visit: Visit, context: Context) {
  context.waitUntil(
    sendVisit(visit, context.environment).catch((error) =>
      console.warn("Could not send a visit to telemetry.", error),
    ),
  );
}

async function sendVisit(
  { name, tags, referrer, request, url }: Visit,
  { TELEMETRY_URL, TELEMETRY_KEY }: Environment,
) {
  if (!TELEMETRY_URL || !TELEMETRY_KEY) {
    return;
  }

  const parameters = url.searchParams;
  const userAgent = request.headers.get("user-agent") ?? "";

  // The password page of a link sends its visitors on from the site itself.
  const origin = isOnSameSite(referrer, request, url) ? "" : referrer;

  // Tags that are undefined are left out of the JSON.
  const item = {
    name,
    tags: {
      ...tags,
      ...findSource(parameters, origin, userAgent),
      code: normalizeCode(parameters.get("code") ?? "") || undefined,
      referrer: readReferrerHost(origin),
      country: request.headers.get("x-vercel-ip-country") ?? undefined,
    },
    visitor: `${getIpAddress(request)} ${userAgent}`,
    user_agent: userAgent,
  };

  const response = await fetch(`${TELEMETRY_URL}/v1/items`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${TELEMETRY_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ items: [item] }),
    signal: AbortSignal.timeout(TIMEOUT_MILLISECONDS),
  });

  if (!response.ok) {
    throw new Error(`Telemetry answered with status ${response.status}.`);
  }
}
