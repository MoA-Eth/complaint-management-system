import { crc32 } from 'node:zlib';

/** A report: a title, a few heading lines, then a table. */
export interface ReportDocument {
  title: string;
  heading: string[];
  columns: string[];
  rows: (string | number)[][];
}

/** "A", "B", ... "Z", "AA": a spreadsheet column letter. */
const columnLetter = (index: number): string =>
  (index >= 26 ? columnLetter(Math.floor(index / 26) - 1) : '') +
  String.fromCharCode(65 + (index % 26));

/** Drops characters XML 1.0 does not allow: controls other than tab, line feed and return. */
function withoutControls(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0x20 || code === 0x09 || code === 0x0a || code === 0x0d) out += text[i];
  }
  return out;
}

const xml = (text: string) =>
  withoutControls(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

/** A spreadsheet cell; text that looks like a formula stays text (inline strings never run). */
const cell = (ref: string, value: string | number, style = 0) =>
  typeof value === 'number'
    ? `<c r="${ref}" s="${style}"><v>${value}</v></c>`
    : `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;

/**
 * The report as an Excel workbook (.xlsx): one sheet with the title and heading lines on top, then
 * the table with a bold header row. Written by hand (an .xlsx file is a zip of a few XML files)
 * so no spreadsheet library is needed.
 */
export function toXlsx(doc: ReportDocument): Buffer {
  const line = (r: number, values: (string | number)[], style = 0) =>
    `<row r="${r}">${values.map((v, c) => cell(`${columnLetter(c)}${r}`, v, style)).join('')}</row>`;
  const top = [doc.title, ...doc.heading];
  const headerRow = top.length + 2;
  const rows = [
    ...top.map((text, i) => line(i + 1, [text], i === 0 ? 1 : 0)),
    line(headerRow, doc.columns, 1),
    ...doc.rows.map((values, i) => line(headerRow + 1 + i, values)),
  ];
  // Wide enough for the longest entry in each column, within reason.
  const widths = doc.columns.map((name, c) =>
    Math.min(48, Math.max(10, name.length, ...doc.rows.map((r) => String(r[c] ?? '').length)) + 2),
  );
  const cols = widths
    .map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`)
    .join('');
  const files: [string, string][] = [
    [
      '[Content_Types].xml',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        '</Types>',
    ],
    [
      '_rels/.rels',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>',
    ],
    [
      'xl/workbook.xml',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        `<sheets><sheet name="${xml(doc.title.slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets>` +
        '</workbook>',
    ],
    [
      'xl/_rels/workbook.xml.rels',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        '</Relationships>',
    ],
    [
      'xl/styles.xml',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
        '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
        '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
        '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
        '</styleSheet>',
    ],
    [
      'xl/worksheets/sheet1.xml',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        // The header row stays in view while scrolling.
        `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${headerRow}" topLeftCell="A${headerRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
        `<cols>${cols}</cols>` +
        `<sheetData>${rows.join('')}</sheetData>` +
        '</worksheet>',
    ],
  ];
  return zip(files.map(([name, text]) => [name, Buffer.from(text, 'utf8')]));
}

/** A zip archive with the files stored uncompressed (enough for a small workbook). */
function zip(files: [string, Buffer][]): Buffer {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  // 1 January 2026, 00:00, in MS-DOS format: a fixed date keeps identical reports identical.
  const dosTime = 0;
  const dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;
  for (const [name, data] of files) {
    const fileName = Buffer.from(name, 'utf8');
    const crc = crc32(data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0x0800, 6); // file names are UTF-8
    header.writeUInt16LE(0, 8); // stored
    header.writeUInt16LE(dosTime, 10);
    header.writeUInt16LE(dosDate, 12);
    header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(data.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(fileName.length, 26);
    header.writeUInt16LE(0, 28);
    local.push(header, fileName, data);

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt16LE(0, 10);
    entry.writeUInt16LE(dosTime, 12);
    entry.writeUInt16LE(dosDate, 14);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(fileName.length, 28);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, fileName);
    offset += header.length + fileName.length + data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}

/** Text for the PDF's built-in Helvetica font, which covers Latin characters only. */
const pdfText = (text: string) =>
  text
    .normalize('NFC')
    .replaceAll(/[^ -~ -ÿ]/g, '?')
    .replaceAll('\\', '\\\\')
    .replaceAll('(', '\\(')
    .replaceAll(')', '\\)');

/**
 * The report as a landscape A4 PDF: the title and heading lines, then the table, over as many
 * pages as it needs, with the header row repeated on each. Written by hand with the built-in
 * Helvetica font, so no PDF library is needed.
 */
export function toPdf(doc: ReportDocument): Buffer {
  const WIDTH = 842;
  const HEIGHT = 595;
  const LEFT = 36;
  const RIGHT = WIDTH - 36;
  const ROW = 15;
  const SIZE = 8.5;
  // Column widths in points, shared out by how long each column's entries are.
  const weights = doc.columns.map((name, c) =>
    Math.min(40, Math.max(name.length, ...doc.rows.map((r) => String(r[c] ?? '').length), 6)),
  );
  const total = weights.reduce((sum, w) => sum + w, 0);
  const xs: number[] = [];
  weights.reduce((x, w) => (xs.push(x), x + ((RIGHT - LEFT) * w) / total), LEFT);
  // Roughly how many characters fit in a column at this font size.
  const fits = (c: number) =>
    Math.max(4, Math.floor(((c + 1 < xs.length ? xs[c + 1] : RIGHT) - xs[c] - 6) / (SIZE * 0.5)));
  const clip = (value: string | number, c: number) => {
    const text = String(value);
    return text.length > fits(c) ? `${text.slice(0, fits(c) - 3)}...` : text;
  };

  const pages: string[][] = [];
  let lines: string[] = [];
  let y = HEIGHT - 44;
  const text = (font: 'F1' | 'F2', size: number, x: number, at: number, value: string) =>
    lines.push(`BT /${font} ${size} Tf ${x.toFixed(1)} ${at} Td (${pdfText(value)}) Tj ET`);
  const header = () => {
    doc.columns.forEach((name, c) => text('F2', SIZE, xs[c], y, name));
    lines.push(`0.6 w ${LEFT} ${y - 5} m ${RIGHT} ${y - 5} l S`);
    y -= ROW + 2;
  };

  text('F2', 16, LEFT, y, doc.title);
  y -= 22;
  for (const line of doc.heading) {
    text('F1', 10, LEFT, y, line);
    y -= 14;
  }
  y -= 10;
  header();
  for (const row of doc.rows) {
    if (y < 40) {
      pages.push(lines);
      lines = [];
      y = HEIGHT - 44;
      header();
    }
    row.forEach((value, c) => text('F1', SIZE, xs[c], y, clip(value, c)));
    y -= ROW;
  }
  if (doc.rows.length === 0)
    text('F1', 10, LEFT, y, 'No cases match this period and these filters.');
  pages.push(lines);

  // Objects: 1 catalog, 2 page list, 3 and 4 fonts, then a page and its content for each page.
  const pageIds = pages.map((_, i) => 5 + i * 2);
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  ];
  pages.forEach((page, i) => {
    const footer = `BT /F1 8 Tf ${RIGHT - 60} 20 Td (${pdfText(`Page ${i + 1} of ${pages.length}`)}) Tj ET`;
    const content = [...page, footer].join('\n');
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${WIDTH} ${HEIGHT}] ` +
        `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageIds[i] + 1} 0 R >>`,
      `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`,
    );
  });
  let body = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((object, i) => {
    offsets.push(Buffer.byteLength(body, 'latin1'));
    body += `${i + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(body, 'latin1');
  body +=
    `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` +
    offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('') +
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}
