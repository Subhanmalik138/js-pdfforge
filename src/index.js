// Public entry point. The Document class (document.js) is the main API;
// the writer and font helpers are exported for embedding and testing.

export { PdfWriter, fmt, pdfLiteral } from './writer.js';
export { FONTS, FONT_NAMES, measureText, wrapText } from './fonts.js';
