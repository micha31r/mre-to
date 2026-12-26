type Project = {
  title: string;
  text: string;
  link: string;

  // The names of two files in public/assets/projects, both 1056 x 1024 pixels.
  image: {
    light: string;
    dark: string;
  };
};

export const PROJECTS: Project[] = [
  {
    title: "Yap",
    text: "Hold a key, speak, and let go. Clean text lands in the app you are in.",
    link: "https://yap.mre.to",
    image: {
      light: "yap_light.webp",
      dark: "yap_dark.webp",
    },
  },
  {
    title: "Telemetry",
    text: "Visits, sales, logs and measurements from all your apps, in one place.",
    link: "https://telemetry.mre.to",
    image: {
      light: "telemetry_light.webp",
      dark: "telemetry_dark.webp",
    },
  },
];
