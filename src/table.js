// Table layout: column widths, wrapped cells, a header row that repeats
// after every page break, zebra striping and grid lines.

import { measureText, wrapText } from './fonts.js';
import { parseColor } from './document.js';

function computeWidths(contentWidth, spec, cols) {
  if (Array.isArray(spec) && spec.length === cols) {
    // Fractions of the content width (e.g. [0.5, 0.3, 0.2]) or absolute points.
    const total = spec.reduce((a, b) => a + b, 0);
    if (total <= 1.01) return spec.map((f) => (f / total) * contentWidth);
    const scale = contentWidth / total;
    return spec.map((w) => w * scale);
  }
  return new Array(cols).fill(contentWidth / cols);
}

/**
 * Draw a table into the document flow.
 *
 * def: {
 *   headers: string[], rows: (string|number)[][],
 *   columnWidths?: number[] (fractions summing to 1, or points),
 *   font?, headerFont?, fontSize?, headerSize?,
 *   align?: ('left'|'center'|'right')[] (per column),
 *   zebra?: boolean, headerFill?, headerColor?, gridColor?,
 *   cellPadding?, spaceBefore?, spaceAfter?
 * }
 */
export function drawTable(doc, def) {
  const { headers, rows } = def;
  if (!Array.isArray(headers) || headers.length === 0) {
    throw new Error('drawTable: headers must be a non-empty array');
  }
  const cols = headers.length;
  for (const row of rows || []) {
    if (row.length !== cols) {
      throw new Error(`drawTable: row has ${row.length} cells, expected ${cols}`);
    }
  }

  const fontSize = def.fontSize ?? 10;
  const headerSize = def.headerSize ?? fontSize;
  const font = def.font ?? 'helvetica';
  const headerFont = def.headerFont ?? 'helvetica-bold';
  const pad = def.cellPadding ?? 6;
  const lineHeight = 1.3;
  const aligns = def.align ?? new Array(cols).fill('left');
  const zebra = def.zebra ?? true;
  const headerFill = def.headerFill ?? '#e8e8e8';
  const headerColor = def.headerColor ?? [0.1, 0.1, 0.1];
  const gridColor = def.gridColor ?? [0.75, 0.75, 0.75];
  const textColor = def.textColor ?? [0.12, 0.12, 0.12];

  const widths = computeWidths(doc.contentWidth, def.columnWidths, cols);
  const x0 = doc.margin.left;
  const totalWidth = widths.reduce((a, b) => a + b, 0);

  const wrapCell = (value, col, size, cellFont) =>
    wrapText(String(value ?? ''), cellFont, size, widths[col] - pad * 2);

  const headerLines = headers.map((h, c) => wrapCell(h, c, headerSize, headerFont));
  const headerHeight =
    Math.max(...headerLines.map((l) => l.length)) * headerSize * lineHeight + pad * 2;

  const drawHeader = () => {
    const canvas = doc.canvas;
    canvas.rect(x0, doc.y, totalWidth, headerHeight, { fill: parseColor(headerFill) });
    let x = x0;
    for (let c = 0; c < cols; c++) {
      const lines = headerLines[c];
      lines.forEach((line, i) => {
        const y = doc.y + pad + headerSize * 0.85 + i * headerSize * lineHeight;
        drawCellText(canvas, line, x, y, widths[c], pad, aligns[c], headerFont, headerSize, headerColor);
      });
      if (c > 0) canvas.line(x, doc.y, x, doc.y + headerHeight, { color: gridColor, width: 0.5 });
      x += widths[c];
    }
    canvas.line(x0, doc.y + headerHeight, x0 + totalWidth, doc.y + headerHeight, {
      color: gridColor,
      width: 0.75,
    });
    canvas.line(x0, doc.y, x0, doc.y + headerHeight, { color: gridColor, width: 0.75 });
    canvas.line(x0 + totalWidth, doc.y, x0 + totalWidth, doc.y + headerHeight, {
      color: gridColor,
      width: 0.75,
    });
    doc.y += headerHeight;
  };

  doc.spacer(def.spaceBefore ?? 8);
  doc.ensureSpace(headerHeight + fontSize * lineHeight + pad * 2);
  drawHeader();

  const dataRows = rows || [];
  dataRows.forEach((row, r) => {
    const cellLines = row.map((cell, c) => wrapCell(cell, c, fontSize, font));
    const rowHeight =
      Math.max(...cellLines.map((l) => l.length)) * fontSize * lineHeight + pad * 2;
    if (doc.y + rowHeight > doc.contentBottom) {
      doc.newPage();
      drawHeader();
    }
    const canvas = doc.canvas;
    if (zebra && r % 2 === 1) {
      canvas.rect(x0, doc.y, totalWidth, rowHeight, { fill: [0.96, 0.96, 0.96] });
    }
    let x = x0;
    for (let c = 0; c < cols; c++) {
      cellLines[c].forEach((line, i) => {
        const y = doc.y + pad + fontSize * 0.85 + i * fontSize * lineHeight;
        drawCellText(canvas, line, x, y, widths[c], pad, aligns[c], font, fontSize, textColor);
      });
      if (c > 0) canvas.line(x, doc.y, x, doc.y + rowHeight, { color: gridColor, width: 0.5 });
      x += widths[c];
    }
    canvas.line(x0, doc.y + rowHeight, x0 + totalWidth, doc.y + rowHeight, {
      color: gridColor,
      width: 0.5,
    });
    canvas.line(x0, doc.y, x0, doc.y + rowHeight, { color: gridColor, width: 0.5 });
    canvas.line(x0 + totalWidth, doc.y, x0 + totalWidth, doc.y + rowHeight, {
      color: gridColor,
      width: 0.5,
    });
    doc.y += rowHeight;
  });

  doc.y += def.spaceAfter ?? 8;
  return doc;
}

function drawCellText(canvas, line, x, y, colWidth, pad, align, font, size, color) {
  const w = measureText(line, font, size);
  let tx = x + pad;
  if (align === 'center') tx = x + (colWidth - w) / 2;
  else if (align === 'right') tx = x + colWidth - pad - w;
  canvas.text(tx, y, line, { font, size, color });
}
