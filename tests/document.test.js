import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Document, PAGE_SIZES } from '../src/document.js';
import { validatePdf } from '../src/check.js';
import { extractPdfText } from './helpers.js';

function tmpPdf() {
  return join(mkdtempSync(join(tmpdir(), 'pdfforge-')), 'out.pdf');
}

describe('Document', () => {
  it('builds a valid one-page document', () => {
    const doc = new Document();
    doc.heading('Title', 1);
    doc.paragraph('Hello world.');
    const path = tmpPdf();
    const { pages } = doc.save(path);
    assert.equal(pages, 1);
    const result = validatePdf(readFileSync(path));
    assert.equal(result.valid, true);
    assert.equal(result.pages, 1);
    assert.ok(extractPdfText(readFileSync(path)).includes('Hello world.'));
  });

  it('flows long text across pages', () => {
    const doc = new Document();
    for (let i = 0; i < 60; i++) {
      doc.paragraph(`Paragraph ${i}: ` + 'The quick brown fox jumps over the lazy dog. '.repeat(4));
    }
    const path = tmpPdf();
    const { pages } = doc.save(path);
    assert.ok(pages > 2, `expected several pages, got ${pages}`);
    assert.equal(validatePdf(readFileSync(path)).valid, true);
  });

  it('supports Letter size and custom margins', () => {
    const doc = new Document({ pageSize: 'Letter', margin: 72 });
    assert.equal(doc.pageWidth, PAGE_SIZES.Letter.width);
    assert.equal(doc.contentWidth, 612 - 144);
    doc.paragraph('x');
    assert.equal(doc.save(tmpPdf()).pages, 1);
  });

  it('throws for an unknown page size', () => {
    assert.throws(() => new Document({ pageSize: 'Tabloid' }), /unknown page size/);
  });

  it('renders header and footer with correct page numbers', () => {
    const doc = new Document({
      header: (canvas) => canvas.text(56, 40, 'ACME Report', { size: 9 }),
      footer: (canvas, n, total) => canvas.text(56, canvas.height - 28, `Page ${n} of ${total}`, { size: 9 }),
    });
    for (let i = 0; i < 40; i++) doc.paragraph('Filler. '.repeat(20));
    const path = tmpPdf();
    const { pages } = doc.save(path);
    assert.ok(pages >= 2);
    const text = extractPdfText(readFileSync(path));
    assert.ok(text.includes('ACME Report'));
    assert.ok(text.includes(`Page 2 of ${pages}`), 'footer must know the total page count');
  });

  it('supports center, right and justified alignment', () => {
    const doc = new Document();
    doc.paragraph('Centered line', { align: 'center' });
    doc.paragraph('Right line', { align: 'right' });
    doc.paragraph('Justified paragraph. '.repeat(10), { align: 'justify' });
    const path = tmpPdf();
    doc.save(path);
    assert.equal(validatePdf(readFileSync(path)).valid, true);
    // Justified lines set a non-zero word spacing (Tw) operator.
    assert.ok(extractPdfText(readFileSync(path)).includes('Tw'));
  });

  it('draws rules and respects explicit page breaks', () => {
    const doc = new Document();
    doc.paragraph('before');
    doc.rule();
    doc.pageBreak();
    doc.paragraph('after');
    assert.equal(doc.save(tmpPdf()).pages, 2);
  });
});
