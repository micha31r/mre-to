import assert from "node:assert/strict";
import { beforeEach, describe, mock, test } from "node:test";

import { NOW, postPassword, startSite } from "./helpers.ts";
import type { Site } from "./helpers.ts";


// JSON as Redis holds it, with the password "open sesame".
const STORED_LINK = {
  slug: "talks/2026",
  url: "https://example.com/talk?a=1",
  note: "Slides",
  codes: ["poster"],
  utms: [{ source: "linkedin" }],
  expiresAt: NOW + 60_000,
  passwordHash:
    "pbkdf2$100000$VyRyt56ojeDgyFL0W6-Xww$T_nhZn2oeZojdVbPjFjsMxXd95SSCaShujjCGkDkIX0",
  preview: { title: "My talk", noImage: true },
  createdAt: 1764201600000,
  updatedAt: 1764201600000,
};

let site: Site;

beforeEach(() => {
  site = startSite();
});

async function findDestination(path: string) {
  const response = await site.request(path);
  assert.equal(response.status, 302);
  return response.headers.get("location");
}

describe("opening a link", () => {
  test("redirects without caching, whatever the case and slashes", async () => {
    await site.createLink({ slug: "Talks/2026", url: "https://example.com/talk" });
    const response = await site.request("/TALKS/2026/");
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), "https://example.com/talk");
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.match(response.headers.get("x-robots-tag")!, /noindex/);
    assert.equal((await site.request("/talks/2026", { method: "HEAD" })).status, 302);
    assert.equal((await site.request("/talks/2026", { method: "POST" })).status, 405);
  });

  test("passes parameters on, replaces the destination's, and leaves out the code", async () => {
    await site.createLink({ slug: "in", url: "https://example.com/?a=1&b=2" });
    assert.equal(await findDestination("/in"), "https://example.com/?a=1&b=2");
    assert.equal(await findDestination("/in?code=never-saved"), "https://example.com/?a=1&b=2");
    assert.equal(
      await findDestination("/in?a=3&a=4&utm_source=x&code=card"),
      "https://example.com/?b=2&a=3&a=4&utm_source=x",
    );
  });

  test("works for the address that Vercel rewrites every path to", async () => {
    await site.createLink({ slug: "talks/2026", url: "https://example.com/talk" });
    assert.equal(
      await findDestination("/api?__path=talks/2026&x=1"),
      "https://example.com/talk?x=1",
    );
    assert.equal(await findDestination("/talks/2026?__path=other"), "https://example.com/talk");
  });

  test("shows a page that is not indexed for an unknown or malformed address", async () => {
    for (const path of ["/nope", "/%E0%A4%A", `/${"a".repeat(101)}`]) {
      const response = await site.request(path);
      assert.equal(response.status, 404);
      assert.match(response.headers.get("x-robots-tag")!, /noindex/);
    }
  });

  test("stops at the expiry", async () => {
    await site.createLink({ slug: "sale", url: "example.com", expiresAt: NOW + 1000 });
    assert.equal(await findDestination("/sale"), "https://example.com");
    mock.timers.tick(1000);
    assert.equal((await site.request("/sale")).status, 410);
  });
});

describe("a link with a password", () => {
  beforeEach(async () => {
    await site.createLink({
      slug: "secret",
      url: "https://example.com/hidden",
      hasPassword: true,
      password: "open sesame",
    });
  });

  test("asks for the password without showing the destination", async () => {
    const page = await site.request("/secret");
    assert.equal(page.status, 200);
    assert.doesNotMatch(await page.text(), /example\.com/);

    const wrong = await postPassword(site, "/secret", "wrong");
    assert.equal(wrong.status, 401);
    assert.doesNotMatch(await wrong.text(), /example\.com/);

    const right = await postPassword(site, "/secret?ref=1&code=card", "open sesame");
    assert.equal(right.status, 303);
    assert.equal(right.headers.get("location"), "https://example.com/hidden?ref=1");
  });

  test("allows 10 attempts in 15 minutes", async () => {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      assert.equal((await postPassword(site, "/secret", "wrong")).status, 401);
    }

    assert.equal((await postPassword(site, "/secret", "open sesame")).status, 429);
    mock.timers.tick(15 * 60 * 1000);
    assert.equal((await postPassword(site, "/secret", "open sesame")).status, 303);
  });
});

describe("a link that Redis already holds", () => {
  beforeEach(async () => {
    await site.redis.run(
      ["SET", "link:talks/2026", JSON.stringify({ ...STORED_LINK, keptField: 1 })],
      ["ZADD", "links", STORED_LINK.createdAt, "talks/2026"],
      ["SET", "link:", JSON.stringify({ slug: "", url: "https://example.com/" })],
      ["ZADD", "links", STORED_LINK.createdAt, ""],
      ["SET", "link:api/old", JSON.stringify({ slug: "api/old", url: "https://example.com/" })],
    );
  });

  test("keeps its password, expiry and address", async () => {
    assert.equal((await postPassword(site, "/talks/2026", "wrong")).status, 401);
    const response = await postPassword(site, "/talks/2026", "open sesame");
    assert.equal(response.headers.get("location"), "https://example.com/talk?a=1");
    assert.equal(await findDestination("/api/old"), "https://example.com/");

    mock.timers.tick(60_000);
    assert.equal((await site.request("/talks/2026")).status, 410);
  });

  test("keeps every field when it is changed", async () => {
    await site.logIn();
    const { passwordHash: _hash, ...link } = STORED_LINK;
    const input = { ...link, slug: "talk", hasPassword: true };
    const response = await site.requestAsAdmin("PUT", "links?slug=talks/2026", input);
    assert.equal(response.status, 200);
    assert.deepEqual(await site.readStoredLink("talk"), {
      ...STORED_LINK,
      slug: "talk",
      updatedAt: NOW,
      keptField: 1,
    });
    assert.equal((await site.request("/talks/2026")).status, 404);
  });

  test("leaves out where the home page used to redirect", async () => {
    await site.logIn();
    const response = await site.requestAsAdmin("GET", "links");
    const { links } = (await response.json()) as { links: { slug: string }[] };
    assert.deepEqual(links.map((link) => link.slug), ["talks/2026"]);
    assert.equal((await site.request("/")).status, 404);
  });
});
