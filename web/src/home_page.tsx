import { PROJECTS } from "./projects.ts";


const IMAGE_FOLDER = "/assets/projects";

/**
 * The home page, which is turned into HTML when the site is built and has no code in the
 * browser.
 */
export function HomePage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
      <section
        className="flex max-w-3xl flex-col gap-6 text-xl tracking-tight text-pretty sm:text-2xl"
      >
        <img alt="" className="size-14" height={56} src="/assets/icon.png" width={56} />
        <h1 className="sr-only">Michael Ren</h1>
        <p>
          Michael is a software engineer based in Melbourne, currently working at Microsoft and
          building <TextLink href="https://heybloom.co">Bloom</TextLink>.
        </p>
        <p>
          He moved to Australia from New Zealand in 2023 and graduated from the University of
          Melbourne with a degree in Computer Science.
        </p>
        <p>
          Michael loves experimenting with new ideas and building for the people around him. He’s
          interested in agents, cloud, and graphic and interface design.
        </p>
        <p>
          Reach him by <TextLink href="mailto:hey@michaelren.dev">email</TextLink>.
        </p>
      </section>
      <section className="pt-20 sm:pt-28">
        <h2
          className="mb-8 text-4xl leading-none font-medium tracking-tighter sm:mb-10
            sm:text-[3.375rem]"
        >
          Projects
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {PROJECTS.map((project) => (
            <ProjectCard key={project.title} {...project} />
          ))}
        </div>
      </section>
    </main>
  );
}

function TextLink({ href, children }: { href: string; children: string }) {
  return (
    <a
      className="underline decoration-muted/50 underline-offset-4 hover:decoration-current"
      href={href}
    >
      {children}
    </a>
  );
}

function ProjectCard({ title, text, link, image }: (typeof PROJECTS)[number]) {
  return (
    <a
      className="overflow-hidden rounded-3xl bg-default/80 text-lg tracking-tight outline-none
        transition-colors hover:bg-default focus-visible:ring-2 focus-visible:ring-focus
        dark:bg-surface dark:hover:bg-default"
      href={link}
    >
      <picture>
        <source media="(prefers-color-scheme: dark)" srcSet={`${IMAGE_FOLDER}/${image.dark}`} />
        <img
          alt=""
          className="w-full"
          height={1024}
          src={`${IMAGE_FOLDER}/${image.light}`}
          width={1056}
        />
      </picture>
      <div className="p-6 sm:p-8">
        <h3 className="font-medium">{title}</h3>
        <p className="text-balance text-muted">{text}</p>
      </div>
    </a>
  );
}
