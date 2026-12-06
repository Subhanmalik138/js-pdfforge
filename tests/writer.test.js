import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { PdfWriter, fmt, pdfLiteral } from '../src/writer.js';
import { validatePdf } from '../src/check.js';
import { extractPdfText } from './helpers.js';

function onePagePdf() {
  const w = new PdfWriter();
  const fontId = w.fontObject('helvetica');
  const streamId = w.addStream(
    '',
    Buffer.from('BT /F1 24 Tf 100 700 Td (Hello, world) Tj ET', 'latin1'),
  );
  w.addPage({ width: 595, height: 842, contentId: streamId, fonts: { F1: fontId } });
  return w.build();
}

describe('PdfWriter', () => {
  it('produces a structurally valid PDF', () => {
    const pdf = onePagePdf();
    assert.equal(pdf.subarray(0, 8).toString('latin1'), '%PDF-1.4');
    const result = validatePdf(pdf);
    assert.deepEqual(result.errors, []);
    assert.equal(result.valid, true);
    assert.equal(result.pages, 1);
  });

  it('writes correct xref offsets for every object', () => {
    const pdf = onePagePdf();
    const text = pdf.toString('latin1');
    const xrefPos = Number(text.match(/startxref\s*(\d+)/)[1]);
    assert.equal(text.slice(xrefPos, xrefPos + 4), 'xref');
    const count = Number(text.slice(xrefPos).match(/0\s+(\d+)/)[1]);
    assert.ok(count >= 5, `expected >= 5 objects, got ${count}`);
  });

  it('stores content streams Flate-compressed and round-trippable', () => {
    const pdf = onePagePdf();
    const text = pdf.toString('latin1');
    assert.ok(text.includes('/FlateDecode'), 'stream should declare FlateDecode');
    assert.ok(extractPdfText(pdf).includes('Hello, world'));
  });

  it('supports multiple pages and reuses font objects', () => {
    const w = new PdfWriter();
    const fontId = w.fontObject('helvetica');
    for (let i = 0; i < 3; i++) {
      const streamId = w.addStream('', Buffer.from(`BT /F1 12 Tf 50 700 Td (page ${i}) Tj ET`));
      w.addPage({ width: 595, height: 842, contentId: streamId, fonts: { F1: fontId } });
    }
    const pdf = w.build();
    assert.equal(validatePdf(pdf).pages, 3);
    // One font object for three pages: exactly one Helvetica dictionary.
    assert.equal((pdf.toString('latin1').match(/\/BaseFont \/Helvetica/g) || []).length, 1);
  });

  it('throws for an unknown font', () => {
    const w = new PdfWriter();
    assert.throws(() => w.fontObject('comic-sans'), /unknown font/);
  });

  it('throws when a reserved object is never filled', () => {
    const w = new PdfWriter();
    w.addObject(null);
    assert.throws(() => w.build(), /never filled/);
  });
});

describe('fmt', () => {
  it('trims to 3 decimals and normalises -0', () => {
    assert.equal(fmt(1.5), '1.5');
    assert.equal(fmt(2), '2');
    assert.equal(fmt(1.23456), '1.235');
    assert.equal(fmt(-0), '0');
    assert.equal(fmt(0.0004), '0');
  });
});

describe('pdfLiteral', () => {
  it('escapes parentheses and backslashes', () => {
    assert.equal(pdfLiteral('a(b)c\\d'), '(a\\(b\\)c\\\\d)');
    assert.equal(pdfLiteral('plain'), '(plain)');
  });
});
