import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { SystemRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomInt } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/services/audit.service';
import {
  LoginDto,
  RegisterDto,
  ResendVerificationDto,
  VerifyEmailDto,
} from './dto/auth.dto';
import { MailService } from './mail.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly auditService: AuditService,
    private readonly mailService: MailService,
  ) {}

  private generateOtpCode(): string {
    return String(randomInt(100000, 1000000));
  }

  async register(dto: RegisterDto) {
    const requestedRole = dto.role || 'ADVISOR';
    if (requestedRole === 'STUDENT') {
      throw new ForbiddenException(
        'Tài khoản sinh viên do giảng viên khởi tạo từ danh sách lớp. Vui lòng đăng nhập bằng Email HUST hoặc MSSV (mật khẩu ban đầu là MSSV).',
      );
    }

    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing && existing.emailVerified) {
      throw new ConflictException('Email này đã được đăng ký trong hệ thống');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const otpCode = this.generateOtpCode();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    const user = existing
      ? await this.prisma.user.update({
          where: { id: existing.id },
          data: {
            fullName: dto.fullName.trim(),
            passwordHash,
            role: SystemRole.ADVISOR,
            emailVerified: false,
            emailVerificationCode: otpCode,
            emailVerificationExpiresAt: expiresAt,
          },
          select: { id: true, email: true, fullName: true, role: true },
        })
      : await this.prisma.user.create({
          data: {
            email,
            passwordHash,
            fullName: dto.fullName.trim(),
            role: SystemRole.ADVISOR,
            mustChangePassword: false,
            emailVerified: false,
            emailVerificationCode: otpCode,
            emailVerificationExpiresAt: expiresAt,
          },
          select: { id: true, email: true, fullName: true, role: true },
        });

    let delivered = false;
    try {
      const res = await this.mailService.sendAdvisorVerificationEmail({
        to: user.email,
        fullName: user.fullName,
        code: otpCode,
      });
      delivered = res.delivered;
    } catch (err: any) {
      throw new InternalServerErrorException(
        `Không thể gửi email xác nhận. Vui lòng kiểm tra cấu hình SMTP (${err?.message || 'SMTP error'})`,
      );
    }

    await this.auditService.log({
      actorId: user.id,
      action: 'REGISTER_ADVISOR_PENDING_EMAIL',
      entityType: 'User',
      entityId: user.id,
      metadata: { email: user.email, delivered },
    });

    return {
      requiresVerification: true,
      email: user.email,
      mailDelivered: delivered,
      message: delivered
        ? `Đã gửi mã xác nhận 6 chữ số tới ${user.email}. Vui lòng kiểm tra hộp thư (kể cả mục Spam).`
        : 'Máy chủ chưa cấu hình SMTP_USER / SMTP_PASS nên chưa gửi được email thật. Vui lòng cấu hình Gmail App Password trên Render.',
    };
  }

  async verifyEmail(dto: VerifyEmailDto) {
    const email = dto.email.trim().toLowerCase();
    const code = dto.code.trim();

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new BadRequestException('Không tìm thấy yêu cầu đăng ký cho email này');
    }
    if (user.emailVerified) {
      throw new BadRequestException('Email này đã được xác nhận. Vui lòng đăng nhập.');
    }
    if (!user.emailVerificationCode || user.emailVerificationCode !== code) {
      throw new BadRequestException('Mã xác nhận OTP không chính xác');
    }
    if (
      !user.emailVerificationExpiresAt ||
      user.emailVerificationExpiresAt.getTime() < Date.now()
    ) {
      throw new BadRequestException('Mã xác nhận đã hết hạn. Vui lòng bấm gửi lại mã mới.');
    }

    const verifiedUser = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        emailVerificationCode: null,
        emailVerificationExpiresAt: null,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        studentCode: true,
        role: true,
        avatarUrl: true,
        mustChangePassword: true,
      },
    });

    await this.auditService.log({
      actorId: verifiedUser.id,
      action: 'VERIFY_ADVISOR_EMAIL',
      entityType: 'User',
      entityId: verifiedUser.id,
      metadata: { email: verifiedUser.email },
    });

    const accessToken = await this.signToken(verifiedUser.id, verifiedUser.role);
    return { accessToken, user: verifiedUser };
  }

  async resendVerification(dto: ResendVerificationDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new BadRequestException('Không tìm thấy tài khoản với email này');
    }
    if (user.emailVerified) {
      throw new BadRequestException('Tài khoản này đã được xác nhận email.');
    }

    if (
      user.emailVerificationExpiresAt &&
      user.emailVerificationExpiresAt.getTime() - Date.now() > 9.5 * 60 * 1000
    ) {
      throw new BadRequestException('Vui lòng đợi 30 giây trước khi gửi lại mã xác nhận.');
    }

    const otpCode = this.generateOtpCode();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerificationCode: otpCode,
        emailVerificationExpiresAt: expiresAt,
      },
    });

    let delivered = false;
    try {
      const res = await this.mailService.sendAdvisorVerificationEmail({
        to: user.email,
        fullName: user.fullName,
        code: otpCode,
      });
      delivered = res.delivered;
    } catch (err: any) {
      throw new InternalServerErrorException(
        `Không thể gửi lại email xác nhận (${err?.message || 'SMTP error'})`,
      );
    }

    return {
      success: true,
      mailDelivered: delivered,
      message: delivered
        ? `Đã gửi lại mã xác nhận 6 chữ số tới ${user.email}.`
        : 'Máy chủ chưa cấu hình SMTP_USER / SMTP_PASS nên chưa gửi được email thật.',
    };
  }

  async login(dto: LoginDto) {
    const identifier = dto.email.trim();
    const user = identifier.includes('@')
      ? await this.prisma.user.findUnique({ where: { email: identifier.toLowerCase() } })
      : await this.prisma.user.findFirst({
          where: {
            OR: [{ email: identifier.toLowerCase() }, { studentCode: identifier }],
          },
        });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Email/MSSV hoặc mật khẩu không chính xác');
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Email/MSSV hoặc mật khẩu không chính xác');
    }

    if (!user.emailVerified) {
      throw new ForbiddenException(
        'EMAIL_NOT_VERIFIED:Tài khoản chưa được xác nhận email. Vui lòng nhập mã OTP 6 chữ số đã gửi về hộp thư của bạn.',
      );
    }

    if (dto.portalRole === 'ADVISOR' && user.role === SystemRole.STUDENT) {
      throw new ForbiddenException(
        'Tài khoản này thuộc vai trò Sinh viên. Vui lòng chuyển sang cổng đăng nhập Sinh viên.',
      );
    }
    if (dto.portalRole === 'STUDENT' && user.role !== SystemRole.STUDENT) {
      throw new ForbiddenException(
        'Tài khoản này thuộc vai trò Giảng viên / Quản trị. Vui lòng chuyển sang cổng đăng nhập Giảng viên.',
      );
    }

    const accessToken = await this.signToken(user.id, user.role);
    return {
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        studentCode: user.studentCode,
        role: user.role,
        avatarUrl: user.avatarUrl,
        mustChangePassword: user.mustChangePassword,
      },
    };
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('Tài khoản không tồn tại');

    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) {
      throw new BadRequestException('Mật khẩu hiện tại không chính xác');
    }
    if (currentPassword === newPassword) {
      throw new BadRequestException('Mật khẩu mới phải khác mật khẩu hiện tại');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await bcrypt.hash(newPassword, 10), mustChangePassword: false },
    });
    await this.auditService.log({
      actorId: userId,
      action: 'CHANGE_PASSWORD',
      entityType: 'User',
      entityId: userId,
    });
    return { success: true };
  }

  async getMe(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        studentCode: true,
        role: true,
        avatarUrl: true,
        isActive: true,
        mustChangePassword: true,
        createdAt: true,
        memberships: {
          select: {
            projectId: true,
            role: true,
          },
        },
      },
    });
  }

  private signToken(userId: string, role: SystemRole) {
    return this.jwtService.signAsync({ sub: userId, role });
  }
}
