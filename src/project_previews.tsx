import { Fragment } from "react";
import type { CSSProperties, ReactNode } from "react";


function Panel({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div
      aria-hidden
      className={`rounded-2xl bg-surface p-5 text-base shadow-lg shadow-black/5 sm:p-7 md:h-54
        lg:text-lg dark:bg-default ${className}`}
    >
      {children}
    </div>
  );
}

type TimedProps = {
  // In seconds of the loop.
  from: number;
  until: number;

  change: "shown" | "hidden" | "grown" | "dimmed" | "crossed-out" | "shortened";
  className?: string;
  children?: ReactNode;
};

/**
 * A part of a preview that is changed for a while.
 */
function Timed({ from, until, change, className = "", children }: TimedProps) {
  const name = `preview-${change}`;
  const style = { "--from": from, "--until": until, "--keyframes": name } as CSSProperties;

  return (
    <span className={`preview-timed ${name} ${className}`} style={style}>
      {children}
    </span>
  );
}

const SPOKEN = [
  { text: "um yeah", isLeftOut: true },
  { text: "let’s do" },
  { text: "two no wait", isLeftOut: true },
  { text: "three" },
  { text: "so uh", isLeftOut: true },
  { text: "see you there" },
];

const WORD_SECONDS = 0.23;

const PRESSED_AT = 0.6;
const RELEASED_AT = 4.3;
const WRITTEN_AT = 5.2;
const CLEARED_AT = 9.6;

// The spoken words go away while the written ones cover them.
const FORGOTTEN_AT = 7;

/**
 * Talking, and the text that is left without the words that nobody needs.
 */
export function YapPreview() {
  let wordCount = 0;

  function renderWord(word: string) {
    wordCount += 1;

    return (
      <Fragment key={wordCount}>
        {" "}
        <Timed change="shown" from={PRESSED_AT + wordCount * WORD_SECONDS} until={FORGOTTEN_AT}>
          {word}
        </Timed>
      </Fragment>
    );
  }

  return (
    <Panel className="yap-preview flex flex-col items-center gap-6">
      <p
        className="grid grow place-items-center text-center text-xl tracking-tight text-balance
          *:col-start-1 *:row-start-1 lg:text-2xl"
      >
        <Timed change="hidden" className="text-muted" from={WRITTEN_AT} until={CLEARED_AT}>
          {SPOKEN.map(({ text, isLeftOut }) => {
            const words = text.split(" ").map(renderWord);

            return isLeftOut ? <LeftOut key={text}>{words}</LeftOut> : words;
          })}
        </Timed>
        <Timed change="shown" from={WRITTEN_AT} until={CLEARED_AT}>
          Let’s do three. See you there!
          <Caret />
        </Timed>
      </p>
      <Widget />
    </Panel>
  );
}

function LeftOut({ children }: { children: ReactNode }) {
  const seconds = { from: RELEASED_AT + 0.2, until: FORGOTTEN_AT };

  return (
    <>
      {" "}
      <Timed change="dimmed" className="relative inline-block" {...seconds}>
        {children}
        <Timed
          change="crossed-out"
          className="absolute inset-x-0 top-[56%] h-[1.5px] origin-left bg-current"
          {...seconds}
        />
      </Timed>
    </>
  );
}

const LEVELS = [0.35, 0.6, 0.45, 0.9, 0.7, 0.5, 1, 0.8, 0.45, 0.9, 0.6, 0.75, 0.4, 0.55, 0.3];

/**
 * Opens while someone talks and until the text is there.
 */
function Widget() {
  const seconds = { from: PRESSED_AT, until: WRITTEN_AT };

  return (
    <span className="grid h-9 place-items-center *:col-start-1 *:row-start-1">
      <Timed
        change="hidden"
        className="h-2.5 w-11 rounded-full bg-neutral-900 dark:bg-neutral-950"
        {...seconds}
      />
      <Timed
        change="grown"
        className="grid h-9 w-26 place-items-center rounded-full bg-neutral-900
          shadow-[inset_0_1.5px_1px_rgb(255_255_255/0.14),0_4px_12px_rgb(0_0_0/0.2)]
          *:col-start-1 *:row-start-1 dark:bg-neutral-950"
        {...seconds}
      >
        <span className="flex gap-[3px]">
          {LEVELS.map((_, index) => (
            <span key={index} className="size-0.5 rounded-full bg-neutral-400" />
          ))}
        </span>
        <Timed
          change="shown"
          className="flex h-5 items-center gap-[3px]"
          from={PRESSED_AT}
          until={RELEASED_AT}
        >
          {LEVELS.map((level, index) => (
            <span
              key={index}
              className="preview-level w-0.5 rounded-full bg-neutral-300"
              style={{ height: `${level * 100}%`, animationDelay: `${index * -170}ms` }}
            />
          ))}
        </Timed>
      </Timed>
    </span>
  );
}

function Caret() {
  return (
    <span className="preview-caret ml-px inline-block h-[1.2em] w-0.5 bg-accent align-[-0.22em]" />
  );
}

// In percent of the chart, without today.
const DAYS = [
  30, 34, 37, 32, 27, 20, 23, 35, 41, 43, 39, 32, 25, 21, 24, 42, 47, 55, 79, 66, 45, 38, 51,
];

const VISITS = [
  { path: "/pricing", browser: "Safari" },
  { path: "/", browser: "Chrome" },
  { path: "/docs", browser: "Edge" },
  { path: "/blog", browser: "Safari" },
  { path: "/", browser: "Firefox" },
  { path: "/docs", browser: "Chrome" },
];

const COUNTS = Array.from({ length: 36 }, (_, index) => 1204 + index);

/**
 * Visits that arrive, and what they add to today.
 */
export function TelemetryPreview() {
  return (
    <Panel
      className="telemetry-preview grid grid-cols-2 gap-x-6 gap-y-5
        md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:grid-rows-[auto_minmax(0,1fr)] md:gap-x-8"
    >
      <div>
        <p className="text-muted">Visitors</p>
        <div className="h-9 overflow-hidden text-3xl/9 font-semibold tracking-tight tabular-nums">
          <div className="preview-count">
            {COUNTS.map((count) => (
              <p key={count}>{count.toLocaleString("en")}</p>
            ))}
          </div>
        </div>
      </div>
      <div className="preview-visits h-16 overflow-hidden md:col-start-1 md:h-auto">
        <ul>
          {[...VISITS, ...VISITS].map(({ path, browser }, index) => (
            <li key={index} className="flex h-8 items-center justify-between gap-3">
              {path}
              <span className="text-muted">{browser}</span>
            </li>
          ))}
        </ul>
      </div>
      <div
        className="col-span-2 flex h-24 items-end gap-1 overflow-hidden border-b border-separator
          md:col-span-1 md:col-start-2 md:row-span-2 md:row-start-1 md:h-auto"
      >
        {DAYS.map((height, index) => (
          <span
            key={index}
            className="grow rounded-t bg-accent/30"
            style={{ height: `${height}%` }}
          />
        ))}
        <span className="preview-today h-full grow rounded-t bg-accent" />
      </div>
    </Panel>
  );
}

const SHORTENED_AT = 1.2;

// The clicks from each place, and the seconds of the loop when their number changes.
const PLACES = [
  { name: "Post", counts: [0, 12, 94, 207, 341], seconds: [2.2, 3.8, 5.2, 7.2] },
  { name: "Poster", counts: [0, 3, 21, 48, 86], seconds: [2.9, 4.5, 5.9, 7.7] },
  { name: "Email", counts: [0, 31, 78, 102, 127], seconds: [2.5, 3.4, 4.9, 6.6] },
];

/**
 * A long address that turns into a short link, and the clicks from where it was shared.
 */
export function ShortenerPreview() {
  return (
    <Panel className="shortener-preview flex flex-col justify-between gap-5">
      <p
        className="grid text-xl tracking-tight whitespace-nowrap *:col-start-1 *:row-start-1
          lg:text-2xl"
      >
        <Timed
          change="shortened"
          className="origin-left overflow-hidden mask-r-from-80% text-muted"
          from={SHORTENED_AT}
          until={CLEARED_AT}
        >
          example.com/shop/2026/summer-collection?ref=homepage
        </Timed>
        <Timed change="shown" from={SHORTENED_AT + 0.15} until={CLEARED_AT}>
          mre.to/<span className="text-accent">summer</span>
        </Timed>
      </p>
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {PLACES.map((place) => (
          <Clicks key={place.name} {...place} />
        ))}
      </div>
    </Panel>
  );
}

function Clicks({ name, counts, seconds }: (typeof PLACES)[number]) {
  return (
    <div className="rounded-xl bg-default/60 px-3 py-3 sm:px-4 dark:bg-surface">
      <p className="text-muted">{name}</p>
      <div className="h-9 overflow-hidden text-3xl/9 font-semibold tracking-tight tabular-nums">
        <div
          className="preview-clicks"
          style={{ animationTimingFunction: buildSteps(seconds) }}
        >
          {counts.map((count) => (
            <p key={count}>{count}</p>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Moves an animation on by the same step at each of the seconds, and back at the end.
 */
function buildSteps(seconds: number[]): string {
  const stops = seconds.flatMap((second, index) => [
    `${index / seconds.length} ${second * 10}%`,
    `${(index + 1) / seconds.length} ${second * 10 + 2}%`,
  ]);
  return `linear(0, ${stops.join(", ")}, 1 96%, 0 98%, 0)`;
}
