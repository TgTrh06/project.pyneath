import { Inject, Injectable, Logger } from '@nestjs/common';
import { createConnection, type Socket } from 'node:net';
import { API_CONFIG, type ApiConfig } from '../config/api-config';

export type MailSendInput = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

export type MailSendResult = {
  status: 'sent' | 'failed' | 'skipped';
  provider: 'resend' | 'sendgrid' | 'smtp' | 'none';
  error?: string;
};

function sanitizeHeader(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function sendViaSmtp(
  host: string,
  port: number,
  from: string,
  input: MailSendInput,
  timeoutMs = 5000,
): Promise<void> {
  return new Promise((resolve, reject) => {
    let socket: Socket | undefined;
    let settled = false;
    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket?.destroy();
      if (err) reject(err);
      else resolve();
    };

    const timer = setTimeout(() => finish(new Error('SMTP timeout')), timeoutMs);

    try {
      socket = createConnection({ host, port });
    } catch (err) {
      finish(err instanceof Error ? err : new Error('SMTP connect failed'));
      return;
    }

    const textB64 = Buffer.from(input.text, 'utf8').toString('base64').replace(/.{1,76}/g, '$&\r\n').trimEnd();
    const body = input.html
      ? (() => {
          const boundary = `verune_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
          const htmlB64 = Buffer.from(input.html, 'utf8').toString('base64').replace(/.{1,76}/g, '$&\r\n').trimEnd();
          return [
            `From: ${sanitizeHeader(from)}`,
            `To: ${sanitizeHeader(input.to)}`,
            `Subject: =?UTF-8?B?${Buffer.from(sanitizeHeader(input.subject), 'utf8').toString('base64')}?=`,
            'MIME-Version: 1.0',
            `Content-Type: multipart/alternative; boundary="${boundary}"`,
            '',
            `--${boundary}`,
            'Content-Type: text/plain; charset=utf-8',
            'Content-Transfer-Encoding: base64',
            '',
            textB64,
            '',
            `--${boundary}`,
            'Content-Type: text/html; charset=utf-8',
            'Content-Transfer-Encoding: base64',
            '',
            htmlB64,
            '',
            `--${boundary}--`,
            '.',
          ].join('\r\n');
        })()
      : [
          `From: ${sanitizeHeader(from)}`,
          `To: ${sanitizeHeader(input.to)}`,
          `Subject: =?UTF-8?B?${Buffer.from(sanitizeHeader(input.subject), 'utf8').toString('base64')}?=`,
          'MIME-Version: 1.0',
          'Content-Type: text/plain; charset=utf-8',
          'Content-Transfer-Encoding: base64',
          '',
          textB64,
          '.',
        ].join('\r\n');

    const commands = [
      'EHLO verune.local',
      `MAIL FROM:<${sanitizeHeader(from)}>`,
      `RCPT TO:<${sanitizeHeader(input.to)}>`,
      'DATA',
      body,
      'QUIT',
    ];

    let step = -1;
    let buffer = '';

    socket.on('error', err => finish(err));
    socket.on('data', chunk => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split('\r\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!/^\d{3} /.test(line)) continue;
        const code = Number(line.slice(0, 3));
        if (code >= 400) {
          finish(new Error(`SMTP error ${code}`));
          return;
        }
        step += 1;
        if (step >= commands.length) {
          finish();
          return;
        }
        socket?.write(`${commands[step]}\r\n`);
      }
    });
  });
}

@Injectable()
export class MailerService {
  private readonly logger = new Logger(MailerService.name);

  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {}

  async send(input: MailSendInput): Promise<MailSendResult> {
    if (!input.to || !input.to.includes('@')) {
      return { status: 'skipped', provider: 'none' };
    }

    // 1. Resend HTTP API
    if (this.config.RESEND_API_KEY) {
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.config.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: this.config.EMAIL_FROM,
            to: [input.to],
            subject: input.subject,
            text: input.text,
            ...(input.html ? { html: input.html } : {}),
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) throw new Error(`Resend HTTP ${res.status}`);
        return { status: 'sent', provider: 'resend' };
      } catch (err) {
        this.logger.warn({ event: 'mail_resend_failed', error: (err as Error).message });
        return { status: 'failed', provider: 'resend', error: (err as Error).message };
      }
    }

    // 2. SendGrid HTTP API
    if (this.config.SENDGRID_API_KEY) {
      try {
        const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.config.SENDGRID_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            personalizations: [{ to: [{ email: input.to }] }],
            from: { email: this.config.EMAIL_FROM },
            subject: input.subject,
            content: [
              { type: 'text/plain', value: input.text },
              ...(input.html ? [{ type: 'text/html', value: input.html }] : []),
            ],
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) throw new Error(`SendGrid HTTP ${res.status}`);
        return { status: 'sent', provider: 'sendgrid' };
      } catch (err) {
        this.logger.warn({ event: 'mail_sendgrid_failed', error: (err as Error).message });
        return { status: 'failed', provider: 'sendgrid', error: (err as Error).message };
      }
    }

    // 3. Raw SMTP (Mailpit local)
    if (this.config.SMTP_HOST) {
      try {
        await sendViaSmtp(this.config.SMTP_HOST, this.config.SMTP_PORT, this.config.EMAIL_FROM, input);
        return { status: 'sent', provider: 'smtp' };
      } catch (err) {
        this.logger.warn({ event: 'mail_smtp_failed', error: (err as Error).message });
        return { status: 'failed', provider: 'smtp', error: (err as Error).message };
      }
    }

    return { status: 'skipped', provider: 'none' };
  }
}
