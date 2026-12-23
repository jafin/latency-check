export interface Entry {
  label: string;
  host: string;
}

export const maxEntries = 8;

const storageKey = 'latency.entries';
const durationKey = 'latency.duration';
const defaults: Entry[] = [
  { label: 'Router', host: '192.168.0.6' },
  { label: 'Internet', host: '1.1.1.1' },
];

/** A web address is timed with an HTTP request. Any other address is pinged. */
export const isUrl = (host: string) => /^https?:\/\//i.test(host);

const isValidHost = (host: string) =>
  isUrl(host) ? !/\s/.test(host) && URL.canParse(host) : /^[\p{L}\p{N}._:%[\]-]+$/u.test(host);

export const isBlank = (entry: Entry) => !entry.label.trim() && !entry.host.trim();

/** One message per entry, or null. Blank entries are ignored. The server validates again. */
export function entryErrors(entries: readonly Entry[]): (string | null)[] {
  const seen = new Set<string>();
  return entries.map((entry) => {
    if (isBlank(entry)) return null;
    const host = entry.host.trim();
    if (!host) return 'Enter an address.';
    if (!isValidHost(host)) return 'Use an IP address, a DNS name, or a full https:// address.';
    const key = host.toLowerCase();
    if (seen.has(key)) return 'This address is already in the list.';
    seen.add(key);
    return null;
  });
}

export function parseEntries(json: string | null): Entry[] {
  try {
    const value: unknown = JSON.parse(json ?? '');
    const isEntry = (e: unknown): e is Entry =>
      typeof (e as Entry | null)?.label === 'string' && typeof (e as Entry).host === 'string';
    if (Array.isArray(value) && value.length > 0 && value.length <= maxEntries && value.every(isEntry)) return value;
  } catch {
    // Nothing saved yet, or the saved text is damaged.
  }
  return defaults;
}

/** Seconds, or null when the text is not a whole number from 10 to 3600. The server validates again. */
export function parseDuration(text: string): number | null {
  const seconds = /^\d+$/.test(text.trim()) ? Number(text) : NaN;
  return seconds >= 10 && seconds <= 3600 ? seconds : null;
}

export const loadDuration = () => String(parseDuration(localStorage.getItem(durationKey) ?? '') ?? 300);
export const saveDuration = (text: string) => localStorage.setItem(durationKey, text);

export const loadEntries = () => parseEntries(localStorage.getItem(storageKey));
export const saveEntries = (entries: Entry[]) => localStorage.setItem(storageKey, JSON.stringify(entries));
