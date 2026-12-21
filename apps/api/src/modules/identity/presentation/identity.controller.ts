import {
  BadRequestException,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  createUserSchema,
  credentialsSchema,
  idSchema,
  registerOrgAdminSchema,
  updateUserRoleSchema,
  updateUserStatusSchema,
} from '@pyneath/contracts';
import { principal } from '../../../platform/http/request';
import { Public } from '../../../platform/security/public.decorator';
import { IdentityHttpAdapter } from './identity-http.adapter';

@Controller('api/v1')
export class IdentityController {
  constructor(private readonly identity: IdentityHttpAdapter) {}

  @Public()
  @Get('auth/session')
  async session(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.identity.limit(req);
    const { current } = await this.identity.authenticate(req);
    if (current) this.identity.migrateCookie(req, res, current.session.expiresAt);
    return current
      ? {
          authenticated: Boolean(current.account),
          account: current.account,
          csrfToken: current.session.csrfToken,
        }
      : this.identity.issue(req, res, null, { includeBearerToken: false });
  }

  @Public()
  @Post('auth/register')
  async register(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.identity.limit(req);
    await this.identity.csrf(req);
    const input = registerOrgAdminSchema.safeParse(req.body);
    if (!input.success) throw new BadRequestException();
    const account = await this.identity.core.registerOrgAdmin(input.data);
    return this.identity.issue(req, res, account, { includeBearerToken: true });
  }

  @Public()
  @Post('auth/login')
  @HttpCode(200)
  async login(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.identity.limit(req);
    await this.identity.csrf(req);
    const input = credentialsSchema.safeParse(req.body);
    if (!input.success) throw new BadRequestException();
    const account = await this.identity.core.login(input.data.email, input.data.password);
    return this.identity.issue(req, res, account, { includeBearerToken: true });
  }

  @Post('auth/logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.identity.logout(req, res);
  }

  @Get('admin/users')
  async listUsers(@Req() req: Request) {
    const users = await this.identity.core.listOrgUsers(principal(req));
    return { users };
  }

  @Post('admin/users')
  async createUser(@Req() req: Request) {
    const input = createUserSchema.safeParse(req.body);
    if (!input.success) throw new BadRequestException();
    const user = await this.identity.core.createOrgUser(principal(req), input.data);
    return { user };
  }

  @Patch('admin/users/:id')
  async updateUser(@Req() req: Request, @Param('id') id: string) {
    const parsedId = idSchema.safeParse(id);
    if (!parsedId.success) throw new BadRequestException();
    const input = updateUserStatusSchema.safeParse(req.body);
    if (!input.success) throw new BadRequestException();
    const user = await this.identity.core.updateOrgUserStatus(principal(req), parsedId.data, input.data.status);
    return { user };
  }

  @Patch('admin/users/:id/role')
  async updateUserRole(@Req() req: Request, @Param('id') id: string) {
    const parsedId = idSchema.safeParse(id);
    if (!parsedId.success) throw new BadRequestException();
    const input = updateUserRoleSchema.safeParse(req.body);
    if (!input.success) throw new BadRequestException();
    const user = await this.identity.core.updateOrgUserRole(principal(req), parsedId.data, input.data.role);
    return { user };
  }
}
