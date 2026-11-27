import { Card, ToggleButton, ToggleButtonGroup, Tooltip } from '@heroui/react';
import { useState } from 'react';

// [id, button label, accessible label]
const RANGES = [
  ['today', 'Today', 'Today, by hour'],
  ['7d', '7D', 'Last 7 days'],
  ['30d', '1M', 'Last 30 days'],
  ['3m', '3M', 'Last 3 months, by week'],
  ['6m', '6M', 'Last 6 months, by week'],
  ['1y', '1Y', 'Last year, by month'],
  ['2y', '2Y', 'Last 2 years, by month'],
];

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const fmt = (d, opts) => d.toLocaleDateString(undefined, opts);

// Turns the stored counts (per hour today, per day otherwise) into bars.
function buckets(range, stats) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daily = (d) => stats.daily[dayKey(d)] || 0;
  const visitorsOn = (d) => stats.dailyVisitors?.[dayKey(d)] || 0;

  if (range === 'today') {
    return Array.from({ length: 24 }, (_, h) => {
      const at = new Date(today.getFullYear(), today.getMonth(), today.getDate(), h);
      const label = at.toLocaleTimeString(undefined, { hour: 'numeric', hour12: true });
      return { key: h, count: stats.hourly?.[h] || 0, label, axis: label };
    });
  }

  if (range === '7d' || range === '30d') {
    const n = range === '7d' ? 7 : 30;
    return Array.from({ length: n }, (_, i) => {
      const d = addDays(today, i - n + 1);
      return { key: dayKey(d), count: daily(d), visitors: visitorsOn(d), label: fmt(d, { weekday: 'short', day: 'numeric', month: 'short' }), axis: fmt(d, { day: 'numeric', month: 'short' }) };
    });
  }

  if (range === '3m' || range === '6m') {
    const weeks = range === '3m' ? 13 : 26;
    return Array.from({ length: weeks }, (_, i) => {
      const end = addDays(today, (i - weeks + 1) * 7);
      const start = addDays(end, -6);
      let count = 0;
      let visitors = 0;
      for (let d = start; d <= end; d = addDays(d, 1)) {
        count += daily(d);
        visitors += visitorsOn(d);
      }
      return { key: dayKey(start), count, visitors, label: `Week of ${fmt(start, { day: 'numeric', month: 'short' })}`, axis: fmt(start, { day: 'numeric', month: 'short' }) };
    });
  }

  // Months: sum the daily counts by YYYY-MM.
  const months = range === '1y' ? 12 : 24;
  const byMonth = {};
  const visitorsByMonth = {};
  for (const [day, n] of Object.entries(stats.daily)) byMonth[day.slice(0, 7)] = (byMonth[day.slice(0, 7)] || 0) + n;
  for (const [day, n] of Object.entries(stats.dailyVisitors ?? {})) visitorsByMonth[day.slice(0, 7)] = (visitorsByMonth[day.slice(0, 7)] || 0) + n;
  return Array.from({ length: months }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth() - months + 1 + i, 1);
    const key = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    return { key, count: byMonth[key] || 0, visitors: visitorsByMonth[key] || 0, label: fmt(d, { month: 'long', year: 'numeric' }), axis: fmt(d, { month: 'short', year: '2-digit' }) };
  });
}

// The chosen range is remembered in this browser.
const RANGE_KEY = 'mre:clicks-range';
function savedRange() {
  try {
    const saved = localStorage.getItem(RANGE_KEY);
    return RANGES.some(([id]) => id === saved) ? saved : '30d';
  } catch {
    return '30d';
  }
}

const plural = (n, word) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
const barSummary = (b) => [plural(b.count, 'click'), b.visitors !== undefined && plural(b.visitors, 'visitor')].filter(Boolean).join(' · ');

export default function ClicksChart({ stats, className }) {
  const [range, setRangeState] = useState(savedRange);
  const setRange = (next) => {
    setRangeState(next);
    setActive(null);
    try {
      localStorage.setItem(RANGE_KEY, next);
    } catch {
      // Private mode etc.: just not remembered.
    }
  };
  // The tapped bar (touch screens have no hover), shown in the header line.
  const [active, setActive] = useState(null);
  const bars = buckets(range, stats);
  const activeBar = bars.find((b) => b.key === active);
  const max = Math.max(1, ...bars.map((b) => b.count));
  const total = bars.reduce((n, b) => n + b.count, 0);
  const [, , rangeLabel] = RANGES.find(([id]) => id === range);

  return (
    <Card variant="secondary" className={className}>
      <Card.Header className="flex-row flex-wrap items-center justify-between gap-2">
        <div>
          <Card.Title className="text-sm">Clicks</Card.Title>
          <Card.Description className="text-xs">
            {activeBar ? `${activeBar.label} · ${barSummary(activeBar)}` : `${total.toLocaleString()} · ${rangeLabel.toLowerCase()}`}
          </Card.Description>
        </div>
        {/* Its own full-width row on phones, where it doesn't fit beside the title. */}
        <ToggleButtonGroup
          className="w-full sm:w-auto"
          aria-label="Time range"
          size="sm"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={new Set([range])}
          onSelectionChange={(keys) => {
            const [next] = keys;
            if (next) setRange(next);
          }}
        >
          {RANGES.map(([id, short, label]) => (
            <ToggleButton key={id} id={id} aria-label={label} className="flex-1 px-0 sm:flex-none sm:px-3">
              {short}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Card.Header>
      <Card.Content>
        <div className={`flex h-28 ${bars.length > 20 ? 'gap-0.5' : 'gap-1.5'}`} aria-label={`Clicks, ${rangeLabel}: ${total} in total`}>
          {bars.map((b) => (
            // The whole column is the hover/tap target, not just the bar.
            <Tooltip key={b.key} delay={0} closeDelay={0}>
              <Tooltip.Trigger
                className="flex h-full flex-1 items-end"
                aria-label={`${b.label}: ${barSummary(b)}`}
                onClick={() => setActive(active === b.key ? null : b.key)}
              >
                <div
                  className={`w-full rounded-sm ${b.count ? 'bg-accent' : 'bg-default'} ${active === b.key ? 'opacity-70' : ''}`}
                  style={{ height: `${Math.max(4, (b.count / max) * 100)}%` }}
                />
              </Tooltip.Trigger>
              <Tooltip.Content>
                <p className="font-medium">{b.label}</p>
                <p>{barSummary(b)}</p>
              </Tooltip.Content>
            </Tooltip>
          ))}
        </div>
        <div className="mt-2 flex justify-between text-xs text-muted">
          <span>{bars[0].axis}</span>
          <span>{range === 'today' ? bars[23].axis : range === '7d' || range === '30d' ? 'Today' : bars[bars.length - 1].axis}</span>
        </div>
      </Card.Content>
    </Card>
  );
}
