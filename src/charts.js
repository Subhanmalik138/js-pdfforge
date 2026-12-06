// Vector charts drawn straight into the PDF content stream — no raster
// images, so they stay crisp at any zoom. Bar chart (single series) and
// line chart (one or more series with a legend).

import { measureText } from './fonts.js';
import { fmt } from './writer.js';

const AXIS_COLOR = [0.6, 0.6, 0.6];
const GRID_COLOR = [0.88, 0.88, 0.88];
const LABEL_COLOR = [0.35, 0.35, 0.35];
const TITLE_COLOR = [0.1, 0.1, 0.1];
const SERIES_COLORS = [
  [0.16, 0.42, 0.75],
  [0.85, 0.33, 0.2],
  [0.2, 0.62, 0.35],
  [0.55, 0.35, 0.72],
  [0.9, 0.6, 0.1],
];

/** Round `max` up to a "nice" axis ceiling (1, 2, 5 or 10 x 10^n). */
export function niceCeiling(max) {
  if (max <= 0) return 1;
  const exp = Math.floor(Math.log10(max));
  const base = 10 ** exp;
  const scaled = max / base;
  const nice = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10;
  return nice * base;
}

function shortNumber(n) {
  if (Math.abs(n) >= 1e6) return `${fmt(n / 1e6)}M`;
  if (Math.abs(n) >= 1e3) return `${fmt(n / 1e3)}k`;
  return fmt(n);
}

function setup(doc, def) {
  const width = def.width ?? doc.contentWidth;
  const height = def.height ?? 200;
  const titleHeight = def.title ? 20 : 0;
  const totalHeight = titleHeight + height + (def.spaceAfter ?? 8);
  doc.spacer(def.spaceBefore ?? 8);
  doc.ensureSpace(totalHeight);
  const x0 = doc.margin.left + (doc.contentWidth - width) / 2;
  const y0 = doc.y + titleHeight;
  const canvas = doc.canvas;
  if (def.title) {
    canvas.text(x0, doc.y + 11, def.title, {
      font: 'helvetica-bold',
      size: 11,
      color: TITLE_COLOR,
    });
  }
  return { canvas, x0, y0, width, height, totalHeight };
}

function axes(canvas, x0, y0, plotW, plotH, leftPad, bottomPad, max, ticks = 4) {
  const px = x0 + leftPad;
  const py = y0;
  const pw = plotW - leftPad;
  const ph = plotH - bottomPad;
  // Gridlines + y labels (value 0 at the bottom, max at the top).
  for (let i = 0; i <= ticks; i++) {
    const value = (max * i) / ticks;
    const gy = py + ph - (ph * i) / ticks;
    canvas.line(px, gy, px + pw, gy, {
      color: i === 0 ? AXIS_COLOR : GRID_COLOR,
      width: i === 0 ? 0.75 : 0.5,
    });
    const label = shortNumber(value);
    canvas.text(px - 4 - measureText(label, 'helvetica', 8), gy + 3, label, {
      font: 'helvetica',
      size: 8,
      color: LABEL_COLOR,
    });
  }
  canvas.line(px, py, px, py + ph, { color: AXIS_COLOR, width: 0.75 });
  return { px, py, pw, ph };
}

/**
 * Bar chart. def: { title?, labels: string[], values: number[],
 *   width?, height?, color?, spaceBefore?, spaceAfter? }
 */
export function drawBarChart(doc, def) {
  const { labels, values } = def;
  if (!Array.isArray(labels) || !Array.isArray(values) || labels.length !== values.length) {
    throw new Error('drawBarChart: labels and values must be equal-length arrays');
  }
  if (values.some((v) => typeof v !== 'number' || v < 0)) {
    throw new Error('drawBarChart: values must be non-negative numbers');
  }
  const { canvas, x0, y0, width, height, totalHeight } = setup(doc, def);
  const max = niceCeiling(Math.max(...values, 0));
  const { px, py, pw, ph } = axes(canvas, x0, y0, width, height, 44, 20, max);
  const color = def.color ?? SERIES_COLORS[0];
  const slot = pw / values.length;
  const barW = Math.min(slot * 0.6, 48);
  values.forEach((value, i) => {
    const barH = (value / max) * ph;
    const bx = px + slot * i + (slot - barW) / 2;
    canvas.rect(bx, py + ph - barH, barW, barH, { fill: color });
    const label = shortNumber(value);
    canvas.text(bx + (barW - measureText(label, 'helvetica', 8)) / 2, py + ph - barH - 10, label, {
      font: 'helvetica',
      size: 8,
      color: LABEL_COLOR,
    });
    const xLabel = labels[i];
    const lx = px + slot * i + (slot - measureText(xLabel, 'helvetica', 8)) / 2;
    canvas.text(lx, py + ph + 12, xLabel, { font: 'helvetica', size: 8, color: LABEL_COLOR });
  });
  doc.y += totalHeight;
  return doc;
}

/**
 * Line chart. def: { title?, labels: string[], series: [{ label, values, color? }],
 *   width?, height?, spaceBefore?, spaceAfter? }
 */
export function drawLineChart(doc, def) {
  const { labels, series } = def;
  if (!Array.isArray(labels) || !Array.isArray(series) || series.length === 0) {
    throw new Error('drawLineChart: labels and a non-empty series array are required');
  }
  for (const s of series) {
    if (!Array.isArray(s.values) || s.values.length !== labels.length) {
      throw new Error('drawLineChart: every series needs one value per label');
    }
  }
  const { canvas, x0, y0, width, height, totalHeight } = setup(doc, def);
  const all = series.flatMap((s) => s.values);
  const max = niceCeiling(Math.max(...all, 0));
  const min = Math.min(0, ...all);
  const span = max - min || 1;
  const { px, py, pw, ph } = axes(canvas, x0, y0, width, height, 44, 20, max);
  const n = labels.length;
  const stepX = n > 1 ? pw / (n - 1) : 0;
  const yFor = (v) => py + ph - ((v - min) / span) * ph;

  // Legend, top-right inside the plot area.
  let lx = px + pw;
  for (let i = series.length - 1; i >= 0; i--) {
    const s = series[i];
    const color = s.color ?? SERIES_COLORS[i % SERIES_COLORS.length];
    const tw = measureText(s.label, 'helvetica', 8);
    lx -= tw + 16;
    canvas.rect(lx, py + 4, 10, 6, { fill: color });
    canvas.text(lx + 13, py + 10, s.label, { font: 'helvetica', size: 8, color: LABEL_COLOR });
    lx -= 8;
  }

  series.forEach((s, si) => {
    const color = s.color ?? SERIES_COLORS[si % SERIES_COLORS.length];
    const pts = s.values.map((v, i) => [px + stepX * i, yFor(v)]);
    // Polyline.
    let ops = `${fmt(color[0])} ${fmt(color[1])} ${fmt(color[2])} RG 1 w `;
    pts.forEach(([x, y], i) => {
      ops += `${fmt(x)} ${fmt(doc.pageHeight - y)} ${i === 0 ? 'm' : 'l'} `;
    });
    ops += 'S';
    canvas.raw(ops);
    // Dots.
    for (const [x, y] of pts) {
      canvas.raw(
        `${fmt(color[0])} ${fmt(color[1])} ${fmt(color[2])} rg ` +
          `${fmt(x - 2)} ${fmt(doc.pageHeight - y - 2)} 4 4 re f`,
      );
    }
  });
  labels.forEach((label, i) => {
    const lx2 = px + stepX * i - measureText(label, 'helvetica', 8) / 2;
    canvas.text(lx2, py + ph + 12, label, { font: 'helvetica', size: 8, color: LABEL_COLOR });
  });
  doc.y += totalHeight;
  return doc;
}
