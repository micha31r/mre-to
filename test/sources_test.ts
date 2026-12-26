import assert from "node:assert/strict";
import { test } from "node:test";

import { findSource, normalizeCode } from "../server/sources.ts";
import { BROWSER } from "./helpers.ts";


function nameSource(query = "", referrer = "", app = ""): string {
  return findSource(new URLSearchParams(query), referrer, `${BROWSER} ${app}`).source;
}

test("the share code comes first, then the parameters that say a source", () => {
  assert.equal(nameSource("code=poster&utm_source=linkedin"), "poster");
  assert.equal(nameSource("ref_src=twsrc%5Etfw&utm_source=linkedin"), "X");
  assert.equal(nameSource("utm_source=LinkedIn"), "LinkedIn");
  assert.equal(nameSource("utm_source=ig"), "Instagram");
  assert.equal(nameSource("ref=producthunt"), "producthunt");
  assert.equal(nameSource("src=producthunt"), "producthunt");
  assert.equal(nameSource("from=newsletter"), "Newsletter");
  assert.equal(nameSource("via=hn", "https://www.google.com/"), "hn");
});

test("the referrer is named", () => {
  for (const [referrer, name] of [
    ["https://www.google.com/", "Google search"],
    ["https://www.google.com.au/", "Google search"],
    ["https://mail.google.com/mail/u/0/", "Gmail"],
    ["https://www.bing.com/search?q=x", "Bing search"],
    ["https://duckduckgo.com/", "DuckDuckGo"],
    ["https://lnkd.in/abc", "LinkedIn"],
    ["https://t.co/xyz", "X"],
    ["https://l.facebook.com/", "Facebook"],
    ["https://out.reddit.com/", "Reddit"],
    ["https://news.ycombinator.com/item?id=1", "Hacker News"],
    ["https://chatgpt.com/", "ChatGPT"],
    ["https://blog.example.com/post", "blog.example.com"],
    ["not an address", "Direct"],
    ["", "Direct"],
  ]) {
    assert.equal(nameSource("", referrer), name);
  }
});

test("an app's own browser is named when there is no referrer", () => {
  assert.equal(nameSource("", "", "Instagram 350.0.0.0"), "Instagram");
  assert.equal(nameSource("", "", "[FBAN/FBIOS;FBAV/480.0]"), "Facebook");
  assert.equal(nameSource("", "", "LinkedInApp/9.30"), "LinkedIn");
  assert.equal(nameSource("", "", "musical_ly_37.0 BytedanceWebview"), "TikTok");
  assert.equal(nameSource("fbclid=abc", "", "Instagram 350.0"), "Instagram");
});

test("click IDs name the ad platform or email tool last", () => {
  assert.equal(nameSource("msclkid=abc"), "Microsoft Ads");
  assert.equal(nameSource("fbclid=abc"), "Facebook");
  assert.equal(nameSource("fbclid=abc", "https://l.instagram.com/"), "Instagram");

  const { source, medium, campaign } = findSource(new URLSearchParams("mc_cid=7f3a"), "", "");
  assert.deepEqual({ source, medium, campaign }, {
    source: "Mailchimp",
    medium: "email",
    campaign: "7f3a",
  });
});

test("the tags of a campaign are read and cleaned", () => {
  const query = "utm_source=google&utm_medium=cpc&campaign=spring&keyword=a+b&utm_content=<ad>";
  assert.deepEqual(findSource(new URLSearchParams(query), "", ""), {
    source: "Google",
    medium: "cpc",
    campaign: "spring",
    term: "a b",
    content: "ad",
  });
});

test("different spellings of a code count together", () => {
  assert.equal(normalizeCode(" LinkedIn  Bio! "), "linkedin-bio");
  assert.equal(normalizeCode("x".repeat(60)).length, 50);
});
