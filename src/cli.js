#!/usr/bin/env node
// PdfForge CLI: build a PDF from a JSON report spec, render a demo report,
// or structurally validate a PDF file.

import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve, basename } from 'node:path';
import { Document } from './document.js';
import { drawTable } from './table.js';
import { drawBarChart, drawLineChart } from './charts.js';
import { buildFromSpec } from './spec.js';
import { validatePdf } from './check.js';
import { measureText } from './fonts.js';

const HELP = `pdfforge — zero-dependency PDF report generator

Usage:
  pdfforge build <spec.json> [-o out.pdf]   Build a PDF from a JSON report spec
  pdfforge demo [-o demo.pdf]               Render a sample report (all features)
  pdfforge check <file.pdf>                 Validate a PDF's structure
  pdfforge --help                           Show this help

Options:
  -o, --out <path>   Output file (default: <spec>.pdf / demo.pdf)
`;

function parseOut(args) {
  const i = args.findIndex((a) => a === '-o' || a === '--out');
  if (i === -1) return null;
  if (i + 1 >= args.length) {
    console.error('error: -o needs a path');
    process.exit(2);
  }
  return args[i + 1];
}

function cmdBuild(specPath, outPath) {
  if (!existsSync(specPath)) {
    console.error(`error: spec file not found: ${specPath}`);
    process.exit(1);
  }
  let spec;
  try {
    spec = JSON.parse(readFileSync(specPath, 'utf8'));
  } catch (err) {
    console.error(`error: invalid JSON in ${specPath}: ${err.message}`);
    process.exit(1);
  }
  let doc;
  try {
    doc = buildFromSpec(spec, { baseDir: dirname(resolve(specPath)) });
  } catch (err) {
    console.error(`error: ${err.message}`);
    process.exit(1);
  }
  const out = outPath ?? specPath.replace(/\.json$/i, '.pdf');
  const { pages } = doc.save(out);
  console.log(`wrote ${out} (${pages} page${pages === 1 ? '' : 's'})`);
}

function cmdDemo(outPath) {
  const doc = new Document({
    footer: (canvas, pageNo, total) => {
      canvas.text(56, canvas.height - 28, 'PdfForge demo report', {
        size: 9,
        color: [0.5, 0.5, 0.5],
      });
      const label = `Page ${pageNo} of ${total}`;
      canvas.text(canvas.width - 56 - measureText(label, 'helvetica', 9), canvas.height - 28, label, {
        size: 9,
        color: [0.5, 0.5, 0.5],
      });
    },
  });
  doc.heading('Quarterly Sales Report', 1);
  doc.paragraph('Prepared by PdfForge — a zero-dependency PDF report generator for Node.js.', {
    size: 10,
    color: [0.45, 0.45, 0.45],
  });
  doc.rule();
  doc.heading('Summary', 2);
  doc.paragraph(
    'Revenue grew in every region this quarter. The north region led with a 24% increase ' +
      'over Q3, driven by the new enterprise tier, while the south region recovered from a ' +
      'slow start to finish 11% ahead of plan. Churn stayed below 2% across all segments.',
    { align: 'justify' },
  );
  doc.heading('Revenue by region', 2);
  drawTable(doc, {
    headers: ['Region', 'Q3', 'Q4', 'Change', 'Note'],
    columnWidths: [0.22, 0.16, 0.16, 0.14, 0.32],
    align: ['left', 'right', 'right', 'right', 'left'],
    rows: [
      ['North', '$412,000', '$511,000', '+24%', 'Enterprise tier drove growth'],
      ['South', '$298,000', '$331,000', '+11%', 'Recovered after a slow October'],
      ['East', '$355,000', '$379,000', '+7%', 'Steady, no major deals closed'],
      ['West', '$261,000', '$288,000', '+10%', 'Two renewals expanded'],
    ],
  });
  doc.heading('Revenue trend', 2);
  drawBarChart(doc, {
    title: 'Quarterly revenue ($)',
    labels: ['Q1', 'Q2', 'Q3', 'Q4'],
    values: [980000, 1120000, 1326000, 1509000],
  });
  drawLineChart(doc, {
    title: 'Monthly active accounts',
    labels: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    series: [
      { label: 'Free', values: [1240, 1380, 1510, 1690, 1840, 2010] },
      { label: 'Paid', values: [310, 340, 365, 402, 430, 470] },
    ],
  });
  const out = outPath ?? 'demo.pdf';
  const { pages } = doc.save(out);
  console.log(`wrote ${out} (${pages} page${pages === 1 ? '' : 's'})`);
}

function cmdCheck(file) {
  if (!existsSync(file)) {
    console.error(`error: file not found: ${file}`);
    process.exit(1);
  }
  const { valid, errors, pages } = validatePdf(readFileSync(file));
  if (valid) {
    console.log(`${file}: valid PDF (${pages} page${pages === 1 ? '' : 's'})`);
  } else {
    console.error(`${file}: INVALID PDF`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
}

function main() {
  const args = process.argv.slice(2);
  const [cmd, ...rest] = args;
  if (!cmd || cmd === '--help' || cmd === '-h') {
    process.stdout.write(HELP);
    process.exit(cmd ? 0 : 1);
  }
  if (cmd === 'build') {
    const target = rest.find((a) => !a.startsWith('-'));
    if (!target) {
      console.error('error: build needs a <spec.json>');
      process.exit(2);
    }
    cmdBuild(target, parseOut(rest));
  } else if (cmd === 'demo') {
    cmdDemo(parseOut(rest));
  } else if (cmd === 'check') {
    const target = rest.find((a) => !a.startsWith('-'));
    if (!target) {
      console.error('error: check needs a <file.pdf>');
      process.exit(2);
    }
    cmdCheck(target);
  } else {
    console.error(`error: unknown command: ${cmd}`);
    process.stdout.write(HELP);
    process.exit(2);
  }
}

main();
