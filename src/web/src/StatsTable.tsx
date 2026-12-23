import { formatLoss, formatMs, formatRate } from './format';
import type { Entry } from './hosts';
import type { Stats } from './stats';
import { Swatch } from './Swatch';

const columns = ['Current', 'Median', 'Mean', 'Min', 'Max', 'P95', 'Jitter', 'Loss', 'Spikes/min'];

export function StatsTable({ entries, stats }: { entries: Entry[]; stats: Stats[] }) {
  return (
    <section className="panel p-4 sm:p-6">
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="All statistics">
        <table className="w-full text-right text-sm whitespace-nowrap tabular-nums">
          <caption className="mb-3 text-left text-base font-semibold">All statistics</caption>
          <thead className="text-ink-2">
            <tr>
              <th scope="col" className="py-2 text-left font-normal">Target</th>
              {columns.map((c) => (
                <th key={c} scope="col" className="py-2 pl-4 font-normal">{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {stats.map((s, i) => (
              <tr key={i} className="border-t border-grid">
                <th scope="row" className="py-2 text-left font-medium">
                  <span className="flex items-center gap-2">
                    <Swatch index={i} />
                    {entries[i]?.label}
                  </span>
                </th>
                {[
                  s.sent > 0 && s.current === null ? 'lost' : formatMs(s.current),
                  formatMs(s.median),
                  formatMs(s.mean),
                  formatMs(s.min),
                  formatMs(s.max),
                  formatMs(s.p95),
                  formatMs(s.jitter),
                  formatLoss(s.lossPct),
                  formatRate(s.spikesPerMin),
                ].map((value, column) => (
                  <td key={column} className="py-2 pl-4">{value}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
