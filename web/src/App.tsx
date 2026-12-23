import { useEffect, useState } from 'react';
import { formatClock } from './format';
import { loadEntries, saveEntries } from './hosts';
import { LatencyChart } from './LatencyChart';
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

  const data = state.status === 'running' || state.status === 'finished' ? state.data : null;
  const samples = data?.entries.map((_, i) => data.rows.map((rtts) => rtts[i] ?? null)) ?? [];
  // An unresolved target was never pinged, so it has no figures, not 100% loss.
  const stats = samples.map((s, i) => summarize(data?.targets[i]?.error ? [] : s));

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">Latency</h1>
        <p className="mt-1 text-ink-2">Ping several hosts at once and compare them second by second.</p>
      </header>
      <Setup
        entries={entries}
        locked={state.status === 'connecting' || state.status === 'running'}
        onChange={setEntries}
        onStart={start}
        onStop={stop}
      />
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
          aria-valuemax={data?.durationSeconds ?? 300}
          aria-valuenow={data?.rows.length ?? 0}
        >
          <div className="h-full rounded-full bg-accent" style={{ width: `${data ? (data.rows.length / data.durationSeconds) * 100 : 0}%` }} />
        </div>
      </div>
      {data ? (
        <>
          <LatencyChart data={data} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
          <StatsTable entries={data.entries} stats={stats} />
        </>
      ) : (
        <p className="panel px-6 py-16 text-center text-ink-2">Press Start to measure latency for 5 minutes.</p>
      )}
    </main>
  );
}
