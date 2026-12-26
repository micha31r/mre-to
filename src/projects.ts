import type { ReactNode } from "react";

import { ShortenerPreview, TelemetryPreview, YapPreview } from "./project_previews.tsx";


type Project = {
  title: string;
  text: string;
  link: string;
  Preview: () => ReactNode;
};

export const PROJECTS: Project[] = [
  {
    title: "Yap",
    text: "Hold a key, speak, and let go. Clean text lands in the app you are in.",
    link: "https://yap.mre.to",
    Preview: YapPreview,
  },
  {
    title: "Telemetry",
    text: "Visits, sales, logs and measurements from all your apps, in one place.",
    link: "https://telemetry.mre.to",
    Preview: TelemetryPreview,
  },
  {
    title: "Shortener",
    text: "Short links you can keep track of, for every post, poster and email.",
    link: "https://shortener.mre.to",
    Preview: ShortenerPreview,
  },
];

export const SMALL_PROJECTS = [
  {
    title: "Sandbox",
    year: 2026,
    text: "Gives an AI agent a container that only sees one folder.",
    link: "https://github.com/micha31r/sandbox-cli",
  },
  {
    title: "Promo",
    year: 2026,
    text: "Finds the offers in Gmail promotions that still work.",
    link: "https://github.com/micha31r/promo-cli",
  },
  {
    title: "MacroBuddy",
    year: 2026,
    text: "Turns a phone into a macro pad for a computer.",
    link: "https://github.com/micha31r/macrobuddy",
  },
  {
    title: "Core",
    year: 2026,
    text: "The accounts, encryption and look that my web apps share.",
    link: "https://github.com/micha31r/mre-core",
  },
  {
    title: "Tile",
    year: 2025,
    text: "Four goals a day, and friends to keep you motivated.",
    link: "https://github.com/micha31r/Tile",
  },
  {
    title: "fds",
    year: 2024,
    text: "Finds files by their content, to check what is backed up.",
    link: "https://github.com/micha31r/fds",
  },
];
