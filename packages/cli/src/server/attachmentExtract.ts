import * as path from 'node:path';

/** Parsing bounds for Phase B office documents. */
export const MAX_PDF_PAGES = 80;
export const MAX_EXTRACTED_CHARS = 200_000;
export const MAX_OFFICE_ATTACHMENT_BYTES = 20 * 1024 * 1024;
const MAX_DOCX_UNCOMPRESSED_BYTES = 100 * 1024 * 1024;

export type ExtractedDocumentKind = 'text' | 'pdf' | 'docx';

export interface ExtractedDocument {
  kind: ExtractedDocumentKind;
  text: string;
  truncated: boolean;
  totalPages?: number;
  parsedPages?: number;
  warning?: string;
}

function clampText(text: string, maxChars: number): { text: string; truncated: boolean } {
  if (text.length <= maxChars) return { text, truncated: false };
  return { text: text.slice(0, maxChars), truncated: true };
}

async function extractPdf(
  buffer: Buffer,
  maxChars: number,
): Promise<ExtractedDocument> {
  if (buffer.length > MAX_OFFICE_ATTACHMENT_BYTES) {
    throw new Error('PDF exceeds the office-document size limit');
  }
  const { PDFParse } = await import('pdf-parse');
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getText({
      first: MAX_PDF_PAGES,
      pageJoiner: '\n\n',
    });
    const totalPages = result.total;
    const parsedPages = result.pages.length;
    const raw = result.text.replaceAll('\u0000', '').trim();
    const clipped = clampText(raw, maxChars);
    const partial = totalPages > parsedPages;
    return {
      kind: 'pdf',
      text: clipped.text,
      truncated: clipped.truncated,
      totalPages,
      parsedPages,
      warning: partial
        ? `Only the first ${parsedPages} of ${totalPages} pages were extracted.`
        : raw.length === 0
          ? 'No extractable text was found (the PDF may be scanned images).'
          : undefined,
    };
  } finally {
    await parser.destroy().catch(() => undefined);
  }
}

/**
 * Reads the ZIP central directory to bound decompressed DOCX size before
 * Mammoth expands it. Returns null for malformed ZIP64/truncated input.
 */
function zipUncompressedBytes(buffer: Buffer): number | null {
  if (buffer.length < 22) return null;
  const minEocd = Math.max(0, buffer.length - 65_557);
  let eocd = -1;
  for (let index = buffer.length - 22; index >= minEocd; index -= 1) {
    if (buffer.readUInt32LE(index) === 0x06054b50) {
      eocd = index;
      break;
    }
  }
  if (eocd < 0) return null;

  const entries = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  // ZIP64 markers cannot be bounded from the classic EOCD; fail closed.
  if (entries === 0xffff || offset === 0xffffffff) return Number.MAX_SAFE_INTEGER;
  let total = 0;
  for (let index = 0; index < entries; index += 1) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== 0x02014b50) {
      return null;
    }
    const uncompressed = buffer.readUInt32LE(offset + 24);
    if (uncompressed === 0xffffffff) return Number.MAX_SAFE_INTEGER;
    total += uncompressed;
    if (total > MAX_DOCX_UNCOMPRESSED_BYTES) return total;
    offset +=
      46 +
      buffer.readUInt16LE(offset + 28) +
      buffer.readUInt16LE(offset + 30) +
      buffer.readUInt16LE(offset + 32);
  }
  return total;
}

async function extractDocx(
  buffer: Buffer,
  maxChars: number,
): Promise<ExtractedDocument> {
  if (buffer.length > MAX_OFFICE_ATTACHMENT_BYTES) {
    throw new Error('DOCX exceeds the office-document size limit');
  }
  const uncompressed = zipUncompressedBytes(buffer);
  if (uncompressed !== null && uncompressed > MAX_DOCX_UNCOMPRESSED_BYTES) {
    throw new Error('DOCX expands beyond the decompressed-size limit');
  }
  const mammoth = await import('mammoth');
  const result = await mammoth.extractRawText({ buffer });
  const raw = result.value.replaceAll('\u0000', '').trim();
  const clipped = clampText(raw, maxChars);
  const warnings = (result.messages || []).map((message) => message.message).filter(Boolean);
  return {
    kind: 'docx',
    text: clipped.text,
    truncated: clipped.truncated,
    warning:
      warnings.length > 0
        ? warnings.slice(0, 3).join('; ')
        : raw.length === 0
          ? 'No extractable text was found in the document.'
          : undefined,
  };
}

/**
 * Extracts bounded plain text from a supported document. PDFs and DOCX files
 * are parsed in-process; nothing is executed. Callers remain responsible for
 * the smaller prompt-context truncation budget.
 */
export async function extractDocumentText(
  buffer: Buffer,
  name: string,
  maxChars = MAX_EXTRACTED_CHARS,
): Promise<ExtractedDocument> {
  const ext = path.extname(name).toLowerCase();
  if (ext === '.pdf') return extractPdf(buffer, maxChars);
  if (ext === '.docx') return extractDocx(buffer, maxChars);
  const raw = buffer.toString('utf8').replace(/^\uFEFF/, '');
  const clipped = clampText(raw, maxChars);
  return { kind: 'text', text: clipped.text, truncated: clipped.truncated };
}

/** Content sniffing for PDF/DOCX. Extensions alone are not trusted. */
export function sniffOfficeMime(buffer: Buffer, ext: string): string | null {
  if (ext === '.pdf' && buffer.subarray(0, 5).toString('latin1') === '%PDF-') {
    return 'application/pdf';
  }
  if (
    ext === '.docx' &&
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  ) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  return null;
}
