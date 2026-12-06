# PdfForge

A zero-dependency PDF report generator for Node.js. Build real, multi-page
PDF reports from code or from a JSON spec — no native add-ons, no headless
browser, no 40 MB dependency tree.

```bash
npx pdfforge demo -o demo.pdf
pdfforge build report.json -o report.pdf
pdfforge check report.pdf
```

## Why this exists

Generating a PDF in Node usually means pulling in a heavy library or
shelling out to a browser. PdfForge takes the other route: it writes the PDF
file format directly. The whole library is ~1,500 lines of plain JavaScript
with no runtime dependencies, so it runs anywhere Node 18+ runs — CI runners,
tiny containers, laptops — and the PDFs it produces open in any viewer.

## Features

- **Hand-rolled PDF writer** — indirect objects, Flate-compressed content
  streams, a correct xref table and trailer. A built-in `check` command
  validates the structure of any PDF it produces.
- **Flowing document layout** — headings, paragraphs (left, center, right,
  justified with real word spacing), rules, page breaks, and headers/footers
  that know the total page count.
- **Tables** — wrapped cells, fractional or absolute column widths, zebra
  striping, and a header row that repeats automatically after every page
  break.
- **Vector charts** — bar charts and multi-series line charts drawn as PDF
  vector operators, so they stay crisp at any zoom. Axes use "nice" round
  ceilings (1/2/5 × 10ⁿ).
- **JPEG images** — embedded as DCTDecode streams; the file bytes pass
  through untouched.
- **JSON report spec** — describe a report as data. Tables can load rows
  from a CSV or JSON file sitting next to the spec.
- **Base-14 fonts** — Helvetica, Times and Courier (regular + bold) with
  real AFM glyph widths, so text measurement matches what viewers render.

## Install

Requires Node.js 18 or later. No dependencies to install.

```bash
git clone https://github.com/Subhanmalik138/js-pdfforge.git
cd js-pdfforge
npm test
```

To use the CLI anywhere, `npm link` inside the repo, or run it directly:

```bash
node src/cli.js demo -o demo.pdf
```

## Usage

### Library API

```js
import { Document, drawTable, drawBarChart } from 'pdfforge';

const doc = new Document({
  footer: (canvas, pageNo, total) =>
    canvas.text(56, canvas.height - 28, `Page ${pageNo} of ${total}`, { size: 9 }),
});

doc.heading('Quarterly Sales Report', 1);
doc.paragraph('Revenue grew in every region this quarter.', { align: 'justify' });

drawTable(doc, {
  headers: ['Region', 'Q3', 'Q4', 'Change'],
  columnWidths: [0.4, 0.2, 0.2, 0.2],
  align: ['left', 'right', 'right', 'right'],
  rows: [
    ['North', '$412,000', '$511,000', '+24%'],
    ['South', '$298,000', '$331,000', '+11%'],
  ],
});

drawBarChart(doc, {
  title: 'Quarterly revenue ($)',
  labels: ['Q1', 'Q2', 'Q3', 'Q4'],
  values: [980000, 1120000, 1326000, 1509000],
});

doc.save('report.pdf'); // { path, pages }
```

`Document` options: `pageSize` (`'A4'` | `'Letter'` | `{ width, height }`),
`margin` (points, or `{ top, right, bottom, left }`), `font`, `fontSize`,
`lineHeight`, `header` / `footer` callbacks. Coordinates inside a page are
top-down; the canvas converts them to PDF's bottom-up space.

### JSON report spec

```json
{
  "title": "Quarterly Sales Report",
  "author": "Acme Corp",
  "footer": "Quarterly review",
  "sections": [
    { "heading": "Summary", "level": 2 },
    { "paragraph": "Revenue grew in every region.", "align": "justify" },
    { "table": { "data": "sales.csv" } },
    { "barChart": { "title": "Revenue", "labels": ["Q1", "Q2"], "values": [10, 25] } },
    { "image": { "src": "photo.jpg", "width": 400, "align": "center" } },
    { "pageBreak": true }
  ]
}
```

Section kinds: `heading`, `paragraph`, `rule`, `spacer`, `pageBreak`,
`table`, `barChart`, `lineChart`, `image`. A table takes inline `rows` or a
`data` file (`.csv` with a header row, or `.json` as an array of objects with
headers inferred). Paths are resolved relative to the spec file.

```bash
pdfforge build examples/quarterly-report.json -o report.pdf
```

### CLI

| Command | What it does |
| --- | --- |
| `pdfforge build <spec.json> [-o out.pdf]` | Build a PDF from a JSON report spec |
| `pdfforge demo [-o demo.pdf]` | Render a sample report exercising every feature |
| `pdfforge check <file.pdf>` | Validate a PDF's header, xref offsets and trailer |

`check` exits non-zero and lists the problems when a file is invalid, so it
works as a CI gate.

## Design decisions

1. **Base-14 fonts only, with real AFM metrics.** Embedding font files would
   mean shipping binaries and a font parser. The fourteen standard PDF fonts
   are guaranteed present in every viewer, and using their published glyph
   widths keeps measured line breaks identical to what the viewer renders.
2. **Layout is a second pass over buffered page operations.** Headers and
   footers are drawn at save time, after layout, so a footer can print
   "Page 2 of 7" — impossible if pages were streamed out as they were laid
   out.
3. **Streams are Flate-compressed, images are not.** Text compresses well;
   JPEG bytes are already compressed, so they are stored raw under
   `/DCTDecode` instead of being pointlessly re-deflated.
4. **Zero dependencies, ESM throughout.** The library has nothing to audit,
   nothing to break on an install, and its only Node APIs are `node:zlib`
   (compression), `node:fs` (reading JPEGs and specs) and `node:test` (tests).

## Tests

```bash
npm test   # 52 tests, node:test — writer, fonts, layout, tables, charts,
           # images, spec loading, PDF validation and the CLI end to end
```

## License

MIT — see [LICENSE](LICENSE).
