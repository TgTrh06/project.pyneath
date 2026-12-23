import { Controller, Get, Post, Patch, Delete, HttpCode, Req, Res, Param, UploadedFiles, UseInterceptors, BadRequestException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { FilesInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { idSchema, createUploadDraftSchema, updateUploadDraftSchema, confirmUploadSchema, revisionCommandSchema, evidenceMessageSchema } from '@pyneath/contracts';
import { principal, body } from '../../../platform/http/request';
import { SmartUploadService } from '../application/smart-upload.service';
import { EvidenceService } from '../application/evidence.service';
import { MAX_UPLOAD_FILES, MAX_UPLOAD_FILE_BYTES } from '../domain/reconciliation';
const uuid = (raw: string) => {
  const result = idSchema.safeParse(raw);
  if (!result.success)
    throw new BadRequestException();
  return result.data;
};
const interceptor = FilesInterceptor('files', MAX_UPLOAD_FILES, { storage: memoryStorage(), limits: { fileSize: MAX_UPLOAD_FILE_BYTES, files: MAX_UPLOAD_FILES } });
@Controller('api/v1/reconciliation')
export class SmartUploadController {
  constructor(private readonly uploads: SmartUploadService, private readonly evidence: EvidenceService) {
  }
  @Get('upload-drafts')
  async list(
  @Req()
  req: Request) {
    return { drafts: await this.uploads.list(principal(req)) };
  }
  @Post('upload-drafts')
  async create(
  @Req()
  req: Request) {
    return { draft: await this.uploads.create(principal(req), body(createUploadDraftSchema, req)) };
  }
  @Get('upload-drafts/:id')
  async detail(
  @Req()
  req: Request,
  @Param('id')
  id: string) {
    return { draft: await this.uploads.detail(principal(req), uuid(id)) };
  }
  @Patch('upload-drafts/:id')
  async update(
  @Req()
  req: Request,
  @Param('id')
  id: string) {
    return { draft: await this.uploads.update(principal(req), uuid(id), body(updateUploadDraftSchema, req)) };
  }
  @Post('upload-drafts/:id/files')
  @UseInterceptors(interceptor)
  async files(
  @Req()
  req: Request,
  @Param('id')
  id: string,
  @UploadedFiles()
  files: Array<{
    originalname: string;
    mimetype: string;
    buffer: Buffer;
  }> = []) {
    const rev = Number(req.body?.expectedRevision);
    if (!Number.isInteger(rev) || rev < 1)
      throw new BadRequestException();
    return { draft: await this.uploads.addFiles(principal(req), uuid(id), rev, files) };
  }
  @Post('upload-drafts/:id/preview')
  @HttpCode(200)
  async preview(
  @Req()
  req: Request,
  @Param('id')
  id: string) {
    return { draft: await this.uploads.preview(principal(req), uuid(id), body(revisionCommandSchema, req).expectedRevision) };
  }
  @Post('upload-drafts/:id/confirm')
  @HttpCode(200)
  async confirm(
  @Req()
  req: Request,
  @Param('id')
  id: string) {
    return { draft: await this.uploads.confirm(principal(req), uuid(id), body(confirmUploadSchema, req)) };
  }
  @Post('upload-drafts/:id/jobs/:jobId/retry')
  @HttpCode(200)
  async retry(
  @Req()
  req: Request,
  @Param('id')
  id: string,
  @Param('jobId')
  jobId: string) {
    return { draft: await this.uploads.retry(principal(req), uuid(id), uuid(jobId), body(revisionCommandSchema, req).expectedRevision) };
  }
  @Delete('upload-drafts/:id')
  @HttpCode(204)
  async remove(
  @Req()
  req: Request,
  @Param('id')
  id: string) {
    await this.uploads.remove(principal(req), uuid(id), body(revisionCommandSchema, req).expectedRevision);
  }
  @Get('upload-objects/:id/content')
  async content(
  @Req()
  req: Request,
  @Res()
  res: Response,
  @Param('id')
  id: string) {
    const file = await this.uploads.objectContent(principal(req), uuid(id));
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `${file.mimeType === 'application/xml' ? 'attachment' : 'inline'}; filename="document"; filename*=UTF-8''${encodeURIComponent(file.filename)}`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(file.content);
  }
  @Get('bundles/:id/activity')
  async activity(
  @Req()
  req: Request,
  @Param('id')
  id: string) {
    return this.uploads.activity(principal(req), uuid(id));
  }
  @Get('bundles/:id/source-options')
  async sources(
  @Req()
  req: Request,
  @Param('id')
  id: string) {
    return this.uploads.sourceOptions(principal(req), uuid(id));
  }
  @Get('bundles/:id/version-diff')
  async diff(
  @Req()
  req: Request,
  @Param('id')
  id: string) {
    return { diff: await this.uploads.versionDiff(principal(req), uuid(id)) };
  }
  @Get('clarifications/:id/attachments')
  async attachments(
  @Req()
  req: Request,
  @Param('id')
  id: string) {
    return this.evidence.list(principal(req), uuid(id));
  }
  @Post('clarifications/:id/attachments')
  @UseInterceptors(interceptor)
  async uploadEvidence(
  @Req()
  req: Request,
  @Param('id')
  id: string,
  @UploadedFiles()
  files: Array<{
    originalname: string;
    mimetype: string;
    buffer: Buffer;
  }> = []) {
    return this.evidence.upload(principal(req), uuid(id), files);
  }
  @Post('clarifications/:id/evidence-messages')
  @HttpCode(200)
  async sendEvidence(
  @Req()
  req: Request,
  @Param('id')
  id: string) {
    return this.evidence.send(principal(req), uuid(id), body(evidenceMessageSchema, req));
  }
}
