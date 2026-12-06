import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PdfWriter } from '../src/writer.js';
import { validatePdf } from '../src/check.js';

function simplePdf() {
  const w = new PdfWriter();
  const fontId = w.fontObject('helvetica');
  const streamId = w.addStream('', Buffer.from('BT /F1 12 Tf 50 700 Td (check me) Tj ET'));
  w.addPage({ width: 595, height: 842, contentId: streamId, fonts: { F1: fontId } });
  return w.build();
}

describe('validatePdf', () => {
  it('accepts a well-formed PDF', () => {
    const result = validatePdf(simplePdf());
    assert.equal(result.valid, true);
    assert.deepEqual(result.errors, []);
    assert.equal(result.pages, 1);
  });

  it('rejects truncated input', () => {
    const pdf = simplePdf().subarray(0, 40);
    const result = validatePdf(pdf);
    assert.equal(result.valid, false);
    assert.ok(result.errors.length > 0);
  });

  it('rejects a corrupted xref offset', () => {
    const pdf = Buffer.from(simplePdf());
    const text = pdf.toString('latin1');
    const xrefPos = Number(text.match(/startxref\s*(\d+)/)[1]);
    // Object 1's entry is the first 'n' entry after the free-object row.
    const m = text.match(/xref\n0 \d+\n0000000000 65535 f \n(\d{10}) 00000 n /);
    assert.ok(m, 'expected an xref entry for object 1');
    const offsetPos = text.indexOf(m[1], xrefPos);
    pdf[offsetPos] = '9'.charCodeAt(0);
    const result = validatePdf(pdf);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => /object 1 not found/.test(e)));
  });

  it('rejects a PDF with no trailer', () => {
    const pdf = simplePdf().toString('latin1').replace('trailer', 'xxxxxxx');
    const result = validatePdf(Buffer.from(pdf, 'latin1'));
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => /trailer/.test(e)));
  });
});
