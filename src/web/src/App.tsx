import { useEffect, useState } from 'react';
import { formatClock } from './format';
import { loadDuration, loadEntries, parseDuration, saveDuration, saveEntries } from './hosts';
import { LatencyChart } from './LatencyChart';
import { Quality } from './Quality';
import { type RunState, useRun } from './run';
import { Setup } from './Setup';
import { StatsTable } from './StatsTable';
import { summarize } from './stats';
import { TargetCard } from './TargetCard';

function statusText(state: RunState) {
  switch (state.status) {
    case 'idle':
      return 'Ready';
    case 'connecting':
      return 'Resolving hosts…';
    case 'running':
      return 'Measuring';
    case 'finished':
      switch (state.outcome.reason) {
        case 'completed':
          return 'Completed';
        case 'stopped':
          return 'Stopped';
        case 'failed':
          return `Failed. ${state.outcome.message}`;
      }
  }
}

export function App() {
  const { state, start, stop } = useRun();
  const [entries, setEntries] = useState(loadEntries);
  useEffect(() => saveEntries(entries), [entries]);
  const [duration, setDuration] = useState(loadDuration);
  useEffect(() => saveDuration(duration), [duration]);
  const seconds = parseDuration(duration);

  const data = state.status === 'running' || state.status === 'finished' ? state.data : null;
  const samples = data?.entries.map((_, i) => data.rows.map((rtts) => rtts[i] ?? null)) ?? [];
  // An unresolved target was never pinged, so it has no figures, not 100% loss.
  const stats = samples.map((s, i) => summarize(data?.targets[i]?.error ? [] : s));

  return (
    <div className="lg:flex">
      <aside className="border-b border-edge bg-surface p-4 lg:sticky lg:top-0 lg:h-dvh lg:w-88 lg:shrink-0 lg:overflow-y-auto lg:border-r lg:border-b-0">
        <h1 className="text-2xl font-semibold tracking-tight">Latency</h1>
        <Setup
          entries={entries}
          locked={state.status === 'connecting' || state.status === 'running'}
          duration={duration}
          onChange={setEntries}
          onDurationChange={setDuration}
          onStart={start}
          onStop={stop}
        />
      </aside>
      <main className="min-w-0 flex-1 space-y-6 p-4 sm:p-6">
        <div>
          <div className="flex flex-wrap justify-between gap-2 text-sm">
            <p role="status">{statusText(state)}</p>
            {data && (
              <p className="text-ink-2 tabular-nums">
                {formatClock(data.rows.length)} of {formatClock(data.durationSeconds)},{' '}
                {formatClock(data.durationSeconds - data.rows.length)} left
              </p>
            )}
          </div>
          <div
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-grid"
            role="progressbar"
            aria-label="Run progress"
            aria-valuemin={0}
            aria-valuemax={data?.durationSeconds ?? seconds ?? 300}
            aria-valuenow={data?.rows.length ?? 0}
          >
            <div className="h-full rounded-full bg-accent" style={{ width: `${data ? (data.rows.length / data.durationSeconds) * 100 : 0}%` }} />
          </div>
        </div>
        {data ? (
          <>
            <LatencyChart data={data} />
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {data.entries.map((entry, i) => (
                <TargetCard
                  key={i}
                  index={i}
                  entry={entry}
                  target={data.targets[i]!}
                  samples={samples[i]!}
                  stats={stats[i]!}
                />
              ))}
            </div>
            <Quality entries={data.entries} targets={data.targets} stats={stats} />
            <StatsTable entries={data.entries} stats={stats} />
          </>
        ) : (
          <p className="panel px-6 py-16 text-center text-ink-2">Press Start to measure latency{seconds && ` for ${formatClock(seconds)}`}.</p>
        )}
      </main>
    </div>
  );
}
