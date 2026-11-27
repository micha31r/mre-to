// The few HTML pages visitors can see: errors, the password prompt, and the
// link preview served to crawlers.

import { escapeHtml as e } from './http.js';

// Styled by HeroUI's own stylesheet, built to /admin/assets/pages.css
// (admin/src/pages.css), with the same markup HeroUI renders for the admin
// sign-in card. No JavaScript beyond following the light/dark setting.

function layout(title, body, head = '') {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<link rel="icon" href="/admin/favicon.ico" sizes="48x48">
<link rel="stylesheet" href="/admin/assets/pages.css">
<title>${e(title)}</title>
<script>document.documentElement.className = document.documentElement.dataset.theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';</script>
${head}</head>
<body class="bg-background text-foreground"><main class="grid min-h-dvh place-items-center p-4">${body}</main></body>
</html>`;
}

// A HeroUI card: title, description, and optional content and footer.
function card({ title, description, content = '', footer = '' }) {
  return `<div class="card card--default w-full max-w-sm" data-slot="card">
<div class="card__header" data-slot="card-header"><h3 class="card__title" data-slot="card-title">${e(title)}</h3>${description ? `<p class="card__description" data-slot="card-description">${e(description)}</p>` : ''}</div>
${content ? `<div class="card__content flex flex-col gap-4" data-slot="card-content">${content}</div>` : ''}
${footer ? `<div class="card__footer" data-slot="card-footer">${footer}</div>` : ''}
</div>`;
}

const DANGER_ICON =
  '<svg fill="none" height="16" role="presentation" viewBox="0 0 16 16" width="16" xmlns="http://www.w3.org/2000/svg" data-slot="alert-default-icon"><path clip-rule="evenodd" d="M8 13.5a5.5 5.5 0 1 0 0-11a5.5 5.5 0 0 0 0 11M8 15A7 7 0 1 0 8 1a7 7 0 0 0 0 14m1-4.5a1 1 0 1 1-2 0a1 1 0 0 1 2 0M8.75 5a.75.75 0 0 0-1.5 0v2.5a.75.75 0 0 0 1.5 0z" fill="currentColor" fill-rule="evenodd"></path></svg>';

function dangerAlert(message) {
  return `<div class="alert alert--danger" data-slot="alert-root" role="alert"><div class="alert__indicator" data-slot="alert-indicator">${DANGER_ICON}</div><div class="alert__content" data-slot="alert-content"><p class="alert__title" data-slot="alert-title">${e(message)}</p></div></div>`;
}

export function notFoundPage() {
  return layout('Link not found', card({ title: 'Link not found', description: 'This short link doesn’t exist. Check the address and try again.' }));
}

export function expiredPage() {
  return layout('Link expired', card({ title: 'Link expired', description: 'This link is no longer available.' }));
}

export function errorPage() {
  return layout('Something went wrong', card({ title: 'Something went wrong', description: 'Try again in a moment.' }));
}

export function unlockPage({ error } = {}) {
  const field = `<div data-slot="textfield" class="textfield" data-required="true"><label class="label" data-slot="label" for="password">Password</label><input id="password" class="input input--secondary" data-slot="input" type="password" name="password" autocomplete="current-password" required autofocus></div>`;
  return layout(
    'Password required',
    `<form method="post" class="contents">${card({
      title: 'Password required',
      description: 'This link is password protected.',
      content: field + (error ? dangerAlert(error) : ''),
      footer: '<button data-slot="button" class="button button--full-width button--md button--primary" type="submit">Continue</button>',
    })}</form>`,
  );
}

// For crawlers only. `target` is null for password-protected links, so the
// destination never leaks into a preview. The short link is the canonical URL
// and there's no meta refresh, so crawlers don't jump through to the
// destination and link to it instead of the short link.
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
