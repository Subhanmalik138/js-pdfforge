// Low-level PDF writer: indirect objects, Flate streams, xref table, trailer.
// Knows nothing about layout — the Document class (document.js) drives it.

import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { FONTS } from './fonts.js';

/** Format a number for a content stream: at most 3 decimals, no "-0". */
export function fmt(n) {
  const r = Math.round(n * 1000) / 1000;
  return Object.is(r, -0) ? '0' : String(r);
}

/**
 * Encode a string as a PDF literal string, escaping ( ) \ and non-printable
 * bytes as octal. Latin-1 bytes map onto WinAnsiEncoding in the viewer.
 */
export function pdfLiteral(str) {
  const buf = Buffer.from(String(str), 'latin1');
  const out = [0x28]; // (
  for (const b of buf) {
    if (b === 0x28 || b === 0x29 || b === 0x5c) {
      out.push(0x5c, b);
    } else if (b < 0x20 || b > 0x7e) {
      const oct = b.toString(8).padStart(3, '0');
      out.push(0x5c, ...Buffer.from(oct, 'latin1'));
    } else {
      out.push(b);
    }
  }
  out.push(0x29); // )
  return Buffer.from(out).toString('latin1');
}

export class PdfWriter {
  constructor() {
    this.objects = []; // index id-1 -> Buffer (null until filled)
    this.catalogId = this.addObject(null); // 1
    this.pagesId = this.addObject(null); // 2
    this.pageIds = [];
    this.fontIds = new Map();
  }

  addObject(body) {
    const buf = body === null ? null : Buffer.isBuffer(body) ? body : Buffer.from(body, 'latin1');
    this.objects.push(buf);
    return this.objects.length;
  }

  setObject(id, body) {
    this.objects[id - 1] = Buffer.isBuffer(body) ? body : Buffer.from(body, 'latin1');
  }

  /**
   * Add a stream object. `dict` is the dictionary body without the
   * surrounding << >>. With `flate` (default) the data is compressed and
   * /FlateDecode is added; with `flate: false` the data is stored raw and
   * the caller must name its own /Filter (e.g. /DCTDecode for JPEG).
   */
  addStream(dict, data, { flate = true } = {}) {
    const payload = flate ? deflateSync(data) : data;
    const filter = flate ? ' /Filter /FlateDecode' : '';
    const body = Buffer.concat([
      Buffer.from(`<< ${dict} /Length ${payload.length}${filter} >>\nstream\n`, 'latin1'),
      payload,
      Buffer.from('\nendstream', 'latin1'),
    ]);
    return this.addObject(body);
  }

  /** Lazily create (or reuse) the font dictionary object for a base-14 font. */
  fontObject(fontName) {
    if (this.fontIds.has(fontName)) return this.fontIds.get(fontName);
    const def = FONTS[fontName];
    if (!def) throw new Error(`unknown font: ${fontName}`);
    const id = this.addObject(
      `<< /Type /Font /Subtype /Type1 /BaseFont /${def.baseFont} /Encoding /WinAnsiEncoding >>`,
    );
    this.fontIds.set(fontName, id);
    return id;
  }

  /** Add a JPEG image XObject. `image` is { width, height, components, bytes }. */
  imageObject(image) {
    const colorSpace =
      image.components === 1 ? '/DeviceGray' : image.components === 4 ? '/DeviceCMYK' : '/DeviceRGB';
    return this.addStream(
      `/Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} ` +
        `/ColorSpace ${colorSpace} /BitsPerComponent 8 /Filter /DCTDecode`,
      image.bytes,
      { flate: false },
    );
  }

  /**
   * Add a page. `contentId` is a stream object id; `fonts` maps resource
   * names (e.g. F1) to font object ids and `images` maps names to XObject ids.
   */
  addPage({ width, height, contentId, fonts = {}, images = {} }) {
    const fontPart = Object.entries(fonts)
      .map(([name, id]) => `/${name} ${id} 0 R`)
      .join(' ');
    const imagePart = Object.entries(images)
      .map(([name, id]) => `/${name} ${id} 0 R`)
      .join(' ');
    const resources = `/Font << ${fontPart} >>` + (imagePart ? ` /XObject << ${imagePart} >>` : '');
    const id = this.addObject(
      `<< /Type /Page /Parent ${this.pagesId} 0 R /MediaBox [0 0 ${fmt(width)} ${fmt(height)}] ` +
        `/Resources << ${resources} >> /Contents ${contentId} 0 R >>`,
    );
    this.pageIds.push(id);
    return id;
  }

  /** Serialize the whole document to a Buffer. */
  build() {
    const kids = this.pageIds.map((id) => `${id} 0 R`).join(' ');
    this.setObject(this.catalogId, `<< /Type /Catalog /Pages ${this.pagesId} 0 R >>`);
    this.setObject(
      this.pagesId,
      `<< /Type /Pages /Kids [${kids}] /Count ${this.pageIds.length} >>`,
    );

    const chunks = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')];
    const offsets = [0];
    let length = chunks[0].length;

    for (let i = 0; i < this.objects.length; i++) {
      const body = this.objects[i];
      if (body === null) throw new Error(`PDF object ${i + 1} was never filled in`);
      offsets.push(length);
      const header = Buffer.from(`${i + 1} 0 obj\n`, 'latin1');
      const footer = Buffer.from('\nendobj\n', 'latin1');
      chunks.push(header, body, footer);
      length += header.length + body.length + footer.length;
    }

    const xrefPos = length;
    const count = this.objects.length + 1;
    let xref = `xref\n0 ${count}\n0000000000 65535 f \n`;
    for (let i = 1; i < count; i++) {
      xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    xref +=
      `trailer\n<< /Size ${count} /Root ${this.catalogId} 0 R >>\n` +
      `startxref\n${xrefPos}\n%%EOF`;
    chunks.push(Buffer.from(xref, 'latin1'));
    return Buffer.concat(chunks);
  }

  save(path) {
    writeFileSync(path, this.build());
    return path;
  }
}
