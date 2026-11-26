import assert from 'node:assert/strict';
import { test } from 'node:test';
import { trafficSource } from '../src/sources.js';

const BROWSER = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15';
const source = (query = '', { referer, ua = BROWSER } = {}) =>
  trafficSource(new Request('https://mre.to/x', { headers: { 'user-agent': ua, ...(referer && { referer }) } }), new URL(`https://mre.to/x${query}`));

test('?code= wins, then utm_source (and ref/source/via)', () => {
  assert.equal(source('?code=poster&utm_source=linkedin').source, 'poster');
  assert.equal(source('?utm_source=newsletter').source, 'Newsletter');
  assert.equal(source('?utm_source=LinkedIn').source, 'LinkedIn');
  assert.equal(source('?utm_source=ig').source, 'Instagram');
  assert.equal(source('?ref=producthunt').source, 'producthunt');
  assert.equal(source('?via=hn', { referer: 'https://www.google.com/' }).source, 'hn');
});

test('names search engines, social sites and email by referrer', () => {
  assert.equal(source('', { referer: 'https://www.google.com/' }).source, 'Google search');
  assert.equal(source('', { referer: 'https://www.google.com.au/' }).source, 'Google search');
  assert.equal(source('', { referer: 'https://mail.google.com/mail/u/0/' }).source, 'Gmail');
  assert.equal(source('', { referer: 'https://www.bing.com/search?q=x' }).source, 'Bing search');
  assert.equal(source('', { referer: 'https://duckduckgo.com/' }).source, 'DuckDuckGo');
  assert.equal(source('', { referer: 'https://www.linkedin.com/feed/' }).source, 'LinkedIn');
  assert.equal(source('', { referer: 'https://lnkd.in/abc' }).source, 'LinkedIn');
  assert.equal(source('', { referer: 'https://t.co/xyz' }).source, 'X');
  assert.equal(source('', { referer: 'https://l.facebook.com/' }).source, 'Facebook');
  assert.equal(source('', { referer: 'https://out.reddit.com/' }).source, 'Reddit');
  assert.equal(source('', { referer: 'https://news.ycombinator.com/item?id=1' }).source, 'Hacker News');
  assert.equal(source('', { referer: 'https://chatgpt.com/' }).source, 'ChatGPT');
  assert.equal(source('', { referer: 'https://blog.example.com/post' }).source, 'blog.example.com');
});

test('recognises in-app browsers that send no referrer', () => {
  const ua = (app) => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 ${app}`;
  assert.equal(source('', { ua: ua('Instagram 350.0.0.0') }).source, 'Instagram');
  assert.equal(source('', { ua: ua('[FBAN/FBIOS;FBAV/480.0]') }).source, 'Facebook');
  assert.equal(source('', { ua: ua('LinkedInApp/9.30') }).source, 'LinkedIn');
  assert.equal(source('', { ua: ua('musical_ly_37.0 BytedanceWebview') }).source, 'TikTok');
  assert.equal(source('').source, 'Direct');
});

test('picks up utm_campaign and utm_medium', () => {
  assert.deepEqual(source('?utm_source=newsletter&utm_medium=email&utm_campaign=launch-2026'), {
    source: 'Newsletter',
    medium: 'email',
    campaign: 'launch-2026',
  });
});

test('recognises the other common source parameters', () => {
  assert.equal(source('?ref_src=twsrc%5Etfw').source, 'X');
  assert.equal(source('?src=producthunt').source, 'producthunt');
  assert.equal(source('?from=newsletter').source, 'Newsletter');
});

test('names ad platforms and email tools from their click IDs', () => {
  assert.deepEqual(source('?gclid=abc'), { source: 'Google Ads', medium: 'cpc' });
  assert.equal(source('?msclkid=abc').source, 'Microsoft Ads');
  assert.equal(source('?fbclid=abc').source, 'Facebook');
  assert.equal(source('?ttclid=abc').source, 'TikTok');
  assert.deepEqual(source('?mc_cid=7f3a&mc_eid=1'), { source: 'Mailchimp', medium: 'email', campaign: '7f3a' });
  // A referrer or in-app browser is more specific than a shared click ID.
  assert.equal(source('?fbclid=abc', { referer: 'https://l.instagram.com/' }).source, 'Instagram');
  assert.equal(source('?fbclid=abc', { ua: 'Mozilla/5.0 (iPhone) Mobile/15E148 Instagram 350.0' }).source, 'Instagram');
});

test('picks up keywords, ad content and alternative campaign names', () => {
  assert.deepEqual(source('?utm_source=google&utm_medium=cpc&utm_campaign=brand&utm_term=link+shortener&utm_content=ad-a'), {
    source: 'Google',
    medium: 'cpc',
    campaign: 'brand',
    term: 'link shortener',
    content: 'ad-a',
  });
  assert.equal(source('?campaign=spring').campaign, 'spring');
  assert.equal(source('?keyword=resume').term, 'resume');
});
