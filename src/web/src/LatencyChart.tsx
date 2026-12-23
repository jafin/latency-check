import { useEffect, useState } from 'react';
import { Area, AreaChart, CartesianGrid, type DotItemDotProps, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatClock, formatMs, seriesColor } from './format';
import { axisTicks, axisTop, loadShowRanges, saveShowRanges, visibleRanges } from './ranges';
import type { RunData } from './run';
import { Swatch } from './Swatch';

type Mode = 'overlay' | 'stacked';

const yAxisWidth = 56;
const marginRight = 12;

export function LatencyChart({ data }: { data: RunData }) {
  const [mode, setMode] = useState<Mode>('overlay');
  const { entries, targets, rows, durationSeconds } = data;
  const stacked = mode === 'stacked';
  const [showRanges, setShowRanges] = useState(loadShowRanges);
  useEffect(() => saveShowRanges(showRanges), [showRanges]);
  const highest = rows.flat().reduce<number>((max, rtt) => Math.max(max, rtt ?? 0), 0);
  // Ranges describe one target, so they mean nothing against the stacked sum.
  const top = showRanges && !stacked ? axisTop(highest) : null;
  const points = rows.map((rtts, second) => ({
    second,
    ...Object.fromEntries(rtts.map((rtt, i) => [`s${i}`, stacked ? (rtt ?? 0) : rtt])),
  }));
  const lossLanes = entries
    .map((entry, i) => ({ entry, i, lost: rows.flatMap((rtts, second) => (rtts[i] === null ? [second] : [])) }))
    .filter(({ i, lost }) => lost.length > 0 && !targets[i]?.error);

  // A sample with a gap on both sides has no line segment, so it needs its own dot.
  const isolatedDot = (i: number) =>
    function Dot({ cx, cy, index }: DotItemDotProps) {
      const alone = rows[index]?.[i] != null && rows[index - 1]?.[i] == null && rows[index + 1]?.[i] == null;
      return alone ? <circle key={index} cx={cx} cy={cy} r={2.5} fill={seriesColor(i)} /> : <g key={index} />;
    };

  return (
    <section className="panel p-4 sm:p-6" aria-label="Latency over time">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Latency over time</h2>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {!stacked && (
            <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-2">
              <input type="checkbox" className="size-4 accent-accent" checked={showRanges} onChange={(e) => setShowRanges(e.target.checked)} />
              Performance ranges
            </label>
          )}
          <div role="group" aria-label="Chart mode" className="flex rounded-lg border border-edge p-0.5 text-sm">
            {(['overlay', 'stacked'] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={mode === option}
                onClick={() => setMode(option)}
                className="cursor-pointer rounded-md px-3 py-1 text-ink-2 aria-pressed:bg-grid aria-pressed:text-ink"
              >
                {option === 'overlay' ? 'Overlay' : 'Stacked'}
              </button>
            ))}
          </div>
        </div>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-2">
        {entries.map((entry, i) => (
          <li key={i} className="flex min-w-0 items-center gap-2">
            <Swatch index={i} />
            <span className="truncate">{entry.label}</span>
          </li>
        ))}
      </ul>
      {stacked && <p className="mt-2 text-sm text-ink-2">The height is the sum of all targets. A lost ping adds 0.</p>}
      <div className="mt-3 h-72 sm:h-96">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 300, height: 288 }}>
          <AreaChart data={points} margin={{ top: 8, right: marginRight, bottom: 0, left: 0 }}>
            <defs>
              {entries.map((_, i) => (
                <linearGradient key={i} id={`fill-${i}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={seriesColor(i)} stopOpacity={0.28} />
                  <stop offset="100%" stopColor={seriesColor(i)} stopOpacity={0.02} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid vertical={false} stroke="var(--grid)" />
            <XAxis
              dataKey="second"
              type="number"
              domain={[0, durationSeconds]}
              ticks={Array.from({ length: 6 }, (_, i) => Math.round((i * durationSeconds) / 5))}
              tickFormatter={formatClock}
              tick={{ fill: 'var(--ink-2)', fontSize: 12 }}
              stroke="var(--axis)"
              tickLine={false}
            />
            <YAxis
              width={yAxisWidth}
              domain={[0, top ?? ((max: number) => Math.max(4, Math.ceil(max * 1.1)))]}
              ticks={top === null ? undefined : axisTicks(top)}
              allowDecimals={false}
              tickFormatter={(v: number) => `${v} ms`}
              tick={{ fill: 'var(--ink-2)', fontSize: 12 }}
              axisLine={false}
              tickLine={false}
            />
            {top !== null &&
              visibleRanges(top).map((range) => {
                const y2 = Math.min(range.to, top);
                const fitsLabel = (y2 - range.from) / top > 0.07;
                return (
                  <ReferenceArea
                    key={range.from}
                    y1={range.from}
                    y2={y2}
                    fill={range.color}
                    fillOpacity={0.12}
                    zIndex={-50}
                    label={fitsLabel ? { value: range.label, position: 'insideTopRight', fill: 'var(--ink-2)', fontSize: 12 } : undefined}
                  />
                );
              })}
            <Tooltip
              isAnimationActive={false}
              cursor={{ stroke: 'var(--ink-2)', strokeWidth: 1 }}
              content={({ active, label }) => {
                const rtts = rows[Number(label)];
                if (!active || !rtts) return null;
                return (
                  <div className="panel px-3 py-2 text-sm tabular-nums">
                    <p className="text-ink-2">{formatClock(Number(label))}</p>
                    {entries.map((entry, i) => (
                      <p key={i} className="flex items-center gap-2">
                        <Swatch index={i} />
                        <strong>{targets[i]?.error ? 'unavailable' : rtts[i] === null ? 'lost' : formatMs(rtts[i] ?? null)}</strong>
                        <span className="text-ink-2">{entry.label}</span>
                      </p>
                    ))}
                  </div>
                );
              }}
            />
            {entries.map((_, i) =>
              // A target without any reply adds nothing to the sum, but its line would repaint the top of the stack.
              stacked && rows.every((rtts) => rtts[i] === null) ? null : (
              <Area
                key={`${mode}-${i}`}
                dataKey={`s${i}`}
                type="monotone"
                stackId={stacked ? 'sum' : undefined}
                stroke={seriesColor(i)}
                strokeWidth={2}
                fill={stacked ? seriesColor(i) : `url(#fill-${i})`}
                fillOpacity={stacked ? 0.4 : 1}
                connectNulls={false}
                dot={stacked ? false : isolatedDot(i)}
                activeDot={{ r: 4, fill: seriesColor(i), stroke: 'var(--surface)', strokeWidth: 2 }}
                isAnimationActive={false}
              />
              ),
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      {lossLanes.length > 0 && (
        <div className="mt-2">
          <p className="text-xs text-ink-2">Lost pings</p>
          {lossLanes.map(({ entry, i, lost }) => (
            <div key={i} style={{ paddingLeft: yAxisWidth, paddingRight: marginRight }} className="mt-1">
              <div className="relative h-2" role="img" aria-label={`${entry.label}: ${lost.length} lost pings`}>
                {lost.map((second) => (
                  <span
                    key={second}
                    className="absolute inset-y-0 min-w-0.5 rounded-sm"
                    style={{ left: `${(second / durationSeconds) * 100}%`, width: `${80 / durationSeconds}%`, background: seriesColor(i) }}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
