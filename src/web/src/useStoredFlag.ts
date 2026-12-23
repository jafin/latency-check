import { useEffect, useState } from 'react';

/** A setting that is on until the user turns it off, and that the browser remembers. */
export function useStoredFlag(key: string) {
  const [on, setOn] = useState(() => localStorage.getItem(key) !== 'false');
  useEffect(() => localStorage.setItem(key, String(on)), [key, on]);
  return [on, setOn] as const;
}
