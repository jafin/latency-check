import { type KeyboardEvent, useState } from 'react';
import { type Entry, entryErrors, isBlank, maxEntries, parseDuration } from './hosts';
import { Swatch } from './Swatch';

interface Props {
  entries: Entry[];
  locked: boolean;
  duration: string;
  onChange: (entries: Entry[]) => void;
  onDurationChange: (duration: string) => void;
  onStart: (entries: Entry[], seconds: number) => void;
  onStop: () => void;
}

const input =
  'min-w-0 rounded-lg border border-edge bg-page px-3 py-2 text-sm placeholder:text-ink-2/70 disabled:opacity-60';

export function Setup({ entries, locked, duration, onChange, onDurationChange, onStart, onStop }: Props) {
  const [attempted, setAttempted] = useState(false);
  const [focusIndex, setFocusIndex] = useState<number>();
  const errors = entryErrors(entries);
  const seconds = parseDuration(duration);
  const filled = entries.filter((e) => !isBlank(e));

  const add = () => {
    setFocusIndex(entries.length);
    onChange([...entries, { label: '', host: '' }]);
  };
  const edit = (index: number, patch: Partial<Entry>) =>
    onChange(entries.map((e, i) => (i === index ? { ...e, ...patch } : e)));

  const submit = () => {
    setAttempted(true);
    if (filled.length === 0 || errors.some(Boolean) || seconds === null) return;
    setAttempted(false);
    onChange(filled);
    onStart(filled.map((e) => ({ label: e.label.trim() || e.host.trim(), host: e.host.trim() })), seconds);
  };

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (index === entries.length - 1 && entries.length < maxEntries && entries[index]?.host.trim()) add();
    else submit();
  };

  return (
    <form
      className="mt-6"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <h2 className="font-semibold">Targets</h2>
      <p className="mt-1 text-sm text-ink-2">
        Enter a host or IP address to ping it, or an https:// address to time a web request.
      </p>
      <ul className="mt-4 space-y-2">
        {entries.map((entry, i) => {
          const error = attempted || entry.host.trim() ? errors[i] : null;
          return (
            <li key={i}>
              <div className="flex items-center gap-2">
                <Swatch index={i} />
                <input
                  className={`${input} w-24`}
                  aria-label={`Label for target ${i + 1}`}
                  placeholder="Label"
                  value={entry.label}
                  disabled={locked}
                  onChange={(e) => edit(i, { label: e.target.value })}
                  onKeyDown={(e) => onKeyDown(e, i)}
                />
                <input
                  className={`${input} flex-1`}
                  aria-label={`Address for target ${i + 1}`}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? `error-${i}` : undefined}
                  placeholder="Host, IP or https://"
                  autoFocus={i === focusIndex}
                  spellCheck={false}
                  autoCapitalize="off"
                  value={entry.host}
                  disabled={locked}
                  onChange={(e) => edit(i, { host: e.target.value })}
                  onKeyDown={(e) => onKeyDown(e, i)}
                />
                <button
                  type="button"
                  className="size-9 shrink-0 cursor-pointer rounded-lg text-lg text-ink-2 hover:bg-grid disabled:cursor-default disabled:opacity-30"
                  aria-label={`Remove target ${i + 1}`}
                  disabled={locked || entries.length === 1}
                  onClick={() => {
                    setFocusIndex(undefined);
                    onChange(entries.filter((_, j) => j !== i));
                  }}
                >
                  ×
                </button>
              </div>
              {error && (
                <p id={`error-${i}`} className="mt-1 pl-4 text-sm">
                  <span aria-hidden className="text-critical">● </span>
                  {error}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {attempted && filled.length === 0 && <p role="alert" className="mt-2 text-sm">Add at least one address.</p>}
      <div className="mt-4 space-y-4">
        <button
          type="button"
          className="w-full cursor-pointer rounded-lg border border-edge px-4 py-2 text-sm hover:bg-grid disabled:cursor-default disabled:opacity-40"
          disabled={locked || entries.length >= maxEntries}
          onClick={add}
        >
          Add target
        </button>
        <label className="flex items-center gap-2 text-sm text-ink-2">
          Duration
          <input
            className={`${input} ml-auto w-20 text-right text-ink tabular-nums`}
            inputMode="numeric"
            aria-invalid={seconds === null}
            aria-describedby={seconds === null ? 'error-duration' : undefined}
            value={duration}
            disabled={locked}
            onChange={(e) => onDurationChange(e.target.value)}
          />
          seconds
        </label>
        {/* Separate keys stop the click on Stop from also submitting the form through a reused button. */}
        {locked ? (
          <button key="stop" type="button" onClick={onStop} className="w-full cursor-pointer rounded-lg border border-critical px-8 py-2 font-semibold hover:bg-grid">
            Stop
          </button>
        ) : (
          <button key="start" type="submit" className="w-full cursor-pointer rounded-lg bg-accent px-8 py-2 font-semibold text-white hover:brightness-110">
            Start
          </button>
        )}
      </div>
      {seconds === null && (
        <p id="error-duration" className="mt-2 text-sm">
          <span aria-hidden className="text-critical">● </span>
          Enter a duration from 10 to 3600 seconds.
        </p>
      )}
    </form>
  );
}
