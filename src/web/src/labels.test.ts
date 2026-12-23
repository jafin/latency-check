import { describe, expect, it } from 'vitest';
import { type Box, type Dot, placeLabels } from './labels';

const covers = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const dot = (x: number, y: number): Dot => ({ x, y, labelWidth: 110 });

describe('map labels', () => {
  it('sit to the right of a dot, or to the left near the right edge', () => {
    expect(placeLabels([dot(100, 100)], 900, 340)[0]!.x).toBe(110);
    expect(placeLabels([dot(880, 100)], 900, 340)[0]!.x).toBe(760);
  });

  it.each([900, 600])('do not cover each other or a dot when eight targets share a corner of a %i px map', (width) => {
    const height = width * 0.38;
    const dots = Array.from({ length: 8 }, (_, i) => dot(width * 0.9 + (i % 3) * 8, height * 0.75 + i * 3));
    const boxes = placeLabels(dots, width, height);
    boxes.forEach((box, i) => {
      expect(box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= height).toBe(true);
      expect(boxes.slice(i + 1).some((other) => covers(box, other))).toBe(false);
      expect(dots.some((d) => covers(box, { x: d.x - 5, y: d.y - 5, width: 10, height: 10 }))).toBe(false);
    });
  });
});
