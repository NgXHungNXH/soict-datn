import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  isConfigured(): boolean {
    return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
  }

  private createTransport() {
    const host = process.env.SMTP_HOST || 'smtp.gmail.com';
    const port = Number(process.env.SMTP_PORT || 587);
    const secure = process.env.SMTP_SECURE === 'true' || port === 465;

    return nodemailer.createTransport({
      host,
      port,
      secure,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }

  async sendAdvisorVerificationEmail(params: {
    to: string;
    fullName: string;
    code: string;
  }): Promise<{ delivered: boolean }> {
    if (!this.isConfigured()) {
      this.logger.warn(
        `SMTP_USER / SMTP_PASS chưa được cấu hình. Mã OTP xác nhận cho ${params.to}: ${params.code}`,
      );
      return { delivered: false };
    }

    const from =
      process.env.SMTP_FROM || `SoICT Portal - HUST <${process.env.SMTP_USER}>`;

    const html = `
      <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; background: #ffffff;">
        <div style="background: linear-gradient(135deg, #8C1524 0%, #C02135 100%); padding: 24px 28px; color: #ffffff;">
          <div style="font-size: 11px; letter-spacing: 1.5px; text-transform: uppercase; color: #fde68a; font-weight: 700;">
            Đại học Bách khoa Hà Nội • SoICT
          </div>
          <div style="font-size: 20px; font-weight: 800; margin-top: 6px;">
            Xác nhận đăng ký tài khoản Giảng viên
          </div>
        </div>
        <div style="padding: 28px; color: #1e293b; line-height: 1.6;">
          <p style="margin: 0 0 12px;">Xin chào <strong>${params.fullName}</strong>,</p>
          <p style="margin: 0 0 20px;">
            Cảm ơn thầy/cô đã đăng ký tài khoản trên <strong>SoICT Portal — Hệ thống Quản lý Đồ án</strong>.
            Vui lòng nhập mã xác nhận 6 chữ số dưới đây để hoàn tất kích hoạt tài khoản:
          </p>
          <div style="text-align: center; margin: 24px 0;">
            <div style="display: inline-block; background: #fdf2f4; border: 2px dashed #c02135; border-radius: 14px; padding: 16px 32px; font-size: 32px; font-weight: 800; letter-spacing: 10px; color: #8c1524; font-family: 'Courier New', monospace;">
              ${params.code}
            </div>
          </div>
          <p style="margin: 0 0 8px; font-size: 13px; color: #475569;">
            • Mã xác nhận có hiệu lực trong vòng <strong>10 phút</strong>.
          </p>
          <p style="margin: 0; font-size: 13px; color: #64748b;">
            • Nếu thầy/cô không thực hiện đăng ký này, vui lòng bỏ qua email này.
          </p>
        </div>
        <div style="background: #f8fafc; padding: 14px 28px; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0;">
          Trường Công nghệ Thông tin và Truyền thông (SoICT) • Số 1 Đại Cồ Việt, Hai Bà Trưng, Hà Nội
        </div>
      </div>
    `;

    const transporter = this.createTransport();
    await transporter.sendMail({
      from,
      to: params.to,
      subject: `[SoICT Portal] Mã xác nhận đăng ký tài khoản: ${params.code}`,
      text: `Xin chào ${params.fullName},\n\nMã xác nhận đăng ký tài khoản Giảng viên SoICT Portal của bạn là: ${params.code}\nMã có hiệu lực trong 10 phút.`,
      html,
    });

    this.logger.log(`Đã gửi email xác nhận OTP tới ${params.to}`);
    return { delivered: true };
  }
}
