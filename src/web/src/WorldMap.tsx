import { geoEquirectangular, geoPath } from 'd3-geo';
import { useEffect, useRef, useState } from 'react';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import atlas from 'world-atlas/land-110m.json';
import { formatMs } from './format';
import type { Entry } from './hosts';
import { type Box, type Dot, labelHeight, placeLabels } from './labels';
import { rangeOf } from './ranges';
import type { Target } from './run';
import type { Stats } from './stats';
import { type Place, useLocations } from './useLocations';

const topology = atlas as unknown as Topology<{ land: GeometryCollection }>;
const mapWidth = 960;
const projection = geoEquirectangular().fitWidth(mapWidth, { type: 'Sphere' });
const project = (longitude: number, latitude: number) => projection([longitude, latitude])!;
const landPath = geoPath(projection)(feature(topology, topology.objects.land)) ?? '';
// Leaves out Antarctica and the far Arctic.
const top = project(0, 81)[1];
const mapHeight = project(0, -57)[1] - top;

const font = '12px system-ui, -apple-system, "Segoe UI", sans-serif';
const measure = document.createElement('canvas').getContext('2d')!;
function textWidth(text: string) {
  measure.font = `600 ${font}`;
  return measure.measureText(text).width;
}

interface Node {
  key: string;
  place: Place;
  code: string;
  name: string;
  value: string;
  color: string;
}

function Label({ node, dot, box, highlight }: { node: Node; dot: Dot; box: Box; highlight: boolean }) {
  const baseline = box.y + 15;
  return (
    <>
      <line x1={dot.x} y1={dot.y} x2={box.x > dot.x ? box.x : box.x + box.width} y2={box.y + labelHeight / 2} stroke="var(--axis)" />
      <rect
        x={box.x} y={box.y} width={box.width} height={box.height} rx={4}
        fill="var(--surface)" fillOpacity={0.9} stroke={highlight ? node.color : 'var(--axis)'}
      />
      <text x={box.x + 8} y={baseline} fill="var(--ink-2)" fontSize={10}>{node.code}</text>
      <text x={box.x + 8 + (node.code ? textWidth(`${node.code}  `) : 0)} y={baseline} fill="var(--ink)" fontWeight={600}>{node.name}</text>
      <text x={box.x + box.width - 8} y={baseline} textAnchor="end" fill="var(--ink)" fontWeight={600}>{node.value}</text>
    </>
  );
}

interface Props {
  entries: Entry[];
  targets: Target[];
  stats: Stats[];
}

export function WorldMap({ entries, targets, stats }: Props) {
  const places = useLocations(targets);
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    observer.observe(frame.current!);
    return () => observer.disconnect();
  }, []);

  const scale = width / mapWidth;
  const height = mapHeight * scale;
  const missing: string[] = [];
  const nodes: Node[] = [];
  let reached = 0;
  let fastest: { index: number; median: number } | undefined;
  places?.targets.forEach((location, i) => {
    const name = entries[i]!.label;
    if (!location?.place) {
      missing.push(`${name} (${!location ? 'no address' : location.isPublic ? 'place unknown' : 'local address'})`);
      return;
    }
    const { median } = stats[i]!;
    if (median !== null) {
      reached++;
      if (!fastest || median < fastest.median) fastest = { index: nodes.length, median };
    }
    nodes.push({
      key: String(i),
      place: location.place,
      code: location.place.countryCode ?? '',
      name: name.length > 24 ? `${name.slice(0, 23)}…` : name,
      value: median === null ? 'no reply' : formatMs(median),
      color: median === null ? 'var(--ink-2)' : rangeOf(median).color,
    });
  });
  const total = nodes.length;
  if (places?.you) nodes.push({ key: 'you', place: places.you, code: '', name: 'YOU', value: '', color: 'var(--ink)' });

  const used = new Map<string, number>();
  const dots = nodes.map(({ place, code, name, value }) => {
    const [x, y] = project(place.longitude, place.latitude);
    const spot = `${place.latitude.toFixed(1)},${place.longitude.toFixed(1)}`;
    const shared = used.get(spot) ?? 0;
    used.set(spot, shared + 1);
    return { x: x * scale + shared * 10, y: (y - top) * scale, labelWidth: textWidth([code, name, value].filter(Boolean).join('  ')) + 16 };
  });
  // A narrow map has no room for labels, so the targets are listed below it.
  const boxes = width >= 600 ? placeLabels(dots, width, height) : undefined;
  const you = places?.you ? dots.at(-1) : undefined;

  return (
    <div>
      <p className="text-sm text-ink-2">
        {!places
          ? 'Finding locations…'
          : total === 0
            ? 'No targets to show on the map.'
            : `${reached}/${total} reached${fastest ? ` · fastest ${nodes[fastest.index]!.name} ${formatMs(fastest.median)}` : ''}`}
      </p>
      <div ref={frame} className="mt-3">
        {width > 0 && <svg width={width} height={height} role="group" aria-label="World map of targets" style={{ font }}>
          <defs>
            <pattern id="map-dots" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform={`scale(${Math.max(1, 0.6 / scale)})`}>
              <circle cx="3.5" cy="3.5" r="1.3" fill="var(--axis)" />
            </pattern>
          </defs>
          <path d={landPath} transform={`scale(${scale}) translate(0 ${-top})`} fill="url(#map-dots)" />
          {you && dots.slice(0, total).map((dot, i) => (
            <line key={nodes[i]!.key} x1={you.x} y1={you.y} x2={dot.x} y2={dot.y} stroke={nodes[i]!.color} strokeOpacity={0.3} />
          ))}
          {nodes.map((node, i) => {
            const dot = dots[i]!;
            const isFastest = fastest?.index === i;
            return (
              <g key={node.key}>
                <title>{[node.name, node.place.city, node.place.country, node.value].filter(Boolean).join(', ')}</title>
                {isFastest && <circle cx={dot.x} cy={dot.y} r={9} fill={node.color} fillOpacity={0.3} />}
                <circle cx={dot.x} cy={dot.y} r={4} fill={node.color} />
                {boxes && <Label node={node} dot={dot} box={boxes[i]!} highlight={isFastest} />}
              </g>
            );
          })}
        </svg>}
      </div>
      {!boxes && (
        <ul className="mt-3 space-y-1 text-sm">
          {nodes.map((node) => (
            <li key={node.key} className="flex items-center gap-2">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: node.color }} aria-hidden />
              <span className="truncate">{node.name}</span>
              <span className="text-xs text-ink-2">{node.code}</span>
              <strong className="ml-auto whitespace-nowrap">{node.value}</strong>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-ink-2">
        {missing.length > 0 && `Not on the map: ${missing.join(', ')}. `}
        Places are approximate. They come from ipwho.is, which receives the public IP addresses.
      </p>
    </div>
  );
}
