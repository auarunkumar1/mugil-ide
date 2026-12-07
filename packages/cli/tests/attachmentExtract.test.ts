import {
  extractDocumentText,
  sniffOfficeMime,
} from '../src/server/attachmentExtract.js';
import { makeDocx, makePdf } from './fixtures/attachmentFixtures.js';

describe('attachment text extraction', () => {
  it('extracts text and page counts from a PDF', async () => {
    const result = await extractDocumentText(makePdf('Hello PDF Phase B'), 'notes.pdf');
    expect(result.kind).toBe('pdf');
    expect(result.text).toContain('Hello PDF Phase B');
    expect(result.totalPages).toBe(1);
    expect(result.parsedPages).toBe(1);
    expect(result.warning).toBeUndefined();
  });

  it('extracts text from a DOCX package', async () => {
    const result = await extractDocumentText(
      await makeDocx('Hello DOCX Phase B'),
      'notes.docx',
    );
    expect(result.kind).toBe('docx');
    expect(result.text).toContain('Hello DOCX Phase B');
  });

  it('caps extracted text at the requested character budget', async () => {
    const result = await extractDocumentText(
      makePdf('This PDF text should be clipped'),
      'long.pdf',
      12,
    );
    expect(result.truncated).toBe(true);
    expect(result.text.length).toBe(12);
  });

  it('sniffs PDF and DOCX magic bytes instead of trusting extensions', async () => {
    expect(sniffOfficeMime(makePdf('magic'), '.pdf')).toBe('application/pdf');
    expect(sniffOfficeMime(await makeDocx('magic'), '.docx')).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    expect(sniffOfficeMime(Buffer.from('not a pdf'), '.pdf')).toBeNull();
    expect(sniffOfficeMime(Buffer.from('not a docx'), '.docx')).toBeNull();
  });
});
