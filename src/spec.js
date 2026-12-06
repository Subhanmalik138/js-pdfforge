// JSON report spec: describe a whole report as data and let PdfForge build
// the document. Tables can take inline rows or load rows from a CSV/JSON
// file next to the spec.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Document } from './document.js';
import { drawTable } from './table.js';
import { drawBarChart, drawLineChart } from './charts.js';
import { measureText } from './fonts.js';

function fail(message) {
  throw new Error(`spec error: ${message}`);
}

function loadTableData(table, baseDir) {
  if (Array.isArray(table.rows)) return { headers: table.headers, rows: table.rows };
  if (typeof table.data === 'string') {
    const path = join(baseDir, table.data);
    let raw;
    try {
      raw = readFileSync(path, 'utf8');
    } catch {
      fail(`table data file not found: ${table.data}`);
    }
    if (table.data.endsWith('.json')) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === 'object') {
        const headers = table.headers ?? Object.keys(parsed[0]);
        const rows = parsed.map((obj) => headers.map((h) => obj[h] ?? ''));
        return { headers, rows };
      }
      if (Array.isArray(parsed)) return { headers: table.headers ?? [], rows: parsed };
      fail(`table data in ${table.data} must be an array`);
    }
    if (table.data.endsWith('.csv')) {
      const lines = raw.split(/\r?\n/).filter((l) => l.trim() !== '');
      if (lines.length === 0) fail(`table data in ${table.data} is empty`);
      const parseRow = (line) =>
        line.split(',').map((cell) => {
          const c = cell.trim();
          return c.startsWith('"') && c.endsWith('"') ? c.slice(1, -1).replace(/""/g, '"') : c;
        });
      const headers = table.headers ?? parseRow(lines[0]);
      const rows = (table.headers ? lines : lines.slice(1)).map(parseRow);
      return { headers, rows };
    }
    fail(`unsupported table data file: ${table.data} (use .csv or .json)`);
  }
  fail('table needs "rows" or a "data" file');
}

function applySection(doc, section, baseDir) {
  if (section.heading !== undefined) {
    doc.heading(section.heading, section.level ?? 1);
  } else if (section.paragraph !== undefined) {
    doc.paragraph(section.paragraph, {
      align: section.align ?? 'left',
      spaceBefore: section.spaceBefore ?? 0,
      spaceAfter: section.spaceAfter ?? 6,
    });
  } else if (section.rule) {
    doc.rule();
  } else if (section.pageBreak) {
    doc.pageBreak();
  } else if (section.spacer !== undefined) {
    doc.spacer(section.spacer);
  } else if (section.table) {
    const { headers, rows } = loadTableData(section.table, baseDir);
    if (!headers) fail('table needs "headers" (or a JSON object array / CSV header row)');
    drawTable(doc, { ...section.table, headers, rows });
  } else if (section.barChart) {
    drawBarChart(doc, section.barChart);
  } else if (section.lineChart) {
    drawLineChart(doc, section.lineChart);
  } else if (section.image) {
    const src = typeof section.image === 'string' ? section.image : section.image.src;
    const opts = typeof section.image === 'string' ? {} : section.image;
    doc.image(join(baseDir, src), opts);
  } else {
    fail(`unknown section: ${JSON.stringify(section)}`);
  }
}

/**
 * Build a Document from a spec object.
 * spec: { title?, author?, pageSize?, margin?, footer?: boolean|string,
 *         sections: [...] }
 * `baseDir` resolves relative image / data paths (defaults to process.cwd()).
 */
export function buildFromSpec(spec, { baseDir = process.cwd() } = {}) {
  if (!spec || typeof spec !== 'object') fail('spec must be an object');
  if (!Array.isArray(spec.sections)) fail('spec.sections must be an array');

  const options = {};
  if (spec.pageSize) options.pageSize = spec.pageSize;
  if (spec.margin !== undefined) options.margin = spec.margin;
  if (spec.footer) {
    options.footer = (canvas, pageNo, total) => {
      const label = typeof spec.footer === 'string' ? spec.footer : '';
      const right = `Page ${pageNo} of ${total}`;
      canvas.text(56, canvas.height - 28, label, { size: 9, color: [0.5, 0.5, 0.5] });
      canvas.text(canvas.width - 56 - measureText(right, 'helvetica', 9), canvas.height - 28, right, {
        size: 9,
        color: [0.5, 0.5, 0.5],
      });
    };
  }
  const doc = new Document(options);

  if (spec.title) {
    doc.heading(spec.title, 1, { spaceBefore: 0 });
    if (spec.author) {
      doc.paragraph(`Prepared by ${spec.author}`, { size: 10, color: [0.45, 0.45, 0.45] });
    }
    doc.rule();
  }

  for (const section of spec.sections) applySection(doc, section, baseDir);
  return doc;
}
