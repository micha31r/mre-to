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
