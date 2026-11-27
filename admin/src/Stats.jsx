import { Card, Meter, Spinner, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import { useState } from 'react';
import ClicksChart from './ClicksChart.jsx';
import { ago, countryName, dateTime } from './format.js';

// Grey cards sit on the dialog's own surface, so they're flat: a shadow on
// grey-on-white looks hazy.
const FLAT = 'shadow-none';

// Clicks or visitors (each person once per link per day): every figure,
// the chart and the breakdowns follow this. Remembered in this browser.
const UNIT_KEY = 'mre:stats-unit';
function savedUnit() {
  try {
    return localStorage.getItem(UNIT_KEY) === 'visitors' ? 'visitors' : 'clicks';
  } catch {
    return 'clicks';
  }
}

// `stats` is loaded once by the dialog, so switching tabs doesn't refetch it.
export default function Stats({ stats, error, codes = [] }) {
  const [unit, setUnitState] = useState(savedUnit);
  const setUnit = (next) => {
    setUnitState(next);
    try {
      localStorage.setItem(UNIT_KEY, next);
    } catch {
      // Private mode etc.: just not remembered.
    }
  };

  if (error) return <p className="py-8 text-center text-sm text-muted">{error}</p>;
  if (!stats) {
    return (
      <div className="grid place-items-center py-12">
        <Spinner />
      </div>
    );
  }

  const data = unit === 'visitors' ? stats.visitorsBy : stats;
  const word = unit === 'visitors' ? 'visitors' : 'clicks';
  const today = Object.values(data.hourly ?? {}).reduce((n, c) => n + c, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-muted">{unit === 'visitors' ? 'Each person counts once per link per day.' : 'Every click counts.'}</span>
        <ToggleButtonGroup
          aria-label="Count"
          size="sm"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={new Set([unit])}
          onSelectionChange={(keys) => {
            const [next] = keys;
            if (next) setUnit(next);
          }}
        >
          <ToggleButton id="clicks">Clicks</ToggleButton>
          <ToggleButton id="visitors">Visitors</ToggleButton>
        </ToggleButtonGroup>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Figure label={`Total ${word}`} value={data.total.toLocaleString()} />
        <Figure label="Today" value={today.toLocaleString()} />
        <Figure label="Last click" value={stats.lastClick ? ago(stats.lastClick, 'short') : '–'} title={stats.lastClick ? dateTime(stats.lastClick) : undefined} />
      </div>

      <ClicksChart data={data} unit={unit === 'visitors' ? 'visitor' : 'click'} className={FLAT} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* Every official code, including ones with none yet. */}
        {codes.length > 0 && <Breakdown title="Share codes" counts={Object.fromEntries(codes.map((c) => [c, data.sources[c] || 0]))} limit={30} />}
        <Breakdown title="Sources" counts={data.sources} empty="Nothing yet" />
        <Breakdown title="Referrers" counts={data.referrers} label={(k) => (k === 'direct' ? 'None (direct or app)' : k)} />
        <Breakdown title="Countries" counts={data.countries} label={countryName} />
        <Breakdown title="Campaigns" counts={data.campaigns ?? {}} empty="Add ?utm_campaign= to a link" />
        {/* Only shown once a link has been tagged with them. */}
        {Object.keys(data.keywords ?? {}).length > 0 && <Breakdown title="Keywords" counts={data.keywords} />}
        {Object.keys(data.content ?? {}).length > 0 && <Breakdown title="Ad content" counts={data.content} />}
      </div>
    </div>
  );
}

function Figure({ label, value, title }) {
  return (
    <Card variant="secondary" className={`${FLAT} max-sm:p-3`} title={title}>
      <Card.Header>
        <Card.Description className="truncate max-sm:text-xs">{label}</Card.Description>
        <Card.Title className="truncate text-base leading-normal tabular-nums sm:text-lg">{value}</Card.Title>
      </Card.Header>
    </Card>
  );
}

function Breakdown({ title, counts, label = (k) => k, empty = 'Nothing yet', limit = 6 }) {
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, limit);
  const max = Math.max(1, entries[0]?.[1] ?? 0);
  return (
    <Card variant="secondary" className={FLAT}>
      <Card.Header>
        <Card.Title className="text-sm">{title}</Card.Title>
      </Card.Header>
      <Card.Content className="flex flex-col gap-3">
        {entries.length === 0 && <span className="text-sm text-muted">{empty}</span>}
        {entries.map(([key, count]) => (
          <div key={key} className="flex flex-col gap-1">
            <div className="flex justify-between gap-2 text-sm">
              <span className="truncate">{label(key)}</span>
              <span className="tabular-nums text-muted">{count.toLocaleString()}</span>
            </div>
            <Meter aria-label={label(key)} value={count} maxValue={max} size="sm">
              <Meter.Track>
                <Meter.Fill />
              </Meter.Track>
            </Meter>
          </div>
        ))}
      </Card.Content>
    </Card>
  );
}
