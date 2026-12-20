/**
 * The most an upload request may carry, whatever the settings say. The limits that apply are
 * UPLOAD_MAX_FILES and UPLOAD_MAX_FILE_MB, checked by EvidencePolicy; these only bound the memory
 * an upload can take before it is checked.
 */
export const MAX_EVIDENCE_FILES = 10;
export const MAX_EVIDENCE_FILE_BYTES = 50 * 1024 * 1024;

/** The file types the system understands; UPLOAD_FILE_TYPES picks which are accepted. */
export const FILE_TYPES = ['pdf', 'jpg', 'png', 'docx'] as const;
export type FileType = (typeof FILE_TYPES)[number];

export const FILE_TYPE_EXTENSIONS: Record<FileType, string[]> = {
  pdf: ['.pdf'],
  jpg: ['.jpg', '.jpeg'],
  png: ['.png'],
  docx: ['.docx'],
};
export const FILE_TYPE_NAMES: Record<FileType, string> = {
  pdf: 'PDF',
  jpg: 'JPG',
  png: 'PNG',
  docx: 'Word (.docx)',
};

export interface EvidenceKind {
  type: FileType;
  mediaType: string;
  extensions: readonly string[];
}

const PDF: EvidenceKind = { type: 'pdf', mediaType: 'application/pdf', extensions: ['.pdf'] };
const PNG: EvidenceKind = { type: 'png', mediaType: 'image/png', extensions: ['.png'] };
const JPEG: EvidenceKind = {
  type: 'jpg',
  mediaType: 'image/jpeg',
  extensions: ['.jpg', '.jpeg'],
};
const DOCX: EvidenceKind = {
  type: 'docx',
  mediaType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  extensions: ['.docx'],
};

const startsWith = (bytes: Buffer, signature: number[]) =>
  bytes.length >= signature.length && signature.every((byte, i) => bytes[i] === byte);

/**
 * What a file really is, judged by its first bytes, not by the name or type the browser sent.
 * Only PDF, PNG, JPEG and Word (.docx) files are accepted; anything else is null. A .docx is a
 * ZIP archive, so a ZIP is accepted only under a .docx name.
 */
export function detectEvidenceKind(bytes: Buffer, fileName: string): EvidenceKind | null {
  const name = fileName.toLowerCase();
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return PDF; // %PDF-
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return PNG;
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return JPEG;
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) && name.endsWith('.docx')) return DOCX;
  return null;
}

/**
 * The name to show staff: no folders, no control characters, at most 255 characters. The file is
 * never stored or served under this name.
 */
export function cleanFileName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return (cleaned || 'evidence').slice(0, 255);
}
