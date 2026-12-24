import { BadRequestException, Controller, Get, Inject, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { idSchema } from '@verune/contracts';
import { principal } from '../../../platform/http/request';
import { NOTIFICATION_EVENTS, type NotificationEventsPort } from '../application/expenses.ports';
import { ExpensesService } from '../application/expenses.service';
import { toNotificationRecord } from '../domain/expenses';

@Controller('api/v1/notifications')
export class NotificationsController {
  constructor(
    private readonly expenses: ExpensesService,
    @Inject(NOTIFICATION_EVENTS) private readonly events: NotificationEventsPort,
  ) {}

  @Get()
  async list(@Req() req: Request, @Query('limit') limitRaw?: string) {
    const limit = limitRaw ? Number.parseInt(limitRaw, 10) : 50;
    return this.expenses.listNotifications(principal(req), Number.isFinite(limit) ? limit : 50);
  }

  @Get('stream')
  stream(@Req() req: Request, @Res() res: Response) {
    const actor = principal(req);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    res.write(`event: connected\ndata: ${JSON.stringify({ userId: actor.id })}\n\n`);

    const unsubscribe = this.events.subscribe(actor.id, notification => {
      res.write(`event: notification\ndata: ${JSON.stringify(toNotificationRecord(notification))}\n\n`);
    });

    const heartbeat = setInterval(() => {
      res.write(`: ping ${Date.now()}\n\n`);
    }, 25000);
    heartbeat.unref?.();

    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  }

  @Patch(':id/read')
  async markRead(@Req() req: Request, @Param('id') id: string) {
    const parsed = idSchema.safeParse(id);
    if (!parsed.success) throw new BadRequestException();
    return this.expenses.markNotificationRead(principal(req), parsed.data);
  }

  @Post('read-all')
  async markAllRead(@Req() req: Request) {
    return this.expenses.markAllNotificationsRead(principal(req));
  }
}
