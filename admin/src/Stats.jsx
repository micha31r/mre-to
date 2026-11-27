import { Card, Meter, Spinner } from '@heroui/react';
import ClicksChart from './ClicksChart.jsx';
import { ago, countryName, dateTime } from './format.js';

// Grey cards sit on the dialog's own surface, so they're flat: a shadow on
// grey-on-white looks hazy.
const FLAT = 'shadow-none';

// `stats` is loaded once by the dialog, so switching tabs doesn't refetch it.
export default function Stats({ stats, error, codes = [] }) {
  if (error) return <p className="py-8 text-center text-sm text-muted">{error}</p>;
  if (!stats) {
    return (
      <div className="grid place-items-center py-12">
        <Spinner />
      </div>
    );
  }

  const clicksToday = Object.values(stats.hourly ?? {}).reduce((n, c) => n + c, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        <Figure label="Total clicks" value={stats.total.toLocaleString()} />
        <Figure label="Visitors" value={(stats.visitors ?? 0).toLocaleString()} title="Each person counts once per day" />
        <Figure label="Today" value={clicksToday.toLocaleString()} />
        <Figure label="Last click" value={stats.lastClick ? ago(stats.lastClick, 'short') : '–'} title={stats.lastClick ? dateTime(stats.lastClick) : undefined} />
      </div>

      <ClicksChart stats={stats} className={FLAT} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* Every official code, including ones with no clicks yet. */}
        {codes.length > 0 && <Breakdown title="Share codes" counts={Object.fromEntries(codes.map((c) => [c, stats.sources[c] || 0]))} limit={30} />}
        <Breakdown title="Sources" counts={stats.sources} empty="Nothing yet" />
        <Breakdown title="Referrers" counts={stats.referrers} label={(k) => (k === 'direct' ? 'None (direct or app)' : k)} />
        <Breakdown title="Countries" counts={stats.countries} label={countryName} />
        <Breakdown title="Campaigns" counts={stats.campaigns ?? {}} empty="Add ?utm_campaign= to a link" />
        {/* Only shown once a link has been tagged with them. */}
        {Object.keys(stats.keywords ?? {}).length > 0 && <Breakdown title="Keywords" counts={stats.keywords} />}
        {Object.keys(stats.content ?? {}).length > 0 && <Breakdown title="Ad content" counts={stats.content} />}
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
