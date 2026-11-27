// The few HTML pages visitors can see: errors, the password prompt, and the
// link preview served to crawlers.

import { escapeHtml as e } from './http.js';

const STYLE = `
  *, *::before, *::after { box-sizing: border-box; }
  :root { color-scheme: light dark; --bg: #fff; --fg: #000; --muted: #6b6b6b; --line: #d4d4d4; --error: #c62828; }
  @media (prefers-color-scheme: dark) { :root { --bg: #0e0e0e; --fg: #f2f2f2; --muted: #9a9a9a; --line: #3a3a3a; --error: #ef8b8b; } }
  html, body { margin: 0; }
  body {
    min-height: 100vh; min-height: 100dvh; display: flex; align-items: center; justify-content: center;
    padding: 48px 24px; background: var(--bg); color: var(--fg); text-align: center;
    font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
    font-size: 20px; line-height: 1.45; -webkit-font-smoothing: antialiased;
  }
  main { width: 100%; max-width: 22em; }
  p { margin: 0 0 1.2em; text-wrap: balance; }
  p:last-child { margin-bottom: 0; }
  .muted { color: var(--muted); }
  a { color: inherit; }
  form { display: flex; flex-direction: column; gap: 12px; }
  input, button { font: inherit; font-size: 18px; padding: 12px 14px; border-radius: 10px; }
  input { border: 1px solid var(--line); background: transparent; color: inherit; width: 100%; }
  input:focus { outline: 2px solid var(--fg); outline-offset: 1px; }
  button { border: 0; background: var(--fg); color: var(--bg); cursor: pointer; }
  .error { color: var(--error); font-size: 16px; margin: 0; }
`;

function layout(title, body, head = '') {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<link rel="icon" href="data:,">
<title>${e(title)}</title>
${head}<style>${STYLE}</style>
</head>
<body><main>${body}</main></body>
</html>`;
}

export function notFoundPage() {
  return layout('Link not found', '<p>This short link doesn’t exist.</p><p class="muted">Check the address and try again.</p>');
}

export function expiredPage() {
  return layout('Link expired', '<p>This link has expired.</p>');
}

export function errorPage() {
  return layout('Something went wrong', '<p>Something went wrong.</p><p class="muted">Try again in a moment.</p>');
}

export function unlockPage({ error } = {}) {
  return layout(
    'Password required',
    `<p>This link is password protected.</p>
<form method="post">
  <input type="password" name="password" placeholder="Password" aria-label="Password" autocomplete="current-password" required autofocus>
  ${error ? `<p class="error" role="alert">${e(error)}</p>` : ''}
  <button type="submit">Continue</button>
</form>`,
  );
}

// For crawlers only. `target` is null for password-protected links, so the
// destination never leaks into a preview. The short link is the canonical URL
// and there's no meta refresh, so crawlers that follow redirects (LinkedIn,
// Facebook) keep linking to the short link instead of the destination.
export function previewPage({ preview = {}, shortUrl, target }) {
  const title = preview.title || (target ? new URL(target).hostname : 'Protected link');
  const tags = [
    ['property', 'og:type', 'website'],
    ['property', 'og:url', shortUrl],
    ['property', 'og:title', title],
    ['property', 'og:description', preview.description],
    ['property', 'og:image', preview.image],
    ['property', 'og:image:secure_url', preview.image?.startsWith('https:') ? preview.image : undefined],
    ['property', 'og:image:type', preview.image && preview.imageInfo?.type],
    // Stating the size lets WhatsApp and Facebook show the image on the first share.
    ['property', 'og:image:width', preview.image && preview.imageInfo?.width],
    ['property', 'og:image:height', preview.image && preview.imageInfo?.height],
    ['property', 'og:image:alt', preview.image && (preview.imageAlt || title)],
    ['name', 'twitter:card', preview.image ? 'summary_large_image' : 'summary'],
    ['name', 'twitter:title', title],
    ['name', 'twitter:description', preview.description],
    ['name', 'twitter:image', preview.image],
    ['name', 'twitter:image:alt', preview.image && (preview.imageAlt || title)],
    ['name', 'description', preview.description],
  ]
    .filter(([, , content]) => content)
    .map(([attr, name, content]) => `<meta ${attr}="${name}" content="${e(content)}">\n`)
    .join('');
  const canonical = `<link rel="canonical" href="${e(shortUrl)}">\n`;
  const body = target ? `<p><a href="${e(target)}">${e(title)}</a></p>` : `<p>${e(title)}</p>`;
  return layout(title, body, tags + canonical);
}
