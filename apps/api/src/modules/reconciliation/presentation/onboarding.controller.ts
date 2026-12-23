import { BadRequestException, Controller, Get, Patch, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { acknowledgeOnboardingPolicySchema, collapseOnboardingSchema } from '@pyneath/contracts';
import { principal } from '../../../platform/http/request';
import { OnboardingService } from '../application/onboarding.service';

@Controller('api/v1/admin/onboarding')
export class OnboardingController {
  constructor(private readonly onboarding: OnboardingService) {}
  @Get() async view(@Req() req: Request) { return { onboarding: await this.onboarding.view(principal(req)) }; }
  @Patch() async collapse(@Req() req: Request) {
    const parsed = collapseOnboardingSchema.safeParse(req.body);
    if (!parsed.success) throw new BadRequestException();
    return { onboarding: await this.onboarding.update(principal(req), parsed.data) };
  }
  @Post('policy-review') async review(@Req() req: Request) {
    const parsed = acknowledgeOnboardingPolicySchema.safeParse(req.body);
    if (!parsed.success) throw new BadRequestException();
    return { onboarding: await this.onboarding.update(principal(req), parsed.data) };
  }
}
