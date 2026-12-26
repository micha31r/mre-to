import { PROJECTS } from "./projects.ts";


const PROFILES = [
  { name: "GitHub", handle: "micha31r", link: "https://github.com/micha31r" },
  { name: "LinkedIn", handle: "m-ren", link: "https://www.linkedin.com/in/m-ren/" },
  { name: "Email", handle: "hey@michaelren.dev", link: "mailto:hey@michaelren.dev" },
];

// As wide as makes the lines end between phrases.
const TEXT_STYLE =
  "mx-auto max-w-[23.5em] text-xl/relaxed tracking-tight text-pretty sm:text-[1.625rem]/relaxed";

/**
 * The home page, which is turned into HTML when the site is built and has no code in the
 * browser.
 */
export function HomePage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-32">
      <section className={`flex flex-col gap-[1.25em] ${TEXT_STYLE}`}>
        <h1 className="sr-only">Michael Ren</h1>
        <p>
          Michael is a software engineer based in Melbourne, currently working at Microsoft.
        </p>
        <p>
          He moved to Australia from New&nbsp;Zealand in 2023 and graduated from the University of
          Melbourne with a degree in Computer&nbsp;Science.
        </p>
        <p>
          Michael loves experimenting with new ideas and building for the people around him. He’s
          interested in agents, cloud, and graphic and interface design.
        </p>
      </section>
      <section className="pt-20 sm:pt-32">
        <h2 className="sr-only">Projects</h2>
        <div className="flex flex-col gap-4">
          {PROJECTS.map((project) => (
            <ProjectCard key={project.title} {...project} />
          ))}
        </div>
      </section>
      {/* The columns start at even steps, and the last one ends where the description does. */}
      <section
        className={`grid grid-cols-[1fr_max-content] gap-y-2 pt-20
          sm:grid-cols-[1fr_1fr_max-content] sm:pt-32 ${TEXT_STYLE}`}
      >
        <h2 className="col-span-full text-muted sm:col-span-1">Socials</h2>
        <ul className="col-span-2 grid grid-cols-subgrid">
          {PROFILES.map(({ name, handle, link }) => (
            <li key={name} className="col-span-full grid grid-cols-subgrid">
              <a
                className="group col-span-full grid grid-cols-subgrid rounded-md outline-none
                  focus-visible:ring-2 focus-visible:ring-focus"
                href={link}
              >
                <span>{name}</span>
                <span
                  className="text-muted decoration-muted/50 underline-offset-4
                    group-hover:underline"
                >
                  {handle}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

function ProjectCard({ title, text, link, Preview }: (typeof PROJECTS)[number]) {
  return (
    <a
      className="flex flex-col gap-5 rounded-3xl bg-default/80 p-4 text-lg tracking-tight
        outline-none transition-colors hover:bg-default focus-visible:ring-2
        focus-visible:ring-focus sm:gap-8 sm:p-8 md:flex-row-reverse md:items-end dark:bg-surface
        dark:hover:bg-surface-secondary"
      href={link}
    >
      <div className="md:w-3/5 md:shrink-0">
        <Preview />
      </div>
      <div className="px-2 pb-2 sm:p-0 md:grow">
        <h3 className="font-medium">{title}</h3>
        <p className="text-balance text-muted">{text}</p>
      </div>
    </a>
  );
}
