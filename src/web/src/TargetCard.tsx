import { Area, AreaChart, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { formatLoss, formatMs, formatNumber, formatRate, seriesColor } from './format';
import { type Entry, isUrl } from './hosts';
import type { Target } from './run';
import type { Sample, Stats } from './stats';
import { Swatch } from './Swatch';

interface Props {
  index: number;
  entry: Entry;
  target: Target;
  samples: Sample[];
  stats: Stats;
}

export function TargetCard({ index, entry, target, samples, stats }: Props) {
  const color = seriesColor(index);
  const figures = [
    ['Median', formatMs(stats.median)],
    ['Mean', formatMs(stats.mean)],
    ['Min', formatMs(stats.min)],
    ['Max', formatMs(stats.max)],
    ['P95', formatMs(stats.p95)],
    ['Jitter', formatMs(stats.jitter)],
    ['Loss', formatLoss(stats.lossPct)],
    ['Spikes/min', formatRate(stats.spikesPerMin)],
  ];
  return (
    <article className="panel min-w-0 p-4">
      <header className="flex items-center gap-2">
        <Swatch index={index} />
        <h3 className="truncate font-semibold">{entry.label}</h3>
      </header>
      <p className="truncate text-sm text-ink-2">
        {target.host}
        {target.address && target.address !== target.host && ` · ${target.address}`}
      </p>
      {target.error ? (
        <p className="mt-4 text-sm">
          <span aria-hidden className="text-critical">● </span>
          Could not resolve: {target.error}
        </p>
      ) : (
        <>
          <p className="mt-3 text-5xl font-semibold tracking-tight">
            {stats.sent === 0 ? '–' : stats.current === null ? 'lost' : formatNumber(stats.current)}
            {stats.current !== null && <span className="ml-1 text-lg font-normal text-ink-2">ms</span>}
          </p>
          <div className="mt-2 h-12" aria-hidden>
            <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 240, height: 48 }}>
              <AreaChart data={samples.map((rtt, second) => ({ second, rtt }))} accessibilityLayer={false}>
                <XAxis hide dataKey="second" type="number" domain={['dataMin', 'dataMax']} />
                <YAxis hide domain={[0, (max: number) => Math.max(max, 1)]} />
                <Area dataKey="rtt" type="monotone" stroke={color} strokeWidth={2} fill={color} fillOpacity={0.1} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          {stats.lossPct === 100 && stats.sent >= 5 && (
            <p className="mt-3 text-sm">
              <span aria-hidden className="text-warning">▲ </span>
              {isUrl(target.host)
                ? 'No replies. Check the address and its certificate, and that a firewall is not blocking the connection.'
                : 'No replies. Many game servers block ICMP ping. Try another host in the same region.'}
            </p>
          )}
          <dl className="mt-3 grid grid-cols-4 gap-x-2 gap-y-3 text-sm">
            {figures.map(([name, value]) => (
              <div key={name}>
                <dt className="text-xs text-ink-2">{name}</dt>
                <dd className="font-medium">
                  {name === 'Loss' && Boolean(stats.lossPct) && <span aria-hidden className="text-warning">▲ </span>}
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </article>
  );
}
