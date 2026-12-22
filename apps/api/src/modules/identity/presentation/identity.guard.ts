import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PUBLIC_ROUTE } from '../../../platform/security/public.decorator';
import { IdentityHttpAdapter } from './identity-http.adapter';

@Injectable()
export class IdentityGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly identity: IdentityHttpAdapter,
  ) {}

  async canActivate(context: ExecutionContext) {
    if (context.getType() !== 'http') return true;
    if (this.reflector.getAllAndOverride(PUBLIC_ROUTE, [context.getHandler(), context.getClass()])) return true;
    const request = context.switchToHttp().getRequest();
    const { current, viaBearer } = await this.identity.authenticate(request);
    if (!current?.account) throw new UnauthorizedException();
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) && !viaBearer) {
      await this.identity.csrf(request);
    }
    request.principal = current.account;
    return true;
  }
}
