import { useEffect, useReducer, useRef } from 'react';
import type { Entry } from './hosts';
import type { Sample } from './stats';

export interface Target {
  host: string;
  address: string | null;
  error: string | null;
}

export type ServerEvent =
  | { type: 'start'; durationSeconds: number; targets: Target[] }
  | { type: 'row'; second: number; rtts: Sample[] }
  | { type: 'done' };

export interface RunData {
  entries: Entry[];
  durationSeconds: number;
  targets: Target[];
  /** Indexed by second, then by entry. */
  rows: Sample[][];
}

export type Outcome = { reason: 'completed' } | { reason: 'stopped' } | { reason: 'failed'; message: string };

export type RunState =
  | { status: 'idle' }
  | { status: 'connecting'; entries: Entry[] }
  | { status: 'running'; data: RunData }
  | { status: 'finished'; outcome: Outcome; data: RunData | null };

export type Action =
  | { type: 'begin'; entries: Entry[] }
  | { type: 'server'; event: ServerEvent }
  | { type: 'stop' }
  | { type: 'fail'; message: string };

export function reducer(state: RunState, action: Action): RunState {
  if (action.type === 'begin') return { status: 'connecting', entries: action.entries };
  if (state.status !== 'connecting' && state.status !== 'running') return state;

  const data = state.status === 'running' ? state.data : null;
  if (action.type === 'stop') return { status: 'finished', outcome: { reason: 'stopped' }, data };
  if (action.type === 'fail')
    return { status: 'finished', outcome: { reason: 'failed', message: action.message }, data };

  const { event } = action;
  if (state.status === 'connecting') {
    if (event.type !== 'start') return state;
    const { durationSeconds, targets } = event;
    return { status: 'running', data: { entries: state.entries, durationSeconds, targets, rows: [] } };
  }
  if (event.type === 'row')
    return { status: 'running', data: { ...state.data, rows: [...state.data.rows, event.rtts] } };
  if (event.type === 'done') return { status: 'finished', outcome: { reason: 'completed' }, data };
  return state;
}

function parseFrame(frame: string): ServerEvent | null {
  let type = '';
  const data: string[] = [];
  for (const line of frame.split('\n')) {
    if (line.startsWith('event: ')) type = line.slice(7);
    else if (line.startsWith('data: ')) data.push(line.slice(6));
  }
  if (type !== 'start' && type !== 'row' && type !== 'done') return null;
  return { type, ...JSON.parse(data.join('\n')) } as ServerEvent;
}

async function* readEvents(body: NonNullable<Response['body']>) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    const frames = (buffer + value).split('\n\n');
    buffer = frames.pop() ?? '';
    for (const frame of frames) {
      const event = parseFrame(frame);
      if (event) yield event;
    }
  }
}

/** Runs one request to its end. It never retries, because a new request is a new run. */
export async function streamRun(hosts: string[], seconds: number, signal: AbortSignal, dispatch: (action: Action) => void) {
  try {
    const query = new URLSearchParams([...hosts.map((host) => ['host', host]), ['seconds', String(seconds)]]);
    const response = await fetch(`/api/latency?${query}`, { signal });
    if (!response.ok || !response.body) {
      const problem = (await response.json().catch(() => null)) as { detail?: string } | null;
      throw new Error(problem?.detail ?? `The server answered with status ${response.status}.`);
    }
    for await (const event of readEvents(response.body)) {
      if (signal.aborted) return;
      dispatch({ type: 'server', event });
      if (event.type === 'done') return;
    }
    throw new Error('The connection closed before the run finished.');
  } catch (error) {
    if (signal.aborted) return;
    // fetch and the stream reader report network failures as TypeError.
    const message = error instanceof TypeError ? 'Lost the connection to the latency server.' : String((error as Error).message);
    dispatch({ type: 'fail', message });
  }
}

export function useRun() {
  const [state, dispatch] = useReducer(reducer, { status: 'idle' });
  const controller = useRef<AbortController>(null);
  useEffect(() => () => controller.current?.abort(), []);

  return {
    state,
    start(entries: Entry[], seconds: number) {
      controller.current?.abort();
      controller.current = new AbortController();
      dispatch({ type: 'begin', entries });
      void streamRun(entries.map((e) => e.host), seconds, controller.current.signal, dispatch);
    },
    stop() {
      controller.current?.abort();
      dispatch({ type: 'stop' });
    },
  };
}
