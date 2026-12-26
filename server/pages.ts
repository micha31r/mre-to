import type { ImageInfo } from "./image_info.ts";
import type { PagePreview } from "./page_preview.ts";


// The pages that a short link can show instead of opening. They use the classes of
// HeroUI's components, because React would make the links slower.

export function renderNotFoundPage(): string {
  return renderPage("Link not found", "Check the address and try again.");
}

export function renderExpiredPage(): string {
  return renderPage("This link has expired");
}

export function renderErrorPage(): string {
  return renderPage("Something went wrong", "Try again in a moment.");
}

export function renderPasswordPage(error?: string): string {
  const problem = error ? `<p class="px-1 text-xs text-danger" role="alert">${error}</p>` : "";

  return renderPage(
    "This link has a password",
    undefined,
    `<form class="flex flex-col gap-4" method="post">
      <div class="textfield">
        <label class="label" for="password">Password</label>
        <input
          class="input input--secondary"
          id="password"
          name="password"
          type="password"
          autocomplete="off"
          ${error ? 'data-invalid="true"' : ""}
          autofocus
          required
        >
        ${problem}
      </div>
      <button class="button button--primary button--full-width">Open link</button>
    </form>`,
  );
}

/**
 * Renders what chat apps read to show a link. It has no destination if the link has a
 * password. The short link is the canonical one, so that apps keep pointing at it.
 */
export function renderPreviewPage(
  shortUrl: string,
  { title, description, image, imageAlt }: PagePreview,
  imageInfo?: ImageInfo,
  destination?: string,
): string {
  const shownTitle = title || (destination ? new URL(destination).hostname : "Protected link");
  const text = escapeHtml(shownTitle);
  const secureImage = image?.startsWith("https:") ? image : undefined;
  const shownImageAlt = image && (imageAlt || shownTitle);

  const tags: [attribute: string, name: string, content: string | number | undefined][] = [
    ["name", "description", description],
    ["property", "og:type", "website"],
    ["property", "og:url", shortUrl],
    ["property", "og:title", shownTitle],
    ["property", "og:description", description],
    ["property", "og:image", image],
    ["property", "og:image:secure_url", secureImage],
    ["property", "og:image:type", imageInfo?.type],
    ["property", "og:image:width", imageInfo?.width],
    ["property", "og:image:height", imageInfo?.height],
    ["property", "og:image:alt", shownImageAlt],
    ["name", "twitter:card", image ? "summary_large_image" : "summary"],
    ["name", "twitter:title", shownTitle],
    ["name", "twitter:description", description],
    ["name", "twitter:image", image],
    ["name", "twitter:image:alt", shownImageAlt],
  ];
  const metaTags = tags
    .filter(([, , content]) => content)
    .map(([attribute, name, content]) => {
      return `<meta ${attribute}="${name}" content="${escapeHtml(String(content))}">`;
    });

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8">
    <title>${text}</title>
    <link rel="canonical" href="${escapeHtml(shortUrl)}">
    ${metaTags.join("\n    ")}
  </head>
  <body>
    ${destination ? `<a href="${escapeHtml(destination)}">${text}</a>` : text}
  </body>
</html>`;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (character) => `&#${character.charCodeAt(0)};`);
}

function renderPage(title: string, description?: string, content = ""): string {
  const details = description
    ? `<p class="card__description text-balance">${description}</p>`
    : "";

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${title}</title>
    <link rel="icon" href="/favicon.ico" sizes="48x48">
    <link rel="stylesheet" href="/assets/index.css">
    <script src="/assets/theme.js"></script>
  </head>
  <body class="bg-background text-foreground">
    <main class="flex min-h-dvh items-center justify-center p-4">
      <div class="card card--default w-full max-w-sm gap-6 p-6">
        <div class="card__header items-center gap-1 text-center">
          <img class="mb-4 size-12" src="/assets/icon.png" alt="">
          <h1 class="text-lg font-semibold tracking-tight">${title}</h1>
          ${details}
        </div>
        ${content}
      </div>
    </main>
  </body>
</html>`;
}
