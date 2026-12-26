import { PROJECTS, SMALL_PROJECTS } from "./projects.ts";


const PROFILES = [
  { name: "GitHub", handle: "micha31r", link: "https://github.com/micha31r" },
  { name: "LinkedIn", handle: "m-ren", link: "https://www.linkedin.com/in/m-ren/" },
  { name: "Email", handle: "hey@michaelren.dev", link: "mailto:hey@michaelren.dev" },
];

const TEXT_STYLE = "text-xl/relaxed tracking-tight text-pretty";

const SECTION_GAP = "pt-20";

/**
 * The home page, which is turned into HTML when the site is built and has no code in the
 * browser.
 */
export function HomePage() {
  return (
    <main className="mx-auto max-w-[31.25rem] px-4 py-16 sm:py-32">
      <h1 className="sr-only">Michael Ren</h1>
      <div className={`flex flex-col gap-[1.25em] ${TEXT_STYLE}`}>
        <p>
          Hey, I’m Michael, a software engineer at Microsoft in&nbsp;Melbourne. I moved here from
          New&nbsp;Zealand.
        </p>
        <p>
          I love experimenting with new ideas and building for the people around me. I’m interested
          in agents, cloud, and graphic and interface design.
        </p>
      </div>
      <section className={SECTION_GAP}>
        <h2 className="sr-only">Projects</h2>
        <div className="flex flex-col gap-4">
          {PROJECTS.map((project) => (
            <ProjectCard key={project.title} {...project} />
          ))}
        </div>
      </section>
      <SmallProjects />
      <Socials />
    </main>
  );
}

function ProjectCard({ title, text, link, Preview }: (typeof PROJECTS)[number]) {
  return (
    <a
      className="flex flex-col gap-4 rounded-3xl bg-default/80 p-4 text-lg tracking-tight
        outline-none transition-colors hover:bg-default focus-visible:ring-2
        focus-visible:ring-focus dark:bg-surface dark:hover:bg-surface-secondary"
      href={link}
    >
      <Preview />
      <div className="px-2">
        <h3 className="font-medium">{title}</h3>
        <p className="text-balance text-muted">{text}</p>
      </div>
    </a>
  );
}

function SmallProjects() {
  return (
    <section className={SECTION_GAP}>
      <p className={TEXT_STYLE}>
        Not everything I build is this polished. I care about the product as much as the code, so
        I prototype quickly, test what works and drop what doesn’t. Some of the older ideas were
        pretty bad.
      </p>
      <details className="group pt-6">
        <summary
          className="w-max cursor-pointer list-none rounded-full bg-default px-5 py-2.5
            font-medium outline-none transition-colors hover:bg-separator focus-visible:ring-2
            focus-visible:ring-focus [&::-webkit-details-marker]:hidden"
        >
          <span className="group-open:hidden">More projects</span>
          <span className="hidden group-open:inline">Fewer projects</span>
        </summary>
        <ul className="flex flex-col gap-4 pt-8">
          {SMALL_PROJECTS.map(({ title, year, text, link }) => (
            <li key={title}>
              <a
                className="block rounded-2xl bg-default/80 px-6 py-4.5 text-base tracking-tight
                  outline-none transition-colors hover:bg-default focus-visible:ring-2
                  focus-visible:ring-focus dark:bg-surface dark:hover:bg-surface-secondary"
                href={link}
              >
                <span className="flex justify-between font-medium">
                  {title}
                  <span className="font-normal text-muted tabular-nums">{year}</span>
                </span>
                <span className="block text-balance text-muted">{text}</span>
              </a>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

function Socials() {
  return (
    <section
      className={`flex flex-col gap-x-16 gap-y-2 sm:flex-row ${SECTION_GAP} ${TEXT_STYLE}`}
    >
      <h2 className="text-muted">Socials</h2>
      <ul className="grid grid-cols-[max-content_max-content] gap-x-6">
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
  );
}
