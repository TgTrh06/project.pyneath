import { ALLOWED_UPLOAD_EXTENSIONS } from './reconciliation';

export function isSafeZipEntryName(entryName: string): boolean {
  if (!entryName || entryName.includes('\0')) return false;
  if (entryName.startsWith('/') || entryName.startsWith('\\')) return false;
  if (/^[a-zA-Z]:/.test(entryName)) return false;
  const segments = entryName.split(/[\\/]+/);
  return !segments.some(seg => seg === '..');
}

export function extensionOf(filename: string): string {
  const idx = filename.lastIndexOf('.');
  return idx >= 0 ? filename.slice(idx).toLowerCase() : '';
}

export function isAllowedUploadFilename(filename: string): boolean {
  return ALLOWED_UPLOAD_EXTENSIONS.has(extensionOf(filename));
}

export function inferMimeTypeFromExtension(filename: string): string {
  const ext = extensionOf(filename);
  switch (ext) {
    case '.xml':
      return 'application/xml';
    case '.pdf':
      return 'application/pdf';
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    default:
      return 'application/octet-stream';
  }
}
