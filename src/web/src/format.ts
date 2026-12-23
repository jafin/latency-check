export const seriesColor = (index: number) => `var(--series-${index + 1})`;

export const formatNumber = (value: number) => String(Math.round(value * 10) / 10);

export const formatMs = (value: number | null) => (value === null ? '–' : `${formatNumber(value)} ms`);

export const formatRate = (value: number | null) => (value === null ? '–' : formatNumber(value));

export const formatLoss = (value: number | null) => (value === null ? '–' : `${formatNumber(value)}%`);

export const formatClock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
