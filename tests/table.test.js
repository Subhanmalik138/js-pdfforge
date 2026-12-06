import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Document } from '../src/document.js';
import { drawTable } from '../src/table.js';
import { validatePdf } from '../src/check.js';
import { extractPdfText, countOccurrences } from './helpers.js';

function tmpPdf() {
  return join(mkdtempSync(join(tmpdir(), 'pdfforge-')), 'out.pdf');
}

const HEADERS = ['Region', 'Q1', 'Q2', 'Notes'];
const ROWS = Array.from({ length: 60 }, (_, i) => [
  `Region ${i % 5}`,
  String(1000 + i * 7),
  String(1200 + i * 3),
  'A note long enough to wrap onto a second line',
]);

describe('drawTable', () => {
  it('splits across pages and repeats the header on each page', () => {
    const doc = new Document();
    drawTable(doc, { headers: HEADERS, rows: ROWS });
    const path = tmpPdf();
    const { pages } = doc.save(path);
    assert.ok(pages > 1, `expected the table to span pages, got ${pages}`);
    assert.equal(validatePdf(readFileSync(path)).valid, true);
    const text = extractPdfText(readFileSync(path));
    // The header row is drawn once per page.
    assert.ok(countOccurrences(text, '(Region)') >= pages, 'header must repeat per page');
    assert.ok(text.includes('Region 3'));
  });

  it('fits a small table on one page', () => {
    const doc = new Document();
    drawTable(doc, { headers: ['A', 'B'], rows: [['1', '2']] });
    assert.equal(doc.save(tmpPdf()).pages, 1);
  });

  it('honours fractional column widths', () => {
    const doc = new Document();
    drawTable(doc, {
      headers: ['Wide', 'Narrow'],
      columnWidths: [0.8, 0.2],
      rows: [['x'.repeat(80), 'y']],
    });
    const path = tmpPdf();
    doc.save(path);
    assert.equal(validatePdf(readFileSync(path)).valid, true);
  });

  it('throws when a row has the wrong cell count', () => {
    const doc = new Document();
    assert.throws(
      () => drawTable(doc, { headers: ['A', 'B'], rows: [['only-one']] }),
      /expected 2/,
    );
  });

  it('throws when headers are missing', () => {
    const doc = new Document();
    assert.throws(() => drawTable(doc, { headers: [], rows: [] }), /non-empty array/);
  });
});
