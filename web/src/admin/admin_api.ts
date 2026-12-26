import type { ImageInfo } from "../../../server/image_info";
import type { Link, LinkInput } from "../../../server/links";
import type { PagePreview } from "../../../server/page_preview";


export class LoggedOutError extends Error {
  // Whether logging in takes a code of the authenticator app.
  needsCode: boolean;

  constructor(message: string, needsCode: boolean) {
    super(message);
    this.needsCode = needsCode;
  }
}

async function sendRequest<ResponseBody>(
  method: string,
  route: string,
  body?: unknown,
): Promise<ResponseBody> {
  const response = await fetch(`/admin/api/${route}`, { method, body: JSON.stringify(body) });
  const responseBody = await response.json().catch(() => ({}));

  if (responseBody.needsCode !== undefined) {
    throw new LoggedOutError(responseBody.error, responseBody.needsCode);
  }

  if (!response.ok) {
    throw new Error(responseBody.error ?? "Something went wrong. Try again.");
  }

  return responseBody;
}

export async function logIn(password: string, code: string): Promise<void> {
  await sendRequest("POST", "log_in", { password, code });
}

export async function logOut(): Promise<void> {
  await sendRequest("POST", "log_out");
}

export async function listLinks(): Promise<Link[]> {
  const { links } = await sendRequest<{ links: Link[] }>("GET", "links");
  return links;
}

export async function createLink(input: LinkInput): Promise<Link> {
  return sendRequest<Link>("POST", "links", input);
}

export async function changeLink(slug: string, input: LinkInput): Promise<Link> {
  return sendRequest<Link>("PUT", `links?slug=${encodeURIComponent(slug)}`, input);
}

export async function deleteLink(slug: string): Promise<void> {
  await sendRequest("DELETE", `links?slug=${encodeURIComponent(slug)}`);
}

export async function loadPagePreview(url: string): Promise<PagePreview> {
  return sendRequest<PagePreview>("GET", `page_preview?url=${encodeURIComponent(url)}`);
}

export type CheckedImage = ImageInfo & {
  // Why some apps may not show it.
  problem: string | null;
};

export async function checkImage(url: string): Promise<CheckedImage> {
  return sendRequest<CheckedImage>("GET", `image_info?url=${encodeURIComponent(url)}`);
}
