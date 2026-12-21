import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { SystemRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/services/audit.service';
import { LoginDto, RegisterDto } from './dto/auth.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly auditService: AuditService,
  ) {}

  async register(dto: RegisterDto) {
    const requestedRole = dto.role || 'ADVISOR';
    if (requestedRole === 'STUDENT') {
      throw new ForbiddenException(
        'Tài khoản sinh viên do giảng viên khởi tạo từ danh sách lớp. Vui lòng đăng nhập bằng Email HUST hoặc MSSV (mật khẩu ban đầu là MSSV).',
      );
    }

    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('Email này đã được đăng ký trong hệ thống');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({
      data: {
        email,
        passwordHash,
        fullName: dto.fullName.trim(),
        role: SystemRole.ADVISOR,
        mustChangePassword: false,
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
      actorId: user.id,
      action: 'REGISTER_ADVISOR',
      entityType: 'User',
      entityId: user.id,
      metadata: { email: user.email, role: user.role },
    });

    const accessToken = await this.signToken(user.id, user.role);
    return { accessToken, user };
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
