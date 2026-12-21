import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: nodemailer.Transporter;
  private readonly fromAddress: string;

  constructor() {
    const host = process.env.SMTP_HOST || 'localhost';
    const port = Number(process.env.SMTP_PORT || 1025);
    const user = process.env.SMTP_USER || '';
    const pass = process.env.SMTP_PASS || '';
    this.fromAddress = process.env.SMTP_FROM || 'DATN System <noreply@datn.edu.vn>';

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: user && pass ? { user, pass } : undefined,
    });
  }

  async sendMail(to: string | string[], subject: string, html: string) {
    const recipients = Array.isArray(to) ? to.filter(Boolean) : [to].filter(Boolean);
    if (recipients.length === 0) return;

    try {
      await this.transporter.sendMail({
        from: this.fromAddress,
        to: recipients.join(', '),
        subject,
        html,
      });
      this.logger.log(`Email sent to [${recipients.join(', ')}]: ${subject}`);
    } catch (err) {
      this.logger.warn(`Failed to send email "${subject}": ${(err as Error).message}`);
    }
  }
}
