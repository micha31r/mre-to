import { ShortenerPreview, TelemetryPreview, YapPreview } from "./project_previews.tsx";


// Each one is a paragraph of the story, with the name as a link in the middle.
export const PROJECTS = [
  {
    before: "Lately he types less and talks more. He built ",
    name: "Yap",
    after: ", which turns speech into clean text in any app on his Mac and iPhone.",
    link: "https://yap.mre.to",
    Preview: YapPreview,
  },
  {
    before: "To see whether people use what he makes, he built ",
    name: "Telemetry",
    after: ". It keeps the visits, sales, logs and measurements of all his apps in one place.",
    link: "https://telemetry.mre.to",
    Preview: TelemetryPreview,
  },
  {
    before: "And to see how they found it, he built ",
    name: "Shortener",
    after: ", with a short link for every post, poster and email.",
    link: "https://shortener.mre.to",
    Preview: ShortenerPreview,
  },
];

export const SMALL_PROJECTS = [
  {
    name: "Sandbox",
    year: 2026,
    text: "Gives an AI agent a container that only sees one folder.",
    link: "https://github.com/micha31r/sandbox-cli",
  },
  {
    name: "Promo",
    year: 2026,
    text: "Finds the offers in Gmail promotions that still work.",
    link: "https://github.com/micha31r/promo-cli",
  },
  {
    name: "MacroBuddy",
    year: 2026,
    text: "Turns a phone into a macro pad for a computer.",
    link: "https://github.com/micha31r/macrobuddy",
  },
  {
    name: "Core",
    year: 2026,
    text: "The accounts, encryption and look that his web apps share.",
    link: "https://github.com/micha31r/mre-core",
  },
  {
    name: "Tile",
    year: 2025,
    text: "Four goals a day, and friends who keep you going.",
    link: "https://github.com/micha31r/Tile",
  },
  {
    name: "Attendance",
    year: 2025,
    text: "One link that records who came to a meeting.",
    link: "https://attendance.dscubed.org.au",
  },
];
