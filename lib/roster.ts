const LEADING_CODE = /^([A-Za-z0-9._-]{2,20})\s+(\S.*)$/;

const HEADER_TOKENS = new Set([
  'stt',
  'no',
  '#',
  'sbd',
  'ma',
  'ma sv',
  'masv',
  'mssv',
  'ma hs',
  'mahs',
  'sbd / ma',
  'sbd / ma sv',
  'sbd/ma',
  'so bao danh',
  'ma sinh vien',
  'ma hoc sinh',
  'code',
  'id',
  'ho ten',
  'ho va ten',
  'ten',
  'ho lot',
  'hoc sinh',
  'sinh vien',
  'hoc vien',
  'name',
  'full name',
  'student',
  'student name',
]);

function normalizeToken(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function isHeaderRow(cells: string[]): boolean {
  if (!cells.length) return true;
  const nonEmpty = cells.map(normalizeToken).filter(Boolean);
  if (!nonEmpty.length) return true;
  const matched = nonEmpty.filter((cell) => HEADER_TOKENS.has(cell)).length;
  return matched >= Math.min(2, nonEmpty.length) && matched / nonEmpty.length >= 0.5;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes && ch === delimiter) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function looksLikeStudentCode(val: string): boolean {
  const s = val.trim();
  if (!s || s.length > 24 || /\s/.test(s)) return false;
  return /\d/.test(s);
}

/**
 * Parses rows from pasted Excel/CSV/TSV text or spreadsheet cells.
 * Automatically skips Vietnamese/English header rows and supports:
 * - "09001 Nguyễn Văn An"
 * - "09001, Nguyễn Văn An" / tab-separated columns
 * - "1, 09001, Nguyễn Văn An" (STT + SBD/MSSV + Họ và tên)
 * - "09001, Nguyễn Văn, An" (SBD + Họ đệm + Tên)
 * - Plain names (one per line)
 */
export function parseRosterRows(rows: string[][]): Array<{ code?: string; name: string }> {
  const result: Array<{ code?: string; name: string }> = [];

  for (let idx = 0; idx < rows.length; idx += 1) {
    const cells = rows[idx]!.map((c) => c.trim()).filter(Boolean);
    if (!cells.length) continue;
    if (idx === 0 && isHeaderRow(cells)) continue;

    if (cells.length >= 3) {
      // Case A: [STT, SBD/MSSV, Họ tên...]
      if (/^\d{1,4}$/.test(cells[0]!) && looksLikeStudentCode(cells[1]!)) {
        const name = cells.slice(2).join(' ').trim();
        if (name) {
          result.push({ code: cells[1]!, name });
          continue;
        }
      }
      // Case B: [STT, Họ đệm, Tên] (no SBD column)
      if (/^\d{1,4}$/.test(cells[0]!) && !looksLikeStudentCode(cells[1]!)) {
        const name = cells.slice(1).join(' ').trim();
        if (name) {
          result.push({ name });
          continue;
        }
      }
      // Case C: [SBD/MSSV, Họ đệm, Tên]
      if (looksLikeStudentCode(cells[0]!)) {
        const name = cells.slice(1).join(' ').trim();
        if (name) {
          result.push({ code: cells[0]!, name });
          continue;
        }
      }
      result.push({ name: cells.join(' ') });
      continue;
    }

    if (cells.length === 2) {
      // [SBD/MSSV, Họ tên] vs [Họ đệm, Tên]
      if (looksLikeStudentCode(cells[0]!)) {
        result.push({ code: cells[0]!, name: cells[1]! });
      } else if (looksLikeStudentCode(cells[1]!)) {
        result.push({ code: cells[1]!, name: cells[0]! });
      } else {
        result.push({ name: `${cells[0]!} ${cells[1]!}`.trim() });
      }
      continue;
    }

    const single = cells[0]!;
    const match = LEADING_CODE.exec(single);
    if (match && looksLikeStudentCode(match[1]!)) {
      result.push({ code: match[1]!, name: match[2]!.trim() });
    } else if (!isHeaderRow([single])) {
      result.push({ name: single });
    }
  }

  return result.filter((s) => s.name.trim().length > 0);
}

export function parseRosterLines(text: string): Array<{ code?: string; name: string }> {
  const cleaned = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = cleaned
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) return [];

  const rows = lines.map((line) => {
    if (line.includes('\t')) return splitCsvLine(line, '\t');
    if (line.includes(';')) return splitCsvLine(line, ';');
    if (line.includes(',')) return splitCsvLine(line, ',');
    if (/\s{2,}/.test(line)) return line.split(/\s{2,}/).map((p) => p.trim());
    return [line];
  });

  return parseRosterRows(rows);
}

// ---------------------------------------------------------------------------
// Zero-dependency XLSX (Office Open XML) reader & writer for browser
// ---------------------------------------------------------------------------

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i]!;
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipStore(entries: Array<{ name: string; data: Uint8Array }>): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data;
    const checksum = crc32(data);

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // STORE
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);

    localParts.push(local, data);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length + data.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const total = offset + centralSize + eocd.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(colIndex: number): string {
  let n = colIndex + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/** Builds a clean Excel .xlsx Blob from string rows (first row styled bold). */
export function buildRosterXlsxBlob(
  rows: string[][],
  sheetName = 'DanhSach',
  colWidths?: number[],
): Blob {
  const encoder = new TextEncoder();
  const sheetRowsXml = rows
    .map((cells, rowIdx) => {
      const r = rowIdx + 1;
      const styleAttr = rowIdx === 0 ? ' s="1"' : '';
      const cellsXml = cells
        .map(
          (val, colIdx) =>
            `<c r="${colLetter(colIdx)}${r}" t="inlineStr"${styleAttr}><is><t>${escapeXml(val)}</t></is></c>`,
        )
        .join('');
      return `<row r="${r}">${cellsXml}</row>`;
    })
    .join('');

  const widths = colWidths?.length ? colWidths : [18, 34];
  const colsXml = widths
    .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
    .join('');

  const files: Array<{ name: string; xml: string }> = [
    {
      name: '[Content_Types].xml',
      xml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    },
    {
      name: '_rels/.rels',
      xml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: 'xl/workbook.xml',
      xml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${escapeXml(sheetName.slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      xml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    },
    {
      name: 'xl/styles.xml',
      xml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>`,
    },
    {
      name: 'xl/worksheets/sheet1.xml',
      xml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${colsXml}</cols><sheetData>${sheetRowsXml}</sheetData></worksheet>`,
    },
  ];

  const zipBytes = buildZipStore(files.map((f) => ({ name: f.name, data: encoder.encode(f.xml) })));
  return new Blob([zipBytes as unknown as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export function downloadXlsxSheet(opts: {
  rows: string[][];
  sheetName: string;
  filename: string;
  colWidths?: number[];
}) {
  const blob = buildRosterXlsxBlob(opts.rows, opts.sheetName, opts.colWidths);
  triggerDownload(blob, opts.filename.endsWith('.xlsx') ? opts.filename : `${opts.filename}.xlsx`);
}

export function classifyScoreRank(score: number | null | undefined, totalPoints = 10): string {
  if (score === null || score === undefined || !Number.isFinite(score)) return '';
  const scale = totalPoints > 0 ? totalPoints : 10;
  const pct = score / scale;
  if (pct >= 0.8) return 'Giỏi';
  if (pct >= 0.65) return 'Khá';
  if (pct >= 0.5) return 'Đạt';
  return 'Chưa đạt';
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const SAMPLE_ROSTER_ROWS: string[][] = [
  ['SBD / Mã SV', 'Họ và tên'],
  ['001', 'Nguyễn Văn An'],
  ['002', 'Trần Minh Anh'],
  ['003', 'Lê Quốc Bảo'],
];

export function downloadRosterTemplateXlsx() {
  const blob = buildRosterXlsxBlob(SAMPLE_ROSTER_ROWS, 'MauDanhSach');
  triggerDownload(blob, 'mau-danh-sach-lop.xlsx');
}

export function downloadRosterTemplateCsv() {
  const csv = `\uFEFF${SAMPLE_ROSTER_ROWS.map((r) => r.join(',')).join('\r\n')}\r\n`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  triggerDownload(blob, 'mau-danh-sach-lop.csv');
}

export function downloadClassRosterXlsx(
  className: string,
  students: Array<{ code?: string | null; name: string }>,
) {
  const rows: string[][] = [
    ['SBD / Mã SV', 'Họ và tên'],
    ...students.map((s) => [s.code ?? '', s.name]),
  ];
  const safeName =
    className
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase() || 'lop';
  triggerDownload(buildRosterXlsxBlob(rows, 'DanhSach'), `danh-sach-${safeName}.xlsx`);
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Trình duyệt không hỗ trợ giải nén .xlsx, vui lòng lưu dưới dạng .csv hoặc dán trực tiếp.');
  }
  const stream = new Blob([data as unknown as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const buf = await new Response(stream).arrayBuffer();
  return new Uint8Array(buf);
}

async function unzipXmlEntries(buffer: ArrayBuffer): Promise<Map<string, string>> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const decoder = new TextDecoder('utf-8');
  const entries = new Map<string, string>();

  // Locate End of Central Directory (0x06054b50)
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error('Tệp Excel (.xlsx) không hợp lệ.');

  const cdEntries = view.getUint16(eocdOffset + 10, true);
  let ptr = view.getUint32(eocdOffset + 16, true);

  for (let i = 0; i < cdEntries; i += 1) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localOffset = view.getUint32(ptr + 42, true);
    const name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;

    if (
      name === 'xl/sharedStrings.xml' ||
      /^xl\/worksheets\/sheet\d+\.xml$/i.test(name)
    ) {
      const lNameLen = view.getUint16(localOffset + 26, true);
      const lExtraLen = view.getUint16(localOffset + 28, true);
      const dataStart = localOffset + 30 + lNameLen + lExtraLen;
      const slice = bytes.subarray(dataStart, dataStart + compSize);
      const raw = method === 0 ? slice : method === 8 ? await inflateRaw(slice) : null;
      if (raw) entries.set(name, decoder.decode(raw));
    }
  }

  return entries;
}

function colRefToIndex(ref: string): number {
  const letters = /^[A-Z]+/i.exec(ref)?.[0]?.toUpperCase() ?? '';
  let idx = 0;
  for (let i = 0; i < letters.length; i += 1) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

/**
 * Parses an uploaded .xlsx, .csv, .tsv, or .txt roster file into students.
 */
export async function parseRosterFile(file: File): Promise<Array<{ code?: string; name: string }>> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.xlsx')) {
    const entries = await unzipXmlEntries(await file.arrayBuffer());
    const parser = new DOMParser();

    const sharedStrings: string[] = [];
    const ssXml = entries.get('xl/sharedStrings.xml');
    if (ssXml) {
      const ssDoc = parser.parseFromString(ssXml, 'application/xml');
      for (const si of Array.from(ssDoc.getElementsByTagName('si'))) {
        const text = Array.from(si.getElementsByTagName('t'))
          .map((t) => t.textContent ?? '')
          .join('');
        sharedStrings.push(text);
      }
    }

    const sheetKey =
      entries.get('xl/worksheets/sheet1.xml') !== undefined
        ? 'xl/worksheets/sheet1.xml'
        : Array.from(entries.keys()).find((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k));
    if (!sheetKey) throw new Error('Không tìm thấy trang tính nào trong tệp Excel.');

    const sheetDoc = parser.parseFromString(entries.get(sheetKey)!, 'application/xml');
    const rows: string[][] = [];
    for (const rowEl of Array.from(sheetDoc.getElementsByTagName('row'))) {
      const cells: string[] = [];
      for (const c of Array.from(rowEl.getElementsByTagName('c'))) {
        const ref = c.getAttribute('r') ?? '';
        const colIdx = ref ? colRefToIndex(ref) : cells.length;
        const type = c.getAttribute('t');
        let val = '';
        if (type === 's') {
          const idx = Number(c.getElementsByTagName('v')[0]?.textContent ?? -1);
          val = sharedStrings[idx] ?? '';
        } else if (type === 'inlineStr') {
          val = Array.from(c.getElementsByTagName('t'))
            .map((t) => t.textContent ?? '')
            .join('');
        } else {
          val = c.getElementsByTagName('v')[0]?.textContent ?? '';
        }
        cells[colIdx] = val.trim();
      }
      rows.push(cells.map((v) => v ?? ''));
    }
    return parseRosterRows(rows);
  }

  const text = await file.text();
  return parseRosterLines(text);
}

/** Converts parsed students back into clean tab-separated text for textarea preview/editing. */
export function formatRosterPreviewText(students: Array<{ code?: string; name: string }>): string {
  return students.map((s) => (s.code ? `${s.code}\t${s.name}` : s.name)).join('\n');
}
