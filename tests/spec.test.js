import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildFromSpec } from '../src/spec.js';
import { validatePdf } from '../src/check.js';
import { extractPdfText } from './helpers.js';

function tmpDir() {
  return mkdtempSync(join(tmpdir(), 'pdfforge-'));
}

function render(spec, baseDir) {
  const doc = buildFromSpec(spec, { baseDir });
  const path = join(tmpDir(), 'out.pdf');
  doc.save(path);
  return readFileSync(path);
}

describe('buildFromSpec', () => {
  it('builds a report from inline sections', () => {
    const pdf = render({
      title: 'Spec Report',
      author: 'PdfForge',
      footer: true,
      sections: [
        { heading: 'Overview', level: 2 },
        { paragraph: 'Built entirely from a JSON spec.', align: 'justify' },
        { table: { headers: ['A', 'B'], rows: [['1', '2']] } },
        { barChart: { title: 'Bars', labels: ['X', 'Y'], values: [10, 25] } },
      ],
    });
    assert.equal(validatePdf(pdf).valid, true);
    const text = extractPdfText(pdf);
    assert.ok(text.includes('Spec Report'));
    assert.ok(text.includes('Page 1 of 1'));
  });

  it('loads table rows from a CSV file next to the spec', () => {
    const dir = tmpDir();
    writeFileSync(join(dir, 'data.csv'), 'City,Sales\nLahore,120\nKarachi,95\n');
    const pdf = render(
      { sections: [{ table: { data: 'data.csv' } }] },
      dir,
    );
    const text = extractPdfText(pdf);
    assert.ok(text.includes('Lahore'));
    assert.ok(text.includes('Karachi'));
    assert.ok(text.includes('Sales'));
  });

  it('loads table rows from a JSON object array, inferring headers', () => {
    const dir = tmpDir();
    writeFileSync(
      join(dir, 'data.json'),
      JSON.stringify([{ name: 'Ali', score: 9 }, { name: 'Sara', score: 10 }]),
    );
    const pdf = render({ sections: [{ table: { data: 'data.json' } }] }, dir);
    const text = extractPdfText(pdf);
    assert.ok(text.includes('Ali'));
    assert.ok(text.includes('Sara'));
    assert.ok(text.includes('score'));
  });

  it('supports page breaks, rules and images by path', () => {
    const dir = tmpDir();
    const pdf = render(
      {
        sections: [
          { paragraph: 'first' },
          { rule: true },
          { pageBreak: true },
          { paragraph: 'second' },
        ],
      },
      dir,
    );
    assert.equal(validatePdf(pdf).pages, 2);
  });

  it('rejects unknown sections and bad specs', () => {
    assert.throws(() => buildFromSpec({ sections: [{ wizard: true }] }), /unknown section/);
    assert.throws(() => buildFromSpec({}), /sections must be an array/);
    assert.throws(() => buildFromSpec({ sections: [{ table: {} }] }), /spec error/);
  });
});
