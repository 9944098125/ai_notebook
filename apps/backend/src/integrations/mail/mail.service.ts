import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';

export interface PasswordResetEmailPayload {
  to: string;
  firstName: string;
  resetUrl: string;
  expiresInMinutes: number;
}

export interface MailSender {
  sendPasswordResetEmail(payload: PasswordResetEmailPayload): Promise<void>;
}

export const MAIL_SENDER = Symbol('MAIL_SENDER');

@Injectable()
export class MailService implements MailSender {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;

  constructor(private readonly configService: ConfigService) {}

  private getTransporter(): Transporter | null {
    if (this.transporter) {
      return this.transporter;
    }

    const enabled = this.configService.get<boolean>('email.enabled') ?? false;
    if (!enabled) {
      return null;
    }

    const host = this.configService.get<string>('email.smtpHost');
    const port = this.configService.get<number>('email.smtpPort') ?? 587;
    const secure = this.configService.get<boolean>('email.smtpSecure') ?? false;
    const user = this.configService.get<string>('email.smtpUser');
    const pass = this.configService.get<string>('email.smtpPass');

    if (!host || !user || !pass) {
      this.logger.warn('Email delivery is enabled but SMTP configuration is incomplete.');
      return null;
    }

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
    });
    return this.transporter;
  }

  async sendPasswordResetEmail(payload: PasswordResetEmailPayload): Promise<void> {
    const transporter = this.getTransporter();
    if (!transporter) {
      this.logger.log('Password reset email skipped (email provider disabled or unconfigured).');
      return;
    }

    const from =
      this.configService.get<string>('email.from') ?? 'Souvenir <no-reply@souvenir.local>';

    const safeName = payload.firstName.trim() || 'there';
    const text = [
      `Hi ${safeName},`,
      '',
      'We received a request to reset your Souvenir password.',
      `Open the link below within ${payload.expiresInMinutes} minutes to choose a new password:`,
      payload.resetUrl,
      '',
      'If you did not request a password reset, you can safely ignore this email.',
    ].join('\n');

    const html = [
      `<p>Hi ${escapeHtml(safeName)},</p>`,
      '<p>We received a request to reset your Souvenir password.</p>',
      `<p><a href="${escapeHtml(payload.resetUrl)}">Reset your password</a> (expires in ${payload.expiresInMinutes} minutes).</p>`,
      '<p>If you did not request a password reset, you can safely ignore this email.</p>',
    ].join('');

    // Never log resetUrl, reset token, or recipient credentials.
    await transporter.sendMail({
      from,
      to: payload.to,
      subject: 'Reset your Souvenir password',
      text,
      html,
    });
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
