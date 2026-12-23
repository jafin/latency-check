import type { Entry } from './hosts';
import { defaultRanges, limitText, rangeOf } from './ranges';
import type { Target } from './run';
import type { Stats } from './stats';
import { useStoredFlag } from './useStoredFlag';
import { WorldMap } from './WorldMap';

interface Props {
  entries: Entry[];
  targets: Target[];
  stats: Stats[];
}

export function Quality({ entries, targets, stats }: Props) {
  const [showMap, setShowMap] = useStoredFlag('latency.showMap');
  const rated = stats.flatMap((s) => (s.median === null ? [] : rangeOf(s.median)));
  const split = defaultRanges.map((range) => ({ range, count: rated.filter((r) => r === range).length }));

  return (
    <section className="panel p-4 sm:p-6" aria-label="World map and quality">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">World map</h2>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-2">
          <input type="checkbox" className="size-4 accent-accent" checked={showMap} onChange={(e) => setShowMap(e.target.checked)} />
          Show map
        </label>
      </div>
      {showMap && (
        <div className="mt-1">
          <WorldMap entries={entries} targets={targets} stats={stats} />
        </div>
      )}
      <h3 className="mt-5 text-sm text-ink-2">Quality split</h3>
      <div className="mt-2 flex h-3 gap-0.5 overflow-hidden rounded bg-grid" aria-hidden>
        {split.map(({ range, count }) => count > 0 && <div key={range.from} style={{ flexGrow: count, background: range.color }} />)}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {split.map(({ range, count }) => (
          <li key={range.from} className="flex items-center gap-2">
            <span className="size-2.5 rounded-full" style={{ background: range.color }} aria-hidden />
            {range.label} <strong>{count}</strong> <span className="text-ink-2">{limitText(range)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
