import assert from "node:assert/strict";
import { beforeEach, describe, mock, test } from "node:test";

import type { Link, LinkInput } from "../server/links.ts";
import { computeTotpCode, findTotpStep } from "../server/totp.ts";
import { NOW, startSite } from "./helpers.ts";
import type { Site } from "./helpers.ts";


// The secret "12345678901234567890" of RFC 6238.
const TOTP_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

let site: Site;

beforeEach(() => {
  site = startSite();
});

describe("logging in", () => {
  test("every request needs a session", async () => {
    for (const [method, route] of [
      ["GET", "links"],
      ["POST", "links"],
      ["PUT", "links?slug=x"],
      ["DELETE", "links?slug=x"],
      ["GET", "page_preview?url=https://example.com"],
      ["GET", "image_info?url=https://example.com"],
    ]) {
      assert.equal((await site.requestAsAdmin(method, route)).status, 401, `${method} ${route}`);
    }

    await site.logIn();
    assert.equal((await site.requestAsAdmin("GET", "links")).status, 200);
  });

  test("the cookie is safe and ends after 30 days", async () => {
    const response = await site.logIn();
    const cookie = response.headers.get("set-cookie")!;

    for (const part of ["HttpOnly", "Secure", "SameSite=Strict", "Path=/admin"]) {
      assert.match(cookie, new RegExp(`; ${part}(;|$)`));
    }

    mock.timers.tick(30 * 24 * 60 * 60 * 1000);
    assert.equal((await site.requestAsAdmin("GET", "links")).status, 401);
  });

  test("a cookie cannot be forged or used with another secret", async () => {
    const cookie = (await site.logIn()).headers.get("set-cookie")!.split(";")[0];
    const later = cookie.replace(/=\d+/, "=9999999999");
    const otherSite = startSite({ SESSION_SECRET: "another secret" });

    for (const [askedSite, usedCookie] of [
      [site, later],
      [site, "mre_admin=9999999999."],
      [otherSite, cookie],
    ] as const) {
      const response = await askedSite.request("/admin/api/links", {
        headers: { cookie: usedCookie },
      });
      assert.equal(response.status, 401);
    }
  });

  test("allows 10 attempts in 15 minutes", async () => {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      assert.equal((await site.logIn({ password: "guess" })).status, 401);
    }

    assert.equal((await site.logIn()).status, 429);
  });

  test("needs a code of the authenticator app, which works once", async () => {
    site = startSite({ ADMIN_TOTP_SECRET: TOTP_SECRET });
    const code = computeTotpCode(TOTP_SECRET, findTotpStep(NOW));
    const loggedOut = await site.requestAsAdmin("GET", "links");
    assert.equal(((await loggedOut.json()) as { needsCode: boolean }).needsCode, true);

    assert.equal((await site.logIn()).status, 401);
    assert.equal((await site.logIn({ password: "hunter2", code: "000000" })).status, 401);

    // A wrong password does not use up the code.
    assert.equal((await site.logIn({ password: "wrong", code })).status, 401);
    assert.equal((await site.logIn({ password: "hunter2", code })).status, 200);
    assert.equal((await site.logIn({ password: "hunter2", code })).status, 401);
  });

  test("accepts codes of the step before and after", async () => {
    site = startSite({ ADMIN_TOTP_SECRET: TOTP_SECRET });
    const step = findTotpStep(NOW);

    for (const [difference, status] of [
      [-2, 401],
      [-1, 200],
      [1, 200],
      [2, 401],
    ]) {
      const code = computeTotpCode(TOTP_SECRET, step + difference);
      assert.equal((await site.logIn({ password: "hunter2", code })).status, status);
    }
  });

  test("computes the codes of RFC 6238", () => {
    for (const [seconds, code] of [
      [59, "287082"],
      [1111111109, "081804"],
      [2000000000, "279037"],
      [20000000000, "353130"],
    ] as const) {
      assert.equal(computeTotpCode(TOTP_SECRET, findTotpStep(seconds * 1000)), code);
    }
  });

  test("refuses a change from another site, or before the secrets are set", async () => {
    await site.logIn();

    for (const headers of [{ origin: "https://evil.example" }, { origin: "null" }]) {
      const response = await site.request("/admin/api/log_out", { method: "POST", headers });
      assert.equal(response.status, 403);
    }

    assert.equal((await startSite({ ADMIN_PASSWORD: "" }).logIn()).status, 503);
    assert.equal((await startSite({ SESSION_SECRET: "" }).logIn()).status, 503);
  });
});

describe("saving a link", () => {
  test("keeps every option, and never sends the password", async () => {
    const input = {
      slug: "talk",
      url: "https://example.com/",
      note: "Slides",
      codes: ["Poster", "poster", "LinkedIn Bio", "bad code!", ""],
      utms: [
        { source: "linkedin", medium: "social", campaign: "launch 2026", content: "bio" },
        { source: "linkedin", medium: "social", campaign: "launch 2026", content: "bio" },
        { source: "newsletter<script>", medium: "" },
        { source: "", medium: "email" },
      ],
      preview: { title: " My talk ", image: "cdn.example.com/a.png" },
      expiresAt: NOW + 1000,
      hasPassword: true,
      password: "open sesame",
    };
    const saved = {
      slug: "talk",
      url: "https://example.com/",
      note: "Slides",
      codes: ["poster", "linkedin-bio", "bad-code"],
      utms: [
        { source: "linkedin", medium: "social", campaign: "launch 2026", content: "bio" },
        { source: "newsletterscript" },
      ],
      preview: { title: "My talk", image: "https://cdn.example.com/a.png" },
      expiresAt: NOW + 1000,
      createdAt: NOW,
      updatedAt: NOW,
      hasPassword: true,
    };
    assert.deepEqual(await site.createLink(input), saved);

    const response = await site.requestAsAdmin("GET", "links");
    assert.deepEqual(await response.json(), { links: [saved] });
  });

  test("removes the options that are taken away", async () => {
    await site.createLink({
      slug: "talk",
      url: "https://example.com/",
      note: "Slides",
      codes: ["poster"],
      utms: [{ source: "x" }],
      preview: { noImage: true, image: "https://ignored.example/a.png" },
      expiresAt: NOW + 1000,
      hasPassword: true,
      password: "open sesame",
    });
    assert.deepEqual((await site.readStoredLink("talk")).preview, { noImage: true });

    const input = { slug: "talk", url: "https://example.com/", codes: [], preview: {} };
    await site.requestAsAdmin("PUT", "links?slug=talk", input);
    assert.deepEqual(await site.readStoredLink("talk"), {
      slug: "talk",
      url: "https://example.com/",
      createdAt: NOW,
      updatedAt: NOW,
    });
  });

  test("a blank address gets a random one, or stays the same", async () => {
    const { slug } = await site.createLink({ url: "example.com" });
    assert.match(slug, /^[a-z2-9]{5}$/);

    const input = { slug: "", url: "https://example.com/new" };
    const response = await site.requestAsAdmin("PUT", `links?slug=${slug}`, input);
    assert.equal(((await response.json()) as Link).slug, slug);
  });

  test("refuses what cannot work", async () => {
    await site.createLink({ slug: "taken", url: "example.com" });

    const refused: [status: number, input: Partial<LinkInput>][] = [
      [409, { slug: "TAKEN", url: "example.com" }],
      [400, { slug: "admin/x", url: "example.com" }],
      [400, { slug: "robots.txt", url: "example.com" }],
      [400, { slug: "has space", url: "example.com" }],
      [400, { slug: "a//b", url: "example.com" }],
      [400, { slug: "a".repeat(101), url: "example.com" }],
      [400, { slug: "ok", url: "" }],
      [400, { slug: "ok", url: "google" }],
      [400, { slug: "ok", url: "javascript:alert(1)" }],
      [400, { slug: "ok", url: "ftp://example.com" }],
      [400, { slug: "ok", url: "user:password@example.com" }],
      [400, { slug: "ok", url: "example.com", hasPassword: true }],
      [400, { slug: "ok", url: "example.com", preview: { image: "nope" } }],
    ];

    for (const [status, input] of refused) {
      const response = await site.requestAsAdmin("POST", "links", input);
      assert.equal(response.status, status, JSON.stringify(input));
    }
  });

  test("moves a link to a new address, unless that is taken", async () => {
    await site.createLink({ slug: "one", url: "example.com/1" });
    await site.createLink({ slug: "two", url: "example.com/2" });
    const input = { slug: "two", url: "example.com/1" };
    assert.equal((await site.requestAsAdmin("PUT", "links?slug=one", input)).status, 409);
    assert.equal((await site.request("/one")).status, 302);

    const freeInput = { ...input, slug: "three" };
    assert.equal((await site.requestAsAdmin("PUT", "links?slug=one", freeInput)).status, 200);
    assert.equal((await site.request("/one")).status, 404);
    assert.equal((await site.request("/three")).status, 302);
    assert.equal((await site.requestAsAdmin("PUT", "links?slug=one", input)).status, 404);
  });

  test("deletes a link", async () => {
    await site.createLink({ slug: "bye", url: "example.com" });
    assert.equal((await site.requestAsAdmin("DELETE", "links?slug=bye")).status, 200);
    assert.equal((await site.request("/bye")).status, 404);
    const response = await site.requestAsAdmin("GET", "links");
    assert.deepEqual(await response.json(), { links: [] });
  });
});
