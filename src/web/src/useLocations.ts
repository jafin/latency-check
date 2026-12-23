import { useEffect, useState } from 'react';
import type { Target } from './run';

export interface Place {
  latitude: number;
  longitude: number;
  city: string | null;
  country: string | null;
  countryCode: string | null;
}

export interface Location {
  isPublic: boolean;
  place: Place | null;
}

interface MapPlaces {
  you: Place | null;
  /** One per target, or null for a target without an address. */
  targets: (Location | null)[];
}

const unknown: Location = { isPublic: true, place: null };

async function find(targets: Target[], signal: AbortSignal): Promise<MapPlaces> {
  const addresses = targets.flatMap((t) => t.address ?? []);
  const query = new URLSearchParams(addresses.map((address) => ['address', address]));
  const response = await fetch(`/api/locations?${query}`, { signal });
  if (!response.ok) throw new Error(`Status ${response.status}`);
  const answer = (await response.json()) as { you: Place | null; targets: Location[] };
  let next = 0;
  return { you: answer.you, targets: targets.map((t) => (t.address ? (answer.targets[next++] ?? unknown) : null)) };
}

/** Undefined while the lookup runs. */
export function useLocations(targets: Target[]) {
  const [found, setFound] = useState<{ for: Target[]; places: MapPlaces }>();

  useEffect(() => {
    const controller = new AbortController();
    find(targets, controller.signal)
      .catch((): MapPlaces => ({ you: null, targets: targets.map((t) => (t.address ? unknown : null)) }))
      .then((places) => {
        if (!controller.signal.aborted) setFound({ for: targets, places });
      });
    return () => controller.abort();
  }, [targets]);

  return found?.for === targets ? found.places : undefined;
}
