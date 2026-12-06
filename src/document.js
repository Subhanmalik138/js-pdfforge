// Document layout engine: flowing text, headings, rules, headers/footers,
// and the page model that tables, charts and images draw into.
// Coordinates inside a page are top-down (y grows downwards from the top
// margin); the Canvas converts them to PDF's bottom-up space on emit.

import { PdfWriter, fmt, pdfLiteral } from './writer.js';
import { measureText, wrapText, FONTS } from './fonts.js';
import { loadJpeg } from './images.js';

export const PAGE_SIZES = {
  A4: { width: 595.28, height: 841.89 },
  Letter: { width: 612, height: 792 },
};

const DEFAULTS = {
  pageSize: 'A4',
  margin: 56,
  font: 'helvetica',
  fontSize: 11,
  lineHeight: 1.45,
  headingSizes: { 1: 20, 2: 16, 3: 13 },
  textColor: [0.12, 0.12, 0.12],
  headingColor: [0.1, 0.1, 0.1],
};

/** Accept [r,g,b] floats or a "#rrggbb" string; return [r,g,b] floats. */
export function parseColor(color) {
  if (Array.isArray(color)) return color;
  if (typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color)) {
    return [
      parseInt(color.slice(1, 3), 16) / 255,
      parseInt(color.slice(3, 5), 16) / 255,
      parseInt(color.slice(5, 7), 16) / 255,
    ];
  }
  throw new Error(`invalid color: ${color}`);
}

function colorOp(color, stroke = false) {
  const [r, g, b] = parseColor(color);
  return `${fmt(r)} ${fmt(g)} ${fmt(b)} ${stroke ? 'RG' : 'rg'}`;
}

function normalizeMargin(margin) {
  if (typeof margin === 'number') {
    return { top: margin, right: margin, bottom: margin, left: margin };
  }
  return { top: 56, right: 56, bottom: 56, left: 56, ...margin };
}

/**
 * A drawing surface for one page. Keeps the resource registries (fonts and
 * images used on this page) so the writer can wire up object ids at save().
 */
export class Canvas {
  constructor(page) {
    this.page = page;
    this.ops = [];
  }

  get width() {
    return this.page.width;
  }

  get height() {
    return this.page.height;
  }

  /** Resource name for a font, registering it on the page on first use. */
  fontRes(fontName) {
    if (!FONTS[fontName]) throw new Error(`unknown font: ${fontName}`);
    let res = this.page.fonts.get(fontName);
    if (!res) {
      res = `F${this.page.fonts.size + 1}`;
      this.page.fonts.set(fontName, res);
    }
    return res;
  }

  /** Resource name for an image, registering it on the page on first use. */
  imageRes(key, image) {
    let res = this.page.images.get(key);
    if (!res) {
      res = `Im${this.page.images.size + 1}`;
      this.page.images.set(key, { res, image });
    }
    return res;
  }

  raw(op) {
    this.ops.push(op);
    return this;
  }

  /** Draw text with its baseline at top-down y. */
  text(x, y, str, { font = 'helvetica', size = 11, color = [0, 0, 0] } = {}) {
    const res = this.fontRes(font);
    const yPdf = this.page.height - y;
    this.ops.push(
      `${colorOp(color)} BT /${res} ${fmt(size)} Tf ${fmt(x)} ${fmt(yPdf)} Td ${pdfLiteral(str)} Tj ET`,
    );
    return this;
  }

  /** Draw justified text: extra word spacing spreads the line to full width. */
  justifiedText(x, y, str, wordSpacing, { font = 'helvetica', size = 11, color = [0, 0, 0] } = {}) {
    const res = this.fontRes(font);
    const yPdf = this.page.height - y;
    this.ops.push(
      `${colorOp(color)} BT /${res} ${fmt(size)} Tf ${fmt(wordSpacing)} Tw ${fmt(x)} ${fmt(yPdf)} Td ${pdfLiteral(str)} Tj 0 Tw ET`,
    );
    return this;
  }

  line(x1, y1, x2, y2, { color = [0, 0, 0], width = 0.5 } = {}) {
    this.ops.push(
      `${colorOp(color, true)} ${fmt(width)} w ${fmt(x1)} ${fmt(this.page.height - y1)} m ` +
        `${fmt(x2)} ${fmt(this.page.height - y2)} l S`,
    );
    return this;
  }

  rect(x, y, w, h, { fill = null, stroke = null, lineWidth = 0.5 } = {}) {
    let op = '';
    if (fill) op += `${colorOp(fill)} `;
    if (stroke) op += `${colorOp(stroke, true)} ${fmt(lineWidth)} w `;
    op += `${fmt(x)} ${fmt(this.page.height - y - h)} ${fmt(w)} ${fmt(h)} re `;
    op += fill && stroke ? 'B' : fill ? 'f' : 'S';
    this.ops.push(op);
    return this;
  }

  /** Draw a registered image with its top-left corner at top-down (x, y). */
  image(key, image, x, y, w, h) {
    const res = this.imageRes(key, image);
    const yPdf = this.page.height - y - h;
    this.ops.push(`q ${fmt(w)} 0 0 ${fmt(h)} ${fmt(x)} ${fmt(yPdf)} cm /${res} Do Q`);
    return this;
  }
}

class Page {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.canvas = new Canvas(this);
    this.fonts = new Map(); // fontName -> resource name
    this.images = new Map(); // key -> { res, image }
  }
}

export class Document {
  constructor(options = {}) {
    const opts = { ...DEFAULTS, ...options };
    const size =
      typeof opts.pageSize === 'string' ? PAGE_SIZES[opts.pageSize] : opts.pageSize;
    if (!size) throw new Error(`unknown page size: ${opts.pageSize}`);
    this.pageWidth = size.width;
    this.pageHeight = size.height;
    this.margin = normalizeMargin(opts.margin);
    this.font = opts.font;
    this.fontSize = opts.fontSize;
    this.lineHeight = opts.lineHeight;
    this.headingSizes = opts.headingSizes;
    this.textColor = opts.textColor;
    this.headingColor = opts.headingColor;
    /** Optional (canvas, pageNo, totalPages) => void, drawn in the margins. */
    this.header = opts.header || null;
    this.footer = opts.footer || null;
    this.pages = [];
    this.images = new Map(); // cache: path -> loaded JPEG
    this.y = 0;
    this.newPage();
  }

  get contentWidth() {
    return this.pageWidth - this.margin.left - this.margin.right;
  }

  get contentBottom() {
    return this.pageHeight - this.margin.bottom;
  }

  get pageCount() {
    return this.pages.length;
  }

  get canvas() {
    return this.pages[this.pages.length - 1].canvas;
  }

  newPage() {
    this.pages.push(new Page(this.pageWidth, this.pageHeight));
    this.y = this.margin.top;
    return this;
  }

  ensureSpace(height) {
    if (this.y + height > this.contentBottom) this.newPage();
    return this;
  }

  spacer(height) {
    this.y += height;
    if (this.y > this.contentBottom) this.newPage();
    return this;
  }

  pageBreak() {
    this.newPage();
    return this;
  }

  rule({ color = [0.8, 0.8, 0.8], width = 0.75, spaceBefore = 6, spaceAfter = 6 } = {}) {
    this.spacer(spaceBefore);
    this.ensureSpace(width + spaceAfter);
    this.canvas.line(this.margin.left, this.y, this.pageWidth - this.margin.right, this.y, {
      color,
      width,
    });
    this.y += width + spaceAfter;
    return this;
  }

  heading(text, level = 1, { spaceBefore = 14, spaceAfter = 6 } = {}) {
    const size = this.headingSizes[level] || this.headingSizes[3];
    const height = size * this.lineHeight;
    this.spacer(spaceBefore);
    this.ensureSpace(height + this.fontSize * this.lineHeight + spaceAfter);
    const lines = wrapText(text, 'helvetica-bold', size, this.contentWidth);
    for (const line of lines) {
      this.canvas.text(this.margin.left, this.y + size * 0.85, line, {
        font: 'helvetica-bold',
        size,
        color: this.headingColor,
      });
      this.y += height;
    }
    this.y += spaceAfter;
    return this;
  }

  paragraph(
    text,
    {
      font = this.font,
      size = this.fontSize,
      align = 'left',
      color = this.textColor,
      spaceBefore = 0,
      spaceAfter = 6,
      lineHeight = this.lineHeight,
    } = {},
  ) {
    this.spacer(spaceBefore);
    const lines = wrapText(text, font, size, this.contentWidth);
    const advance = size * lineHeight;
    for (let i = 0; i < lines.length; i++) {
      this.ensureSpace(advance);
      const line = lines[i];
      const lineWidth = measureText(line, font, size);
      const isLast = i === lines.length - 1;
      const baseline = this.y + size * 0.85;
      if (align === 'center') {
        this.canvas.text(this.margin.left + (this.contentWidth - lineWidth) / 2, baseline, line, {
          font,
          size,
          color,
        });
      } else if (align === 'right') {
        this.canvas.text(this.margin.left + this.contentWidth - lineWidth, baseline, line, {
          font,
          size,
          color,
        });
      } else if (align === 'justify' && !isLast && line.includes(' ')) {
        const spaces = line.split(' ').length - 1;
        const extra = (this.contentWidth - lineWidth) / spaces;
        this.canvas.justifiedText(this.margin.left, baseline, line, extra, { font, size, color });
      } else {
        this.canvas.text(this.margin.left, baseline, line, { font, size, color });
      }
      this.y += advance;
    }
    this.y += spaceAfter;
    return this;
  }

  /** Place a JPEG image from `path`, scaled to fit `width` (or `height`). */
  image(path, { width = null, height = null, align = 'left', spaceAfter = 6 } = {}) {
    let image = this.images.get(path);
    if (!image) {
      image = loadJpeg(path);
      this.images.set(path, image);
    }
    const aspect = image.width / image.height;
    if (width && !height) height = width / aspect;
    if (height && !width) width = height * aspect;
    if (!width && !height) {
      width = Math.min(image.width, this.contentWidth);
      height = width / aspect;
    }
    this.ensureSpace(height + spaceAfter);
    const x =
      align === 'center'
        ? this.margin.left + (this.contentWidth - width) / 2
        : align === 'right'
          ? this.pageWidth - this.margin.right - width
          : this.margin.left;
    this.canvas.image(path, image, x, this.y, width, height);
    this.y += height + spaceAfter;
    return this;
  }

  /** Build the PDF and write it to `path`. Returns { path, pages }. */
  save(path) {
    const writer = new PdfWriter();
    const total = this.pages.length;
    for (let i = 0; i < total; i++) {
      const page = this.pages[i];
      const ops = [];
      if (this.header) {
        const headerCanvas = new Canvas(page);
        this.header(headerCanvas, i + 1, total);
        ops.push(...headerCanvas.ops);
      }
      ops.push(...page.canvas.ops);
      if (this.footer) {
        const footerCanvas = new Canvas(page);
        this.footer(footerCanvas, i + 1, total);
        ops.push(...footerCanvas.ops);
      }
      const contentId = writer.addStream('', Buffer.from(ops.join('\n'), 'latin1'));
      const fonts = {};
      for (const [name, res] of page.fonts) fonts[res] = writer.fontObject(name);
      const images = {};
      for (const [, { res, image }] of page.images) images[res] = writer.imageObject(image);
      writer.addPage({
        width: this.pageWidth,
        height: this.pageHeight,
        contentId,
        fonts,
        images,
      });
    }
    writer.save(path);
    return { path, pages: total };
  }
}
