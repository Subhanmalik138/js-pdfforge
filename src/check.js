// Structural PDF validation: header, xref offsets, trailer and EOF.
// Used by the `check` CLI command and by the test suite.

/**
 * Validate a PDF buffer. Returns { valid, errors, pages }.
 * `pages` is the count of /Type /Page objects (best effort, -1 if unreadable).
 */
export function validatePdf(buffer) {
  const errors = [];
  const text = buffer.toString('latin1');

  if (!text.startsWith('%PDF-')) errors.push('missing %PDF- header');

  const startxrefMatch = text.match(/startxref\s*(\d+)\s*%%EOF\s*$/);
  if (!startxrefMatch) {
    errors.push('missing startxref / %%EOF trailer');
    return { valid: false, errors, pages: -1 };
  }
  const xrefPos = Number(startxrefMatch[1]);
  if (!text.startsWith('xref', xrefPos)) {
    errors.push(`xref table not found at startxref offset ${xrefPos}`);
    return { valid: false, errors, pages: -1 };
  }

  // Parse the xref table: "0 N" then N 20-byte entries.
  const afterXref = text.slice(xrefPos + 4);
  const headerMatch = afterXref.match(/^\s*0\s+(\d+)\s*\n/);
  if (!headerMatch) {
    errors.push('xref table has no "0 N" subsection header');
    return { valid: false, errors, pages: -1 };
  }
  const count = Number(headerMatch[1]);
  const entriesStart = xrefPos + 4 + headerMatch[0].length;
  for (let id = 1; id < count; id++) {
    const entryPos = entriesStart + id * 20;
    const entry = text.slice(entryPos, entryPos + 20);
    const m = entry.match(/^(\d{10}) \d{5} ([nf]) /);
    if (!m) {
      errors.push(`xref entry ${id} is malformed: ${JSON.stringify(entry)}`);
      continue;
    }
    if (m[2] === 'n') {
      const offset = Number(m[1]);
      const expected = `${id} 0 obj`;
      if (text.slice(offset, offset + expected.length) !== expected) {
        errors.push(`object ${id} not found at xref offset ${offset}`);
      }
    }
  }

  const trailerMatch = text.match(/trailer\s*<<([\s\S]*?)>>/);
  if (!trailerMatch || !/\/Root\s+\d+ 0 R/.test(trailerMatch[1])) {
    errors.push('trailer is missing /Root');
  }
  if (!trailerMatch || !/\/Size\s+\d+/.test(trailerMatch[1])) {
    errors.push('trailer is missing /Size');
  }

  const pages = (text.match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length;
  return { valid: errors.length === 0, errors, pages };
}
