import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";

import { describeImageProblem, readImageSize } from "../server/image_info.ts";
import type { LinkPreview } from "../server/links.ts";
import { readPagePreview } from "../server/page_preview.ts";
import { BROWSER, IMESSAGE, startSite } from "./helpers.ts";
import type { Site } from "./helpers.ts";


const DESTINATION = `<!doctype html><html><head>
  <title>Fallback &amp; title</title>
  <meta property="og:title" content="Destination title">
  <meta content='Destination &quot;description&quot;' name=description>
  <meta property="og:image" content="/cover.png">
</head><body></body></html>`;

let site: Site;
let requestedUrls: string[];

beforeEach(() => {
  site = startSite();
  requestedUrls = [];
  mock.method(globalThis, "fetch", async (url: string) => {
    requestedUrls.push(url);

    if (url.endsWith("missing.png")) {
      return new Response("", { status: 404 });
    }

    if (url.endsWith(".png")) {
      return new Response(createPng(1200, 630), {
        headers: { "content-type": "image/png", "content-length": "48000" },
      });
    }

    return new Response(DESTINATION, { headers: { "content-type": "text/html; charset=utf-8" } });
  });
});

afterEach(() => mock.restoreAll());

function createPng(width: number, height: number): Buffer<ArrayBuffer> {
  const bytes = Buffer.alloc(24);
  bytes.write("\x89PNG\r\n\x1a\n", "latin1");
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
}

async function readPreviewTags(path: string): Promise<Map<string, string>> {
  const response = await site.request(path, { headers: { "user-agent": IMESSAGE } });
  assert.equal(response.status, 200);
  const tags = (await response.text()).matchAll(/<meta \w+="([^"]+)" content="([^"]*)">/g);
  return new Map(Array.from(tags, ([, name, content]) => [name, content]));
}

function createLink(slug: string, preview?: LinkPreview) {
  return site.createLink({ slug, url: "https://example.com/post", preview });
}

test("a chat app follows a link without a preview of its own", async () => {
  await createLink("plain");
  const response = await site.request("/plain", { headers: { "user-agent": IMESSAGE } });
  assert.equal(response.status, 302);
  assert.deepEqual(requestedUrls, []);
});

test("the destination fills in what the link's own preview leaves out", async () => {
  await createLink("title", { title: "My <title>" });
  const tags = await readPreviewTags("/title");
  assert.equal(tags.get("og:title"), "My &#60;title&#62;");
  assert.equal(tags.get("og:description"), "Destination &#34;description&#34;");
  assert.equal(tags.get("og:image"), "https://example.com/cover.png");
  assert.equal(tags.get("og:image:width"), "1200");
  assert.equal(tags.get("og:image:height"), "630");
  assert.equal(tags.get("og:image:type"), "image/png");
  assert.equal(tags.get("og:url"), "https://mre.to/title");
  assert.equal(tags.get("twitter:card"), "summary_large_image");

  const person = await site.request("/title", { headers: { "user-agent": BROWSER } });
  assert.equal(person.status, 302);
});

test("a link can have another image, or none", async () => {
  await createLink("image", { image: "https://cdn.example.com/mine.png" });
  await createLink("none", { title: "Title", noImage: true });
  const tags = await readPreviewTags("/image");
  assert.equal(tags.get("og:image"), "https://cdn.example.com/mine.png");
  assert.equal(tags.get("og:title"), "Destination title");

  const tagsWithoutImage = await readPreviewTags("/none");
  assert.equal(tagsWithoutImage.has("og:image"), false);
  assert.equal(tagsWithoutImage.get("twitter:card"), "summary");
});

test("the destination and image are requested once", async () => {
  await createLink("cached", { title: "Title" });
  await readPreviewTags("/cached");
  await readPreviewTags("/cached");
  assert.deepEqual(requestedUrls, ["https://example.com/post", "https://example.com/cover.png"]);
});

test("a link with a password only shows what it says itself", async () => {
  const input = { url: "https://example.com/secret", hasPassword: true, password: "pw" };
  await site.createLink({ ...input, slug: "own", preview: { title: "Own title" } });
  await site.createLink({ ...input, slug: "bare" });
  assert.equal((await readPreviewTags("/own")).get("og:title"), "Own title");

  const tags = await readPreviewTags("/bare");
  assert.equal(tags.get("og:title"), "Protected link");
  assert.doesNotMatch(JSON.stringify([...tags]), /example\.com/);
  assert.deepEqual(requestedUrls, []);
});

test("the admin page can look at a page and an image", async () => {
  await site.logIn();
  const page = await site.requestAsAdmin("GET", "page_preview?url=https://example.com/post");
  assert.equal(((await page.json()) as { title: string }).title, "Destination title");

  const image = await site.requestAsAdmin("GET", "image_info?url=https://example.com/a.png");
  assert.deepEqual(await image.json(), {
    ok: true,
    type: "image/png",
    width: 1200,
    height: 630,
    bytes: 48000,
    problem: null,
  });

  const missing = await site.requestAsAdmin("GET", "image_info?url=https://x.dev/missing.png");
  assert.match(((await missing.json()) as { problem: string }).problem, /cannot be loaded/);
  assert.equal((await site.requestAsAdmin("GET", "image_info?url=file:///a.png")).status, 400);
});

test("a page's title is used when it has no preview", () => {
  assert.deepEqual(readPagePreview("<title>A &amp; &#x42;</title>", "https://x.dev"), {
    title: "A & B",
    description: undefined,
    image: undefined,
    imageAlt: undefined,
  });
});

test("the size is read from the start of each kind of image", () => {
  assert.deepEqual(readImageSize(createPng(800, 418)), {
    type: "image/png",
    width: 800,
    height: 418,
  });

  const gif = Buffer.from("474946383961" + "4001" + "f000", "hex");
  assert.deepEqual(readImageSize(gif), { type: "image/gif", width: 320, height: 240 });

  // A segment of 16 bytes comes before the frame.
  const jpeg = Buffer.from(
    "ffd8" + "ffe00010" + "00".repeat(14) + "ffc00011" + "08" + "0276" + "04b0" + "03",
    "hex",
  );
  assert.deepEqual(readImageSize(jpeg), { type: "image/jpeg", width: 1200, height: 630 });

  const webp = Buffer.from(
    "52494646000000005745425056503858" + "0a00000000000000" + "af0400" + "750200",
    "hex",
  );
  assert.deepEqual(readImageSize(webp), { type: "image/webp", width: 1200, height: 630 });
  assert.equal(readImageSize(Buffer.from("<svg/>")), null);
});

test("an image that apps may skip has a warning", () => {
  const goodImage = { ok: true, type: "image/png", width: 1200, height: 630 };
  assert.equal(describeImageProblem(goodImage), null);
  assert.match(describeImageProblem({ ok: true, type: "image/svg+xml" })!, /JPEG or PNG/);
  assert.match(describeImageProblem({ ok: true, bytes: 900 * 1024 })!, /900 KB/);
  assert.match(describeImageProblem({ ok: true, width: 100, height: 100 })!, /100 × 100/);
});
