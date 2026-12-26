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

  change: "shown" | "hidden" | "pressed" | "dimmed" | "crossed-out";
  className?: string;
  children?: ReactNode;
};

/**
 * A part of the preview of Yap that is changed for a while.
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

/**
 * Holding the key, talking, and the text that is there after letting go.
 */
export function YapPreview() {
  let wordCount = 0;

  function renderWord(word: string) {
    wordCount += 1;

    return (
      <Fragment key={wordCount}>
        {" "}
        <Timed change="shown" from={PRESSED_AT + wordCount * WORD_SECONDS} until={CLEARED_AT}>
          {word}
        </Timed>
      </Fragment>
    );
  }

  return (
    <Panel className="yap-preview flex flex-col justify-between gap-5">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:gap-6">
        <div className="flex shrink-0 items-center gap-3">
          <Key />
          <Widget />
        </div>
        <p className="text-balance text-muted md:pt-1">
          {SPOKEN.map(({ text, isLeftOut }) => {
            const words = text.split(" ").map(renderWord);

            return isLeftOut ? <LeftOut key={text}>{words}</LeftOut> : words;
          })}
        </p>
      </div>
      <p
        className="grid rounded-2xl px-4 py-2.5 ring-1 ring-black/10 *:col-start-1 *:row-start-1
          sm:px-5 sm:py-3 dark:ring-white/15"
      >
        <Timed change="hidden" from={WRITTEN_AT} until={CLEARED_AT}>
          <Caret />
        </Timed>
        <Timed change="shown" from={WRITTEN_AT} until={CLEARED_AT}>
          Let’s do three. See you there!
          <Caret />
        </Timed>
      </p>
    </Panel>
  );
}

function LeftOut({ children }: { children: ReactNode }) {
  const seconds = { from: RELEASED_AT + 0.2, until: CLEARED_AT };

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

function Key() {
  return (
    <span className="mt-0.75 rounded-lg bg-neutral-300 dark:bg-neutral-800">
      <Timed
        change="pressed"
        className="flex h-8.25 w-9 items-end rounded-lg border border-neutral-300
          bg-white p-1.5 text-sm leading-none font-medium text-neutral-800 dark:border-transparent
          dark:bg-neutral-600 dark:text-neutral-100"
        from={PRESSED_AT}
        until={RELEASED_AT}
      >
        fn
      </Timed>
    </span>
  );
}

const LEVELS = [0.35, 0.6, 0.45, 0.9, 0.7, 0.5, 1, 0.8, 0.45, 0.9, 0.6, 0.75, 0.4, 0.55, 0.3];

function Widget() {
  return (
    <span
      className="grid h-9 w-26 place-items-center rounded-full bg-neutral-900
        shadow-[inset_0_1.5px_1px_rgb(255_255_255/0.14),0_4px_12px_rgb(0_0_0/0.2)]
        *:col-start-1 *:row-start-1"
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
