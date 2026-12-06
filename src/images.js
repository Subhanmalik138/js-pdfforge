// Minimal JPEG reader: extracts dimensions and component count from the
// Start-of-Frame segment so the image can be embedded as a DCTDecode
// XObject (the raw file bytes pass through untouched).

import { readFileSync } from 'node:fs';

const SOF_MARKERS = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

/** Parse a JPEG file. Returns { width, height, components, bytes }. */
export function loadJpeg(path) {
  const bytes = readFileSync(path);
  return parseJpeg(bytes, path);
}

export function parseJpeg(bytes, label = 'buffer') {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new Error(`${label}: not a JPEG file (missing SOI marker)`);
  }
  let pos = 2;
  while (pos + 1 < bytes.length) {
    if (bytes[pos] !== 0xff) {
      throw new Error(`${label}: corrupt JPEG at offset ${pos}`);
    }
    const marker = bytes[pos + 1];
    if (marker === 0xda) break; // SOS: entropy data follows, no more headers
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      pos += 2; // standalone markers carry no length
      continue;
    }
    if (pos + 4 > bytes.length) break;
    const length = bytes.readUInt16BE(pos + 2);
    if (length < 2 || pos + 2 + length > bytes.length) {
      throw new Error(`${label}: truncated JPEG segment at offset ${pos}`);
    }
    if (SOF_MARKERS.has(marker)) {
      const data = bytes.subarray(pos + 4, pos + 2 + length);
      if (data.length < 6) throw new Error(`${label}: short SOF segment`);
      const height = data.readUInt16BE(1);
      const width = data.readUInt16BE(3);
      const components = data[5];
      if (!width || !height || ![1, 3, 4].includes(components)) {
        throw new Error(`${label}: unsupported JPEG (w=${width} h=${height} components=${components})`);
      }
      return { width, height, components, bytes };
    }
    pos += 2 + length;
  }
  throw new Error(`${label}: no SOF marker found — not a supported JPEG`);
}
