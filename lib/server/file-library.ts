/**
 * User File Library (Jenni-style uploaded PDF/DOCX/TXT/MD sources + RAG chunking).
 *
 * Extracts clean text from uploaded documents using pure Node.js (zero native binaries),
 * splits into overlapping semantic chunks, and retrieves the most relevant passages
 * when the teacher writes, chats, or generates exams.
 */
import zlib from 'node:zlib';
import { query, queryOne } from '@/lib/server/db';
import { HttpError } from '@/lib/server/http';

export type LibraryChunk = {
  index: number;
  text: string;
};

export type UserLibraryFileSummary = {
  id: string;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  folder: string;
  subject: string;
  summary: string;
  chunkCount: number;
  createdAt: string;
};

export type UserLibraryFileDetail = UserLibraryFileSummary & {
  fullText: string;
  chunks: LibraryChunk[];
};

const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB
const MAX_TEXT_CHARS = 350_000;
const CHUNK_SIZE = 950;
const CHUNK_OVERLAP = 140;

function normalizeVi(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function decodeXmlEntities(xml: string): string {
  return xml
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, h) => String.fromCodePoint(parseInt(h, 16)));
}

/**
 * Minimal pure-Node ZIP entry extractor for `.docx` (`word/document.xml`).
 */
function extractZipEntry(buf: Buffer, targetName: string): Buffer | null {
  // Scan End of Central Directory (0x06054b50) from the tail
  let eocdOffset = -1;
  const minOffset = Math.max(0, buf.length - 65_557);
  for (let i = buf.length - 22; i >= minOffset; i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return null;

  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const cdSize = buf.readUInt32LE(eocdOffset + 12);
  let pos = cdOffset;
  const cdEnd = Math.min(buf.length, cdOffset + cdSize);

  while (pos + 46 <= cdEnd) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) break;
    const method = buf.readUInt16LE(pos + 10);
    const compSize = buf.readUInt32LE(pos + 20);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localHeaderOffset = buf.readUInt32LE(pos + 42);
    const entryName = buf.toString('utf8', pos + 46, pos + 46 + nameLen);

    if (entryName === targetName) {
      if (localHeaderOffset + 30 > buf.length || buf.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
        return null;
      }
      const lhNameLen = buf.readUInt16LE(localHeaderOffset + 26);
      const lhExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
      const compressed = buf.subarray(dataStart, dataStart + compSize);
      if (method === 0) return compressed;
      if (method === 8) return zlib.inflateRawSync(compressed);
      return null;
    }

    pos += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

function extractTextFromDocx(buf: Buffer): string {
  const xmlBuf = extractZipEntry(buf, 'word/document.xml');
  if (!xmlBuf) return '';
  const xml = xmlBuf.toString('utf8');
  const text = xml
    .replace(/<\/w:p>/g, '\n')
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<[^>]+>/g, '');
  return decodeXmlEntities(text)
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function decodePdfLiteralString(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    const next = raw[i + 1];
    if (next === undefined) break;
    i += 1;
    if (next === 'n') out += '\n';
    else if (next === 'r') out += '\r';
    else if (next === 't') out += '\t';
    else if (next === 'b') out += '\b';
    else if (next === 'f') out += '\f';
    else if (next === '(' || next === ')' || next === '\\') out += next;
    else if (/[0-7]/.test(next)) {
      const oct = raw.slice(i, i + 3).match(/^[0-7]{1,3}/)?.[0] ?? next;
      out += String.fromCharCode(parseInt(oct, 8));
      i += oct.length - 1;
    } else {
      out += next;
    }
  }
  return out;
}

function extractTextFromPdfBuffer(buf: Buffer): string {
  const raw = buf.toString('latin1');
  const pieces: string[] = [];

  const collectTextOperators = (streamText: string) => {
    // Match BT ... ET text blocks
    const btBlocks = streamText.match(/BT[\s\S]*?ET/g) ?? [streamText];
    for (const block of btBlocks) {
      const literals = block.match(/\((?:\\.|[^\\()])*\)\s*(?:Tj|'|")/g);
      if (literals) {
        for (const lit of literals) {
          const inner = lit.replace(/\)\s*(?:Tj|'|")$/, '').slice(1);
          const decoded = decodePdfLiteralString(inner).trim();
          if (decoded) pieces.push(decoded);
        }
      }
      const arrays = block.match(/\[(?:[^\[\]]|\((?:\\.|[^\\()])*\))*\]\s*TJ/g);
      if (arrays) {
        for (const arr of arrays) {
          const parts = arr.match(/\((?:\\.|[^\\()])*\)/g) ?? [];
          const joined = parts.map((p) => decodePdfLiteralString(p.slice(1, -1))).join('');
          if (joined.trim()) pieces.push(joined.trim());
        }
      }
    }
  };

  // Decompress FlateDecode streams when present
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  let foundStreams = false;
  while ((match = streamRe.exec(raw)) !== null) {
    foundStreams = true;
    const rawStream = Buffer.from(match[1], 'latin1');
    try {
      const inflated = zlib.inflateSync(rawStream);
      collectTextOperators(inflated.toString('utf8'));
    } catch {
      collectTextOperators(match[1]);
    }
    if (pieces.join(' ').length > MAX_TEXT_CHARS) break;
  }

  if (!foundStreams) {
    collectTextOperators(raw);
  }

  return pieces
    .join(' ')
    .replace(/[^\S\n]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function extractTextFromUploadedFile(
  buffer: Buffer,
  fileName: string,
  mimeType: string,
): { text: string; needsOcrFallback: boolean } {
  if (buffer.length > MAX_FILE_BYTES) {
    throw new HttpError(413, 'Dung lượng tệp vượt quá giới hạn 25 MB.', 'FILE_TOO_LARGE');
  }
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.docx') || mimeType.includes('wordprocessingml')) {
    const text = extractTextFromDocx(buffer);
    return { text: text.slice(0, MAX_TEXT_CHARS), needsOcrFallback: !text.trim() };
  }
  if (lower.endsWith('.pdf') || mimeType === 'application/pdf') {
    const text = extractTextFromPdfBuffer(buffer);
    return { text: text.slice(0, MAX_TEXT_CHARS), needsOcrFallback: text.trim().length < 40 };
  }
  if (
    lower.endsWith('.txt') ||
    lower.endsWith('.md') ||
    lower.endsWith('.csv') ||
    lower.endsWith('.json') ||
    mimeType.startsWith('text/')
  ) {
    const text = buffer.toString('utf8').replace(/\r\n?/g, '\n').trim();
    return { text: text.slice(0, MAX_TEXT_CHARS), needsOcrFallback: false };
  }
  if (lower.endsWith('.html') || lower.endsWith('.htm') || mimeType === 'text/html') {
    const text = buffer
      .toString('utf8')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return { text: text.slice(0, MAX_TEXT_CHARS), needsOcrFallback: false };
  }
  throw new HttpError(
    400,
    'Định dạng chưa hỗ trợ. Vui lòng chọn tệp .pdf, .docx, .txt, .md hoặc .csv.',
    'UNSUPPORTED_FILE_TYPE',
  );
}

export function chunkLibraryText(fullText: string): LibraryChunk[] {
  const clean = fullText.replace(/\r\n?/g, '\n').trim();
  if (!clean) return [];
  const paragraphs = clean.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const chunks: LibraryChunk[] = [];
  let current = '';

  for (const para of paragraphs) {
    if ((current ? current.length + 2 + para.length : para.length) <= CHUNK_SIZE) {
      current = current ? `${current}\n\n${para}` : para;
      continue;
    }
    if (current) {
      chunks.push({ index: chunks.length, text: current });
      const tail = current.slice(-CHUNK_OVERLAP).trim();
      current = tail ? `${tail}\n${para}` : para;
    } else {
      // Single very long paragraph: slice cleanly
      for (let pos = 0; pos < para.length && chunks.length < 220; pos += CHUNK_SIZE - CHUNK_OVERLAP) {
        chunks.push({ index: chunks.length, text: para.slice(pos, pos + CHUNK_SIZE) });
      }
      current = '';
    }
    if (chunks.length >= 220) break;
  }
  if (current && chunks.length < 220) {
    chunks.push({ index: chunks.length, text: current });
  }
  return chunks;
}

export async function createUserLibraryFile(input: {
  ownerId: string;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  folder?: string;
  subject?: string;
  fullText: string;
}): Promise<UserLibraryFileSummary> {
  const chunks = chunkLibraryText(input.fullText);
  const summary = input.fullText.replace(/\s+/g, ' ').trim().slice(0, 220);
  const row = await queryOne<{
    id: string;
    title: string;
    file_name: string;
    mime_type: string;
    size_bytes: number;
    folder: string;
    subject: string;
    summary: string;
    chunk_count: number;
    created_at: string;
  }>(
    `insert into user_library_files
       (owner_id, title, file_name, mime_type, size_bytes, folder, subject, summary, full_text, chunks, chunk_count)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11)
     returning id, title, file_name, mime_type, size_bytes, folder, subject, summary, chunk_count, created_at`,
    [
      input.ownerId,
      input.title.trim().slice(0, 180) || input.fileName,
      input.fileName.slice(0, 200),
      input.mimeType.slice(0, 120),
      Math.max(0, Math.round(input.sizeBytes)),
      (input.folder ?? 'Chung').trim().slice(0, 80) || 'Chung',
      (input.subject ?? '').trim().slice(0, 80),
      summary,
      input.fullText.slice(0, MAX_TEXT_CHARS),
      JSON.stringify(chunks),
      chunks.length,
    ],
  );
  if (!row) throw new Error('Không lưu được tài liệu vào kho.');
  return {
    id: row.id,
    title: row.title,
    fileName: row.file_name,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    folder: row.folder,
    subject: row.subject,
    summary: row.summary,
    chunkCount: Number(row.chunk_count),
    createdAt: row.created_at,
  };
}

export async function listUserLibraryFiles(
  ownerId: string,
  searchQuery?: string,
): Promise<UserLibraryFileSummary[]> {
  const q = searchQuery?.trim() ?? '';
  const rows = await query<{
    id: string;
    title: string;
    file_name: string;
    mime_type: string;
    size_bytes: number;
    folder: string;
    subject: string;
    summary: string;
    chunk_count: number;
    created_at: string;
  }>(
    q
      ? `select id, title, file_name, mime_type, size_bytes, folder, subject, summary, chunk_count, created_at
           from user_library_files
          where owner_id = $1 and (title ilike $2 or file_name ilike $2 or folder ilike $2 or summary ilike $2)
          order by created_at desc
          limit 100`
      : `select id, title, file_name, mime_type, size_bytes, folder, subject, summary, chunk_count, created_at
           from user_library_files
          where owner_id = $1
          order by created_at desc
          limit 100`,
    q ? [ownerId, `%${q}%`] : [ownerId],
  );
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    fileName: r.file_name,
    mimeType: r.mime_type,
    sizeBytes: Number(r.size_bytes),
    folder: r.folder,
    subject: r.subject,
    summary: r.summary,
    chunkCount: Number(r.chunk_count),
    createdAt: r.created_at,
  }));
}

export async function getUserLibraryFileDetail(
  ownerId: string,
  fileId: string,
): Promise<UserLibraryFileDetail | null> {
  const row = await queryOne<{
    id: string;
    title: string;
    file_name: string;
    mime_type: string;
    size_bytes: number;
    folder: string;
    subject: string;
    summary: string;
    full_text: string;
    chunks: LibraryChunk[];
    chunk_count: number;
    created_at: string;
  }>(
    `select id, title, file_name, mime_type, size_bytes, folder, subject, summary, full_text, chunks, chunk_count, created_at
       from user_library_files
      where id = $1 and owner_id = $2`,
    [fileId, ownerId],
  );
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    fileName: row.file_name,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    folder: row.folder,
    subject: row.subject,
    summary: row.summary,
    fullText: row.full_text,
    chunks: Array.isArray(row.chunks) ? row.chunks : [],
    chunkCount: Number(row.chunk_count),
    createdAt: row.created_at,
  };
}

export async function updateUserLibraryFile(
  ownerId: string,
  fileId: string,
  patch: { title?: string; folder?: string; subject?: string },
): Promise<boolean> {
  const row = await queryOne<{ id: string }>(
    `update user_library_files
        set title = coalesce($3, title),
            folder = coalesce($4, folder),
            subject = coalesce($5, subject),
            updated_at = now()
      where id = $1 and owner_id = $2
      returning id`,
    [
      fileId,
      ownerId,
      patch.title?.trim() ? patch.title.trim().slice(0, 180) : null,
      patch.folder?.trim() ? patch.folder.trim().slice(0, 80) : null,
      patch.subject !== undefined ? patch.subject.trim().slice(0, 80) : null,
    ],
  );
  return Boolean(row);
}

export async function deleteUserLibraryFile(ownerId: string, fileId: string): Promise<boolean> {
  const row = await queryOne<{ id: string }>(
    `delete from user_library_files where id = $1 and owner_id = $2 returning id`,
    [fileId, ownerId],
  );
  return Boolean(row);
}

/**
 * Jenni-style RAG retrieval: finds the most relevant chunks across selected
 * user library files (or all user files if `fileIds` is empty) for a prompt.
 */
export async function retrieveRelevantLibraryChunks(
  ownerId: string,
  fileIds: string[],
  queryText: string,
  maxChunks = 8,
): Promise<Array<{ fileId: string; title: string; chunkIndex: number; text: string; score: number }>> {
  const cleanIds = fileIds.filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  const rows = await query<{ id: string; title: string; chunks: LibraryChunk[] }>(
    cleanIds.length > 0
      ? `select id, title, chunks from user_library_files where owner_id = $1 and id = any($2::uuid[])`
      : `select id, title, chunks from user_library_files where owner_id = $1 order by created_at desc limit 12`,
    cleanIds.length > 0 ? [ownerId, cleanIds] : [ownerId],
  );
  if (!rows.length) return [];

  const qNorm = normalizeVi(queryText);
  const qTokens = Array.from(new Set(qNorm.split(' ').filter((t) => t.length >= 2)));

  const scored: Array<{ fileId: string; title: string; chunkIndex: number; text: string; score: number }> = [];
  for (const row of rows) {
    const chunks = Array.isArray(row.chunks) ? row.chunks : [];
    for (const ch of chunks) {
      const cNorm = normalizeVi(ch.text);
      let hits = 0;
      for (const tok of qTokens) {
        if (cNorm.includes(tok)) hits += 1;
      }
      // Small lead-chunk prior when user asks broadly ("dựa vào tài liệu này")
      const leadBonus = ch.index < 2 ? 0.15 : 0;
      const score = (qTokens.length > 0 ? hits / qTokens.length : 0) + leadBonus;
      scored.push({
        fileId: row.id,
        title: row.title,
        chunkIndex: ch.index,
        text: ch.text,
        score,
      });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.chunkIndex - b.chunkIndex);
  return scored.slice(0, maxChunks);
}

export async function buildLibraryContextNotes(
  ownerId: string,
  fileIds: unknown,
  queryText: string,
  maxChunks = 8,
): Promise<string[]> {
  if (!Array.isArray(fileIds) || fileIds.length === 0) return [];
  const cleanIds = fileIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
  if (!cleanIds.length) return [];
  const chunks = await retrieveRelevantLibraryChunks(ownerId, cleanIds, queryText, maxChunks);
  if (!chunks.length) return [];
  return chunks.map(
    (c) => `[Tài liệu: ${c.title} · Đoạn ${c.chunkIndex + 1}]\n${c.text}`,
  );
}
