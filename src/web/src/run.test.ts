import { afterEach, describe, expect, it, vi } from 'vitest';
import { entryErrors, parseDuration, parseEntries } from './hosts';
import { type Action, reducer, type RunState, streamRun } from './run';

const entries = [{ label: 'Router', host: '192.168.0.6' }];
const start = 'event: start\ndata: {"durationSeconds":2,"targets":[{"host":"192.168.0.6","address":"192.168.0.6","error":null}]}\n\n';
const row = 'event: row\ndata: {"second":0,"rtts":[0]}\n\n';
const done = 'event: done\ndata: {}\n\n';

function serve(status: number, ...chunks: string[]) {
  const body = new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
      controller.close();
    },
  });
  vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status })));
}

async function play() {
  let state: RunState = reducer({ status: 'idle' }, { type: 'begin', entries });
  const dispatch = (action: Action) => void (state = reducer(state, action));
  await streamRun(['192.168.0.6'], 2, new AbortController().signal, dispatch);
  return state;
}

afterEach(() => vi.unstubAllGlobals());

describe('a run', () => {
  it('completes from a stream split at arbitrary points', async () => {
    const all = start + row + done;
    serve(200, all.slice(0, 9), all.slice(9, 140), all.slice(140));
    expect(await play()).toMatchObject({ status: 'finished', outcome: { reason: 'completed' }, data: { rows: [[0]] } });
  });

  it('fails and keeps its data when the stream ends early', async () => {
    serve(200, start, row);
    expect(await play()).toMatchObject({ status: 'finished', outcome: { reason: 'failed' }, data: { rows: [[0]] } });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('shows the reason the server gives for a bad request', async () => {
    serve(400, '{"detail":"Each host can appear only once."}');
    expect(await play()).toMatchObject({ outcome: { reason: 'failed', message: 'Each host can appear only once.' } });
  });

  it('ignores events that arrive after stop', () => {
    const stopped = reducer({ status: 'connecting', entries }, { type: 'stop' });
    expect(reducer(stopped, { type: 'server', event: { type: 'done' } })).toBe(stopped);
  });
});

describe('the duration', () => {
  it('accepts whole seconds from 10 to 3600 only', () => {
    expect(['10', '3600', ' 300 '].map(parseDuration)).toEqual([10, 3600, 300]);
    expect(['', '9', '3601', '30.5', '-60', '1e2', 'abc'].map(parseDuration)).toEqual(Array(7).fill(null));
  });

  it('is sent with the hosts', async () => {
    serve(200, start, done);
    await play();
    expect(fetch).toHaveBeenCalledWith('/api/latency?host=192.168.0.6&seconds=2', expect.anything());
  });
});

describe('the host list', () => {
  it('accepts web addresses, with a port and path', () => {
    const hosts = ['example.com', 'https://example.com', 'HTTP://192.168.0.6:8080/health?x=1'];
    expect(entryErrors(hosts.map((host) => ({ label: '', host })))).toEqual([null, null, null]);
  });

  it('rejects incomplete web addresses and other schemes', () => {
    const hosts = ['https://', 'https://bad host', 'ftp://x', 'example.com/path'];
    expect(entryErrors(hosts.map((host) => ({ label: '', host }))).every((e) => e !== null)).toBe(true);
  });

  it('rejects duplicates without regard to case, and a label without an address', () => {
    const errors = entryErrors(['a.example', 'A.Example', ''].map((host) => ({ label: 'x', host })));
    expect(errors.map((e) => e !== null)).toEqual([false, true, true]);
  });

  it('falls back to the defaults when the saved list is damaged', () => {
    expect(parseEntries('{oops').map((e) => e.host)).toEqual(['192.168.0.6', '1.1.1.1']);
  });
});
