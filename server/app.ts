import { handleAdminRequest } from "./admin.ts";
import { respondWithHtml } from "./http.ts";
import { renderErrorPage } from "./pages.ts";
import type { Redis } from "./redis.ts";
import { recordVisit } from "./telemetry.ts";
import { openLink } from "./visit.ts";


export type Environment = Record<string, string | undefined>;

export type Context = {
  environment: Environment;
  redis: Redis;

  // Keeps the function running after the response until the promise is done.
  waitUntil: (promise: Promise<unknown>) => void;
};

/**
 * Answers every request that is not for a file of the website.
 */
export function createApp(context: Context) {
  return async function handleRequest(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = takePath(url);
    let response: Response;

    try {
      response = await routeRequest(request, url, path, context);
    } catch (error) {
      console.error(error);
      response = respondWithHtml(renderErrorPage(), 500);
    }

    response.headers.set("Cache-Control", "no-store");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");

    if (request.method === "HEAD") {
      return new Response(null, response);
    }

    return response;
  };
}

/**
 * Finds the path that was visited. vercel.json sends every path to /api?__path=<path>,
 * and this parameter is removed so that it is not passed on to a link's destination.
 */
function takePath(url: URL): string {
  const visitedPath = url.searchParams.get("__path");
  url.searchParams.delete("__path");

  if (visitedPath === null || !["/api", "/api/"].includes(url.pathname)) {
    return url.pathname;
  }

  return `/${visitedPath.replace(/^\/+/, "")}`;
}

async function routeRequest(
  request: Request,
  url: URL,
  path: string,
  context: Context,
): Promise<Response> {
  const lowerCasePath = path.toLowerCase();

  if (lowerCasePath === "/admin" || lowerCasePath.startsWith("/admin/")) {
    return handleAdminRequest(request, url, lowerCasePath, context);
  }

  // The home page is a file, so it reports its views itself.
  if (path === "/api/home_viewed" && request.method === "POST") {
    const referrer = await request.text();
    recordVisit({ name: "page.viewed", tags: { path: "/" }, referrer, request, url }, context);
    return new Response(null, { status: 204 });
  }

  return openLink(request, url, path, context);
}
