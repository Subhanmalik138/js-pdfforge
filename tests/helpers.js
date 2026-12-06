// Shared helpers for the test suite.

import { inflateSync } from 'node:zlib';

/** Concatenate a PDF's raw text with every (inflated) stream's contents. */
export function extractPdfText(buffer) {
  const text = buffer.toString('latin1');
  const parts = [text];
  const re = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const raw = Buffer.from(m[1], 'latin1');
    try {
      parts.push(inflateSync(raw).toString('latin1'));
    } catch {
      parts.push(m[1]); // uncompressed stream (e.g. raw JPEG bytes)
    }
  }
  return parts.join('\n');
}

/** Count non-overlapping occurrences of `needle` in `haystack`. */
export function countOccurrences(haystack, needle) {
  return haystack.split(needle).length - 1;
}
