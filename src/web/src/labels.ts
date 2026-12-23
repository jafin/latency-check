export interface Dot {
  x: number;
  y: number;
  labelWidth: number;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const labelHeight = 22;
const gap = 10;

const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Puts each label beside its dot, and moves it further away until it covers no other label or dot. */
export function placeLabels(dots: readonly Dot[], width: number, height: number): Box[] {
  const taken: Box[] = dots.map(({ x, y }) => ({ x: x - 5, y: y - 5, width: 10, height: 10 }));
  const steps = Array.from({ length: Math.ceil(height / 12) }, (_, i) => i * 12).flatMap((d) => (d ? [d, -d] : [0]));

  return dots.map((dot) => {
    const clamp = (value: number, max: number) => Math.max(0, Math.min(value, max));
    const left = dot.x - gap - dot.labelWidth;
    const options = steps.flatMap((dy) =>
      [dot.x + gap, left, dot.x + 2 * gap + dot.labelWidth, left - gap - dot.labelWidth].map((x) => ({
        x: clamp(x, width - dot.labelWidth),
        y: clamp(dot.y - labelHeight / 2 + dy, height - labelHeight),
        width: dot.labelWidth,
        height: labelHeight,
      })),
    );
    const box = options.find((option) => !taken.some((t) => overlap(option, t))) ?? options[0]!;
    taken.push(box);
    return box;
  });
}
