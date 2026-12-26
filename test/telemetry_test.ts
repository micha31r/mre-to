import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";

import { BROWSER, IMESSAGE, postPassword, startSite } from "./helpers.ts";
import type { Site } from "./helpers.ts";


const SETTINGS = {
  TELEMETRY_URL: "https://telemetry.example",
  TELEMETRY_KEY: "service key",
};

type SentItem = {
  name: string;
  tags: Record<string, string>;
  visitor: string;
  user_agent: string;
};

let site: Site;
let answer: () => Promise<Response>;
let sentRequests: [url: string, options: RequestInit][];

beforeEach(async () => {
  sentRequests = [];
  answer = async () => new Response(null, { status: 201 });
  mock.method(console, "warn", () => {});
  mock.method(globalThis, "fetch", (url: string, options: RequestInit) => {
    sentRequests.push([url, options]);
    return answer();
  });

  site = startSite(SETTINGS);
  await site.createLink({ slug: "in", url: "https://example.com/", codes: ["poster"] });
});

afterEach(() => mock.restoreAll());

async function readSentItems(): Promise<SentItem[]> {
  await site.finishPending();
  return sentRequests.flatMap(([, options]) => JSON.parse(String(options.body)).items);
}

test("sends an opened link with its code, campaign, referrer, country and visitor", async () => {
  const query = "code=Poster&utm_source=linkedin&utm_medium=social&utm_campaign=launch";
  await site.request(`/in?${query}&utm_term=ren&utm_content=bio`, {
    headers: {
      referer: "https://www.linkedin.com/feed",
      "x-vercel-ip-country": "AU",
      "x-forwarded-for": "203.0.113.7, 10.0.0.1",
    },
  });

  assert.deepEqual(await readSentItems(), [
    {
      name: "link.opened",
      tags: {
        link: "in",
        source: "poster",
        medium: "social",
        campaign: "launch",
        term: "ren",
        content: "bio",
        code: "poster",
        referrer: "linkedin.com",
        country: "AU",
      },
      visitor: `203.0.113.7 ${BROWSER}`,
      user_agent: BROWSER,
    },
  ]);
  const [[url, options]] = sentRequests;
  assert.equal(url, "https://telemetry.example/v1/items");
  assert.deepEqual(options.headers, {
    Authorization: "Bearer service key",
    "Content-Type": "application/json",
  });
});

test("sends codes that are not saved, and no tags that are missing", async () => {
  await site.request("/in?code=never-saved");
  await site.request("/in");
  const items = await readSentItems();
  assert.deepEqual(
    items.map((item) => item.tags),
    [
      { link: "in", source: "never-saved", code: "never-saved" },
      { link: "in", source: "Direct" },
    ],
  );
});

test("sends a link with a password once it is unlocked", async () => {
  await site.createLink({ slug: "p", url: "example.com", hasPassword: true, password: "pw" });
  await site.request("/p");
  await postPassword(site, "/p", "wrong");
  assert.deepEqual(await readSentItems(), []);

  await site.request("/p?code=card", {
    method: "POST",
    body: new URLSearchParams({ password: "pw" }),
    headers: { referer: "https://mre.to/p" },
  });
  const [item] = await readSentItems();
  assert.deepEqual(item.tags, { link: "p", source: "card", code: "card" });
});

test("sends only openings by people", async () => {
  await site.request("/nope");
  await site.request("/in", { method: "HEAD" });
  await site.request("/in", { headers: { "user-agent": IMESSAGE } });
  await site.request("/in", { headers: { "user-agent": "" } });
  await site.request("/in", { headers: { "sec-purpose": "prefetch" } });
  await site.request("/in", { headers: { "sec-fetch-dest": "empty" } });

  // Every browser sends its languages.
  const headers = { "user-agent": BROWSER };
  await site.handleRequest(new Request("https://mre.to/in", { headers }));

  assert.deepEqual(await readSentItems(), []);
  await site.request("/in", { headers: { "sec-fetch-dest": "document" } });
  assert.equal((await readSentItems()).length, 1);
});

test("sends a view of the home page with where it came from", async () => {
  const response = await site.request("/api/home_viewed?code=card", {
    method: "POST",
    body: "https://www.google.com/",
    headers: { referer: "https://mre.to/?code=card" },
  });
  assert.equal(response.status, 204);
  const [item] = await readSentItems();
  assert.equal(item.name, "page.viewed");
  assert.deepEqual(item.tags, {
    path: "/",
    source: "card",
    code: "card",
    referrer: "google.com",
  });
});

test("redirects without waiting, also when telemetry fails", async () => {
  const { promise, resolve } = Promise.withResolvers<Response>();
  answer = () => promise;
  assert.equal((await site.request("/in")).status, 302);
  resolve(new Response("", { status: 401 }));

  answer = async () => {
    throw new Error("Telemetry cannot be reached.");
  };
  assert.equal((await site.request("/in")).status, 302);
  await site.finishPending();
  assert.equal(sentRequests.length, 2);
});

test("sends nothing without the address and key", async () => {
  for (const settings of [{}, { ...SETTINGS, TELEMETRY_KEY: "" }]) {
    site = startSite(settings);
    await site.createLink({ slug: "in", url: "example.com" });
    assert.equal((await site.request("/in")).status, 302);
    assert.deepEqual(await readSentItems(), []);
  }
});
