import { seriesColor } from './format';

export const Swatch = ({ index }: { index: number }) => (
  <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: seriesColor(index) }} />
);
