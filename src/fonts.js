// Glyph widths (units per em, out of 1000) for the PDF base-14 fonts.
// Values are the standard Adobe Font Metrics for the 95 printable ASCII
// characters (codes 32-126). Courier is fixed-width at 600 for every glyph.
// Characters outside this range fall back to the width of "?".

const HELVETICA = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

const HELVETICA_BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
  975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
  333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
  611, 611, 389, 556, 333, 611, 556, 722, 556, 556, 500, 334, 260, 334, 584,
];

const TIMES_ROMAN = [
  250, 333, 408, 500, 500, 833, 778, 180, 333, 333, 500, 564, 250, 333, 250, 278,
  500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 278, 278, 564, 564, 564, 444,
  921, 722, 667, 667, 722, 611, 556, 722, 722, 333, 389, 722, 611, 889, 722, 722,
  556, 722, 667, 556, 611, 722, 722, 944, 722, 722, 611, 333, 278, 333, 469, 500,
  333, 444, 500, 444, 500, 444, 333, 500, 500, 278, 278, 500, 278, 778, 500, 500,
  500, 500, 333, 389, 278, 500, 500, 722, 500, 500, 444, 480, 200, 480, 541,
];

const TIMES_BOLD = [
  250, 333, 555, 500, 500, 1000, 833, 278, 333, 333, 500, 570, 250, 333, 250, 278,
  500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 333, 333, 570, 570, 570, 500,
  930, 722, 667, 722, 722, 667, 611, 778, 722, 389, 500, 722, 611, 889, 722, 722,
  611, 722, 667, 556, 611, 722, 722, 944, 722, 722, 611, 333, 278, 333, 581, 500,
  333, 444, 500, 444, 500, 444, 333, 500, 500, 278, 278, 500, 278, 778, 500, 500,
  500, 500, 333, 389, 278, 500, 500, 722, 500, 500, 444, 394, 220, 394, 520,
];

const COURIER = new Array(95).fill(600);

/** name -> { baseFont, widths } */
export const FONTS = {
  helvetica: { baseFont: 'Helvetica', widths: HELVETICA },
  'helvetica-bold': { baseFont: 'Helvetica-Bold', widths: HELVETICA_BOLD },
  times: { baseFont: 'Times-Roman', widths: TIMES_ROMAN },
  'times-bold': { baseFont: 'Times-Bold', widths: TIMES_BOLD },
  courier: { baseFont: 'Courier', widths: COURIER },
  'courier-bold': { baseFont: 'Courier-Bold', widths: COURIER },
};

export const FONT_NAMES = Object.keys(FONTS);

function glyphWidth(font, ch) {
  const code = ch.codePointAt(0);
  if (code >= 32 && code <= 126) return font.widths[code - 32];
  return font.widths['?'.charCodeAt(0) - 32];
}

/** Width of `text` in points at the given font size. */
export function measureText(text, fontName, size) {
  const font = FONTS[fontName];
  if (!font) throw new Error(`unknown font: ${fontName}`);
  let total = 0;
  for (const ch of String(text)) total += glyphWidth(font, ch);
  return (total / 1000) * size;
}

/**
 * Word-wrap `text` to fit `maxWidth` points. Returns an array of lines.
 * Long words that exceed the width on their own are hard-split.
 */
export function wrapText(text, fontName, size, maxWidth) {
  const words = String(text).split(/\s+/).filter((w) => w.length > 0);
  const lines = [];
  let current = '';
  const spaceW = measureText(' ', fontName, size);

  const pushWord = (word) => {
    // Hard-split a word that is wider than the whole line.
    while (measureText(word, fontName, size) > maxWidth && word.length > 1) {
      let cut = 1;
      while (
        cut < word.length &&
        measureText(word.slice(0, cut + 1), fontName, size) <= maxWidth
      ) {
        cut += 1;
      }
      if (current) lines.push(current);
      lines.push(word.slice(0, cut));
      word = word.slice(cut);
      current = '';
    }
    if (!current) {
      current = word;
    } else if (
      measureText(current, fontName, size) + spaceW + measureText(word, fontName, size) <=
      maxWidth
    ) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
    }
  };

  for (const word of words) pushWord(word);
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}
