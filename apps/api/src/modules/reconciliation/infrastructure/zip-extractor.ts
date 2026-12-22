import { Injectable } from '@nestjs/common';
import AdmZip, { type IZipEntry } from 'adm-zip';
import { basename } from 'node:path';
import { BusinessError } from '../../../shared/kernel/business-error';
import type { ExtractedZipFile, ZipExtractorPort } from '../application/reconciliation.ports';
import { MAX_ZIP_ENTRIES, MAX_ZIP_UNCOMPRESSED_BYTES } from '../domain/reconciliation';
import {
  inferMimeTypeFromExtension,
  isAllowedUploadFilename,
  isSafeZipEntryName,
} from '../domain/zip-rules';

@Injectable()
export class SafeAdmZipExtractor implements ZipExtractorPort {
  extract(buffer: Buffer): ExtractedZipFile[] {
    let zip: AdmZip;
    let entries: IZipEntry[];
    try {
      zip = new AdmZip(buffer);
      entries = zip.getEntries();
    } catch {
      throw new BusinessError('VALIDATION_FAILED');
    }

    if (entries.length > MAX_ZIP_ENTRIES) {
      throw new BusinessError('VALIDATION_FAILED');
    }

    let declaredUncompressed = 0;
    let actualUncompressed = 0;
    const files: ExtractedZipFile[] = [];

    for (const entry of entries) {
      if (!isSafeZipEntryName(entry.entryName)) {
        throw new BusinessError('VALIDATION_FAILED');
      }
      if (entry.isDirectory) continue;

      const entrySize = entry.header.size;
      if (!Number.isFinite(entrySize) || entrySize < 0 || entrySize > MAX_ZIP_UNCOMPRESSED_BYTES) {
        throw new BusinessError('VALIDATION_FAILED');
      }
      declaredUncompressed += entrySize;
      if (declaredUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
        throw new BusinessError('VALIDATION_FAILED');
      }

      const name = basename(entry.entryName);
      if (!name || name.startsWith('.')) continue;
      if (!isAllowedUploadFilename(name)) continue;

      let data: Buffer;
      try {
        data = entry.getData();
      } catch {
        throw new BusinessError('VALIDATION_FAILED');
      }

      actualUncompressed += data.byteLength;
      if (actualUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
        throw new BusinessError('VALIDATION_FAILED');
      }

      files.push({
        filename: name,
        mimeType: inferMimeTypeFromExtension(name),
        content: data,
      });
    }

    if (files.length === 0) {
      throw new BusinessError('VALIDATION_FAILED');
    }

    return files;
  }
}
