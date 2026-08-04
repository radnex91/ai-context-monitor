import type { HistorySnapshot } from '../../types/metrics';

export interface ChartPoint {
  label: string;
  value: number;
}

export interface ChartOptions {
  width?: number;
  height?: number;
  color?: string;
  fill?: boolean;
  max?: number;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function generateLineChart(points: ChartPoint[], options: ChartOptions = {}): string {
  const width = options.width ?? 600;
  const height = options.height ?? 160;
  const color = options.color ?? 'var(--chart-line, #58a6ff)';
  const fill = options.fill ?? true;
  const max = options.max ?? Math.max(1, ...points.map((p) => p.value));

  if (points.length < 2) {
    return `<div class="chart-empty">Pas encore de données</div>`;
  }

  const padX = 8;
  const padTop = 12;
  const padBottom = 20;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;

  const coords = points.map((p, i) => {
    const x = padX + (i / (points.length - 1)) * innerW;
    const y = padTop + innerH - (p.value / max) * innerH;
    return { x, y };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath = fill
    ? `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(padTop + innerH).toFixed(1)} L${coords[0].x.toFixed(1)},${(padTop + innerH).toFixed(1)} Z`
    : '';

  const dots = coords
    .filter((_, i) => points.length <= 60 || i % Math.ceil(points.length / 60) === 0)
    .map(
      (c, i) => `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="2.5" fill="${color}">
      <title>${escapeXml(points[Math.min(i * Math.ceil(points.length / 60), points.length - 1)]?.label ?? '')}: ${points[Math.min(i * Math.ceil(points.length / 60), points.length - 1)]?.value}</title>
    </circle>`
    )
    .join('');

  const labels = points
    .filter((_, i) => points.length <= 10 || i % Math.ceil(points.length / 8) === 0)
    .map((p, i) => {
      const idx = i * Math.ceil(points.length / 8);
      const point = coords[Math.min(idx, coords.length - 1)];
      return `<text x="${point.x.toFixed(1)}" y="${height - 6}" text-anchor="middle" class="chart-label">${escapeXml(p.label)}</text>`;
    })
    .join('');

  return `
    <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Graphique">
      ${fill ? `<path d="${areaPath}" fill="${color}" opacity="0.12"/>` : ''}
      <path d="${linePath}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      ${dots}
      ${labels}
    </svg>`;
}

export function generateSparkline(points: number[], color = 'var(--chart-line, #58a6ff)'): string {
  return generateLineChart(
    points.map((value, i) => ({ label: String(i), value })),
    { width: 120, height: 36, color, fill: true }
  );
}

export function usageBar(percentage: number): string {
  const blocks = 20;
  const filled = Math.round((percentage / 100) * blocks);
  const color =
    percentage >= 85 ? 'var(--danger)' : percentage >= 60 ? 'var(--warning)' : 'var(--success)';
  const bars: string[] = [];
  for (let i = 0; i < blocks; i += 1) {
    bars.push(
      `<span class="usage-bar-block" style="background:${i < filled ? color : 'var(--bar-empty)'}"></span>`
    );
  }
  return `<div class="usage-bar">${bars.join('')}</div>`;
}

export function historyToChartPoints(history: HistorySnapshot[]): ChartPoint[] {
  return history.map((snap) => ({
    label: new Date(snap.timestamp).toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    }),
    value: snap.percentage,
  }));
}
