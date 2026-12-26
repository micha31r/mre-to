import assert from "node:assert/strict";
import { mock } from "node:test";

import { createApp } from "../server/app.ts";
import type { Environment } from "../server/app.ts";
import type { Link, LinkInput, StoredLink } from "../server/links.ts";
import { createMemoryRedis } from "../server/memory_redis.ts";


export const NOW = Date.parse("2026-11-27T00:00:00Z");

export const BROWSER =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1";
export const IMESSAGE =
  "Mozilla/5.0 (Macintosh) facebookexternalhit/1.1 Facebot Twitterbot/1.0";

type RequestOptions = {
  method?: string;
  headers?: Record<string, string>;
  body?: BodyInit;
};

/**
 * Starts a site with its own links, and a clock that stands still.
 */
export function startSite(environment: Environment = {}) {
  mock.timers.reset();
  mock.timers.enable({ apis: ["Date"], now: NOW });

  const redis = createMemoryRedis();
  const pending: Promise<unknown>[] = [];
  let cookie = "";

  const handleRequest = createApp({
    environment: { ADMIN_PASSWORD: "hunter2", SESSION_SECRET: "secret", ...environment },
    redis,
    waitUntil: (promise) => pending.push(promise),
  });

  async function request(path: string, { headers, ...options }: RequestOptions = {}) {
    return handleRequest(
      new Request(`https://mre.to${path}`, {
        ...options,
        headers: { "user-agent": BROWSER, "accept-language": "en", ...headers },
      }),
    );
  }

  async function requestAsAdmin(method: string, route: string, body?: unknown) {
    return request(`/admin/api/${route}`, {
      method,
      headers: { cookie, origin: "https://mre.to" },
      body: JSON.stringify(body),
    });
  }

  async function logIn(credentials: object = { password: "hunter2" }) {
    const response = await requestAsAdmin("POST", "log_in", credentials);
    cookie = response.headers.get("set-cookie")?.split(";")[0] ?? "";
    return response;
  }

  async function createLink(input: Partial<LinkInput>): Promise<Link> {
    await logIn();
    const response = await requestAsAdmin("POST", "links", input);
    assert.equal(response.status, 201, await response.clone().text());
    return (await response.json()) as Link;
  }

  async function readStoredLink(slug: string): Promise<StoredLink> {
    const [json] = await redis.run(["GET", `link:${slug}`]);
    return JSON.parse(String(json));
  }

  return {
    redis,
    handleRequest,
    request,
    requestAsAdmin,
    logIn,
    createLink,
    readStoredLink,
    finishPending: () => Promise.all(pending),
  };
}

export type Site = ReturnType<typeof startSite>;

export function postPassword(site: Site, path: string, password: string) {
  return site.request(path, { method: "POST", body: new URLSearchParams({ password }) });
}
