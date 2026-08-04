export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function percent(used: number, total: number): number {
  if (total <= 0) {
    return 0;
  }
  return clamp((used / total) * 100, 0, 100);
}

export function round(value: number, decimals = 0): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function movingAverage(current: number, sample: number, window: number): number {
  if (window <= 1) {
    return sample;
  }
  return current + (sample - current) / window;
}
