import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document } from '../src/document.js';
import { parseJpeg } from '../src/images.js';
import { validatePdf } from '../src/check.js';
import { extractPdfText } from './helpers.js';

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'sample.jpg');

function tmpPdf() {
  return join(mkdtempSync(join(tmpdir(), 'pdfforge-')), 'out.pdf');
}

describe('parseJpeg', () => {
  it('reads dimensions and components from a real JPEG', () => {
    const image = parseJpeg(readFileSync(FIXTURE));
    assert.equal(image.width, 64);
    assert.equal(image.height, 48);
    assert.equal(image.components, 3);
    assert.ok(Buffer.isBuffer(image.bytes));
  });

  it('rejects non-JPEG data', () => {
    assert.throws(() => parseJpeg(Buffer.from('not a jpeg')), /not a JPEG/);
    assert.throws(() => parseJpeg(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), /truncated|no SOF/);
  });
});

describe('Document.image', () => {
  it('embeds the JPEG as a DCTDecode XObject', () => {
    const doc = new Document();
    doc.image(FIXTURE, { width: 200 });
    const path = tmpPdf();
    doc.save(path);
    const pdf = readFileSync(path);
    assert.equal(validatePdf(pdf).valid, true);
    const text = extractPdfText(pdf);
    assert.ok(text.includes('/Subtype /Image'), 'expected an image XObject');
    assert.ok(text.includes('/DCTDecode'), 'expected DCTDecode filter');
    assert.ok(text.includes('/Width 64'), 'expected the source dimensions');
  });

  it('throws for a missing file', () => {
    const doc = new Document();
    assert.throws(() => doc.image('/does/not/exist.jpg'), /ENOENT/);
  });
});
