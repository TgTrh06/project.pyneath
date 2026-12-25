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
  changePasswordSchema,
  createUserSchema,
  credentialsSchema,
  forgotPasswordRequestSchema,
  idSchema,
  resetPasswordWithTokenSchema,
  resetUserPasswordSchema,
  updateOrganizationSchema,
  updateUserRoleSchema,
  updateUserStatusSchema,
  verifyResetCodeSchema,
} from '@verune/contracts';
import { formatZodDetails, principal } from '../../../platform/http/request';
import { sessionTokenFromCookie } from '../../../platform/http/session-cookie';
import { Public } from '../../../platform/security/public.decorator';
import { bearerTokenFromHeader, IdentityHttpAdapter } from './identity-http.adapter';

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

  @Public()
  @Post('auth/forgot-password')
  @HttpCode(200)
  async forgotPassword(@Req() req: Request) {
    this.identity.limit(req);
    await this.identity.csrf(req);
    const input = forgotPasswordRequestSchema.safeParse(req.body);
    if (!input.success) throw new BadRequestException();
    return this.identity.core.requestPasswordReset(input.data.email);
  }

  @Public()
  @Post('auth/verify-reset-code')
  @HttpCode(200)
  async verifyResetCode(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.identity.limit(req);
    await this.identity.csrf(req);
    const input = verifyResetCodeSchema.safeParse(req.body);
    if (!input.success) throw new BadRequestException();
    const result = await this.identity.core.verifyPasswordResetCode(input.data.email, input.data.code);
    if (!result.valid) {
      res.status(400);
      return {
        ok: false as const,
        reason: result.reason,
        ...(typeof result.remainingAttempts === 'number' ? { remainingAttempts: result.remainingAttempts } : {}),
      };
    }
    return {
      ok: true as const,
      resetToken: result.resetToken,
      expiresInMinutes: result.expiresInMinutes,
    };
  }

  @Public()
  @Post('auth/reset-password')
  @HttpCode(200)
  async resetPassword(@Req() req: Request) {
    this.identity.limit(req);
    await this.identity.csrf(req);
    const input = resetPasswordWithTokenSchema.safeParse(req.body);
    if (!input.success) throw new BadRequestException();
    await this.identity.core.resetPasswordWithToken(
      input.data.email,
      input.data.resetToken,
      input.data.newPassword,
    );
    return { ok: true as const };
  }

  @Post('auth/change-password')
  @HttpCode(200)
  async changePassword(@Req() req: Request) {
    const input = changePasswordSchema.safeParse(req.body);
    if (!input.success) throw new BadRequestException({ details: formatZodDetails(input.error) });
    const currentToken =
      bearerTokenFromHeader(req.headers.authorization) ?? sessionTokenFromCookie(req.headers.cookie);
    const currentTokenHash = currentToken ? this.identity.core.hashToken(currentToken) : undefined;
    await this.identity.core.changePassword(
      principal(req),
      input.data.currentPassword,
      input.data.newPassword,
      currentTokenHash,
    );
    return { ok: true };
  }

  @Get('organization')
  async getOrganization(@Req() req: Request) {
    const org = await this.identity.core.getOrganization(principal(req));
    return {
      organization: {
        ...org,
        createdAt: org.createdAt.toISOString(),
      },
    };
  }

  @Patch('organization')
  async updateOrganization(@Req() req: Request) {
    const input = updateOrganizationSchema.safeParse(req.body);
    if (!input.success) throw new BadRequestException();
    const org = await this.identity.core.updateOrganization(principal(req), input.data);
    return {
      organization: {
        ...org,
        createdAt: org.createdAt.toISOString(),
      },
    };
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

  @Post('admin/users/:id/reset-password')
  @HttpCode(200)
  async resetUserPassword(@Req() req: Request, @Param('id') id: string) {
    const parsedId = idSchema.safeParse(id);
    if (!parsedId.success) throw new BadRequestException();
    const input = resetUserPasswordSchema.safeParse(req.body);
    if (!input.success) throw new BadRequestException();
    await this.identity.core.resetOrgUserPassword(principal(req), parsedId.data, input.data.newPassword);
    return { ok: true };
  }
}
