import { cleanFileName, detectEvidenceKind } from './evidence-files.js';
import { attachmentDisposition } from './staff-complaints.controller.js';

const bytes = (...values: number[]) => Buffer.from([...values, 0, 0, 0, 0]);

describe('detectEvidenceKind', () => {
  it('recognizes PDF, PNG and JPEG by their first bytes, whatever the name', () => {
    expect(detectEvidenceKind(Buffer.from('%PDF-1.7\n'), 'scan')?.mediaType).toBe(
      'application/pdf',
    );
    expect(
      detectEvidenceKind(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), 'a.jpg')?.mediaType,
    ).toBe('image/png');
    expect(detectEvidenceKind(bytes(0xff, 0xd8, 0xff, 0xe0), 'photo.JPEG')?.mediaType).toBe(
      'image/jpeg',
    );
  });

  it('accepts a ZIP only as a .docx', () => {
    const zip = bytes(0x50, 0x4b, 0x03, 0x04);
    expect(detectEvidenceKind(zip, 'letter.DOCX')?.extensions).toEqual(['.docx']);
    expect(detectEvidenceKind(zip, 'archive.zip')).toBeNull();
  });

  it('refuses anything else, including scripts renamed to .pdf', () => {
    expect(detectEvidenceKind(Buffer.from('<script>alert(1)</script>'), 'x.pdf')).toBeNull();
    expect(detectEvidenceKind(Buffer.from('MZ'), 'setup.exe')).toBeNull();
    expect(detectEvidenceKind(Buffer.alloc(0), 'empty.pdf')).toBeNull();
  });
});

describe('cleanFileName', () => {
  it('drops folders and control characters', () => {
    expect(cleanFileName('C:\\Users\\me\\..\\receipt.pdf')).toBe('receipt.pdf');
    expect(cleanFileName('../../etc/passwd')).toBe('passwd');
    expect(cleanFileName('bad\u0000\nname.png')).toBe('badname.png');
    expect(cleanFileName('   ')).toBe('evidence');
  });
});

describe('attachmentDisposition', () => {
  it('always downloads, and keeps Amharic names in filename*', () => {
    const header = attachmentDisposition('ደረሰኝ "1".pdf');
    expect(header.startsWith('attachment; filename="____ _1_.pdf"')).toBe(true);
    expect(header).toContain(`filename*=UTF-8''${encodeURIComponent('ደረሰኝ')}%20%221%22.pdf`);
  });
});
