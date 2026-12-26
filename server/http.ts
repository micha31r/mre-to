/**
 * An error whose message is shown to the person who sent the request.
 */
export class RequestError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function respondWithHtml(html: string, status = 200): Response {
  return new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

export function redirect(destination: string, status = 302): Response {
  return new Response(null, { status, headers: { Location: destination } });
}

// Vercel sets this header itself, so visitors cannot make up their address.
export function getIpAddress(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
}

/**
 * Whether an address, such as a referrer, is on the site that the request was sent to.
 */
export function isOnSameSite(address: string, request: Request, url: URL): boolean {
  if (!URL.canParse(address)) {
    return false;
  }

  const siteHosts = [
    url.host,
    request.headers.get("host"),
    request.headers.get("x-forwarded-host"),
  ];
  return siteHosts.includes(new URL(address).host);
}
