import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Document } from '../src/document.js';
import { drawBarChart, drawLineChart, niceCeiling } from '../src/charts.js';
import { validatePdf } from '../src/check.js';

function tmpPdf() {
  return join(mkdtempSync(join(tmpdir(), 'pdfforge-')), 'out.pdf');
}

describe('niceCeiling', () => {
  it('rounds up to 1/2/5/10 steps', () => {
    assert.equal(niceCeiling(0), 1);
    assert.equal(niceCeiling(1), 1);
    assert.equal(niceCeiling(3), 5);
    assert.equal(niceCeiling(7), 10);
    assert.equal(niceCeiling(42), 50);
    assert.equal(niceCeiling(400), 500);
    assert.equal(niceCeiling(99), 100);
    assert.equal(niceCeiling(1234), 2000);
  });
});

describe('drawBarChart', () => {
  it('renders a valid chart', () => {
    const doc = new Document();
    drawBarChart(doc, { title: 'Sales', labels: ['Q1', 'Q2'], values: [10, 25] });
    const path = tmpPdf();
    doc.save(path);
    assert.equal(validatePdf(readFileSync(path)).valid, true);
  });

  it('throws on mismatched labels and values', () => {
    const doc = new Document();
    assert.throws(
      () => drawBarChart(doc, { labels: ['A'], values: [1, 2] }),
      /equal-length/,
    );
  });

  it('throws on negative values', () => {
    const doc = new Document();
    assert.throws(
      () => drawBarChart(doc, { labels: ['A'], values: [-5] }),
      /non-negative/,
    );
  });
});

describe('drawLineChart', () => {
  it('renders multiple series with a legend', () => {
    const doc = new Document();
    drawLineChart(doc, {
      title: 'Trend',
      labels: ['Jan', 'Feb', 'Mar'],
      series: [
        { label: 'Free', values: [1, 2, 3] },
        { label: 'Paid', values: [3, 2, 1] },
      ],
    });
    const path = tmpPdf();
    doc.save(path);
    assert.equal(validatePdf(readFileSync(path)).valid, true);
  });

  it('throws when series lengths disagree with labels', () => {
    const doc = new Document();
    assert.throws(
      () =>
        drawLineChart(doc, {
          labels: ['Jan', 'Feb'],
          series: [{ label: 'A', values: [1] }],
        }),
      /one value per label/,
    );
  });

  it('throws when no series are given', () => {
    const doc = new Document();
    assert.throws(
      () => drawLineChart(doc, { labels: ['Jan'], series: [] }),
      /non-empty series/,
    );
  });
});
