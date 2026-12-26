import type { Context } from "./app.ts";
import { RequestError, isOnSameSite, redirect } from "./http.ts";
import { describeImageProblem, loadImageInfo } from "./image_info.ts";
import { addLink, deleteLink, findLink, listLinks, replaceLink } from "./link_store.ts";
import { buildLink, describeLink } from "./links.ts";
import { loadPagePreview } from "./page_preview.ts";
import { createLogOutCookie, isLoggedIn, logIn } from "./log_in.ts";


const API_PATH = "/admin/api/";

/**
 * Answers the requests of the admin page.
 */
export async function handleAdminRequest(
  request: Request,
  url: URL,
  path: string,
  context: Context,
): Promise<Response> {
  if (!path.startsWith(API_PATH)) {
    return redirect("/admin");
  }

  try {
    return await answer(request, url, path.slice(API_PATH.length), context);
  } catch (error) {
    if (error instanceof RequestError) {
      return Response.json({ error: error.message }, { status: error.status });
    }

    throw error;
  }
}

async function answer(
  request: Request,
  url: URL,
  route: string,
  context: Context,
): Promise<Response> {
  const { environment, redis } = context;
  const { method } = request;

  if (!environment.ADMIN_PASSWORD || !environment.SESSION_SECRET) {
    throw new RequestError(503, "Set ADMIN_PASSWORD and SESSION_SECRET first.");
  }

  if (method !== "GET" && !isOnSameSite(request.headers.get("origin") ?? "", request, url)) {
    throw new RequestError(403, "This request came from another site.");
  }

  if (route === "log_in" && method === "POST") {
    const cookie = await logIn(request, url, await readJson(request), context);
    return Response.json({}, { headers: { "Set-Cookie": cookie } });
  }

  if (route === "log_out" && method === "POST") {
    return Response.json({}, { headers: { "Set-Cookie": createLogOutCookie(url) } });
  }

  if (!isLoggedIn(request, environment)) {
    const needsCode = Boolean(environment.ADMIN_TOTP_SECRET);
    return Response.json({ error: "Log in first.", needsCode }, { status: 401 });
  }

  // The page and image that the preview of a link is made of.
  if (route === "page_preview" && method === "GET") {
    return Response.json(await loadPagePreview(redis, readWebAddress(url)));
  }

  if (route === "image_info" && method === "GET") {
    const info = await loadImageInfo(redis, readWebAddress(url));
    return Response.json({ ...info, problem: describeImageProblem(info) });
  }

  if (route !== "links") {
    throw new RequestError(404, "Not found.");
  }

  if (method === "GET") {
    const links = await listLinks(redis);
    return Response.json({ links: links.map(describeLink) });
  }

  if (method === "POST") {
    const link = await buildLink(await readJson(request), null);

    if (!(await addLink(redis, link))) {
      throw new RequestError(409, `/${link.slug} is already taken.`);
    }

    return Response.json(describeLink(link), { status: 201 });
  }

  const slug = url.searchParams.get("slug") ?? "";
  const existing = slug === "" ? null : await findLink(redis, slug);

  if (existing === null) {
    throw new RequestError(404, "This link no longer exists.");
  }

  if (method === "PUT") {
    const link = await buildLink(await readJson(request), existing);

    if (!(await replaceLink(redis, slug, link))) {
      throw new RequestError(409, `/${link.slug} is already taken.`);
    }

    return Response.json(describeLink(link));
  }

  if (method === "DELETE") {
    await deleteLink(redis, slug);
    return Response.json({});
  }

  throw new RequestError(405, "This is not possible.");
}

function readWebAddress(url: URL): string {
  const address = url.searchParams.get("url") ?? "";

  if (!URL.canParse(address) || !["http:", "https:"].includes(new URL(address).protocol)) {
    throw new RequestError(400, "Enter a web address.");
  }

  return address;
}

async function readJson(request: Request): Promise<object> {
  const body: unknown = await request.json().catch(() => null);
  return typeof body === "object" && body !== null ? body : {};
}
