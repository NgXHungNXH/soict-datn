import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { IsBoolean, IsDateString, IsEnum, IsOptional, IsString } from 'class-validator';
import { AppointmentMode, AppointmentStatus, MemberRole, SystemRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { MailService } from '../mail/mail.service';
import { AuditService } from '../../common/services/audit.service';
import { AuthUser } from '../../common/decorators/current-user.decorator';

export class CreateAppointmentDto {
  @IsOptional()
  @IsString()
  projectId?: string;

  @IsOptional()
  @IsString()
  classId?: string;

  @IsString()
  title: string;

  @IsDateString()
  startTime: string;

  @IsOptional()
  @IsDateString()
  endTime?: string;

  @IsEnum(AppointmentMode)
  mode: AppointmentMode;

  @IsString()
  locationOrLink: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class RescheduleAppointmentDto {
  @IsDateString()
  proposedTime: string;

  @IsString()
  rescheduleReason: string;
}

export class RespondRescheduleDto {
  @IsBoolean()
  approve: boolean;
}

export class UpdateAppointmentDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsDateString()
  startTime?: string;

  @IsOptional()
  @IsDateString()
  endTime?: string;

  @IsOptional()
  @IsEnum(AppointmentMode)
  mode?: AppointmentMode;

  @IsOptional()
  @IsString()
  locationOrLink?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

@Injectable()
export class AppointmentsService {
  private readonly logger = new Logger(AppointmentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
  ) {}

  async list(user: AuthUser, projectId?: string, classId?: string) {
    const where: any = {};

    if (projectId) {
      const proj = await this.prisma.project.findUnique({
        where: { id: projectId },
        select: { id: true, classId: true },
      });
      if (!proj) return [];
      where.OR = [
        { projectId: proj.id },
        { projectId: null, classId: proj.classId },
      ];
    } else if (classId) {
      where.OR = [
        { classId, projectId: null },
        { project: { classId } },
      ];
    } else if (user.role === SystemRole.ADVISOR) {
      where.OR = [
        { project: { advisorId: user.id } },
        { projectClass: { advisorId: user.id } },
      ];
    } else if (user.role === SystemRole.STUDENT) {
      where.OR = [
        { project: { members: { some: { userId: user.id } } } },
        { projectId: null, projectClass: { enrollments: { some: { studentId: user.id } } } },
      ];
    }

    return this.prisma.appointment.findMany({
      where,
      orderBy: { startTime: 'asc' },
      include: {
        project: {
          select: {
            id: true,
            title: true,
            type: true,
            advisor: { select: { id: true, fullName: true, email: true } },
            members: {
              include: { user: { select: { id: true, fullName: true, email: true } } },
            },
          },
        },
        projectClass: {
          select: {
            id: true,
            code: true,
            name: true,
            semester: true,
            advisor: { select: { id: true, fullName: true, email: true } },
          },
        },
        creator: { select: { id: true, fullName: true, email: true } },
      },
    });
  }

  async create(dto: CreateAppointmentDto, user: AuthUser) {
    const start = new Date(dto.startTime);
    if (isNaN(start.getTime())) {
      throw new BadRequestException('Thời gian bắt đầu không hợp lệ');
    }

    // ---- CASE A: Class-wide appointment for all students in a class ----
    if (!dto.projectId && dto.classId) {
      const cls = await this.prisma.projectClass.findUnique({
        where: { id: dto.classId },
        include: {
          enrollments: {
            include: { student: { select: { id: true, fullName: true, email: true } } },
          },
        },
      });
      if (!cls) throw new NotFoundException('Không tìm thấy lớp đồ án');
      if (user.role !== SystemRole.ADMIN && cls.advisorId !== user.id) {
        throw new ForbiddenException('Chỉ GVHD quản lý lớp mới có quyền đặt lịch hẹn chung cho lớp');
      }

      const appointment = await this.prisma.appointment.create({
        data: {
          projectId: null,
          classId: cls.id,
          creatorId: user.id,
          title: dto.title.trim(),
          startTime: start,
          endTime: dto.endTime ? new Date(dto.endTime) : new Date(start.getTime() + 60 * 60 * 1000),
          mode: dto.mode,
          locationOrLink: dto.locationOrLink.trim(),
          notes: dto.notes?.trim() || null,
          status: AppointmentStatus.CONFIRMED,
        },
        include: {
          projectClass: { select: { id: true, code: true, name: true, semester: true } },
          creator: { select: { id: true, fullName: true, email: true } },
        },
      });

      const studentIds = cls.enrollments.map((e) => e.studentId);
      const studentEmails = cls.enrollments.map((e) => e.student.email);

      if (studentIds.length > 0) {
        await this.notifications.createMany(studentIds, {
          title: `Lịch hẹn chung lớp ${cls.code || cls.name}`,
          body: `${dto.title} — ${start.toLocaleString('vi-VN')} (${dto.mode})`,
          type: 'APPOINTMENT_CREATED',
          link: `/appointments`,
        });

        await this.mail.sendMail(
          studentEmails,
          `[SoICT] Lịch hẹn chung lớp ${cls.code || cls.name}: ${dto.title}`,
          this.buildEmailHtml(
            `Lịch hẹn chung lớp ${cls.code || cls.name}`,
            `GVHD <b>${user.fullName}</b> đã đặt lịch hẹn chung cho toàn bộ sinh viên lớp <b>${cls.name}</b>.`,
            appointment,
          ),
        );
      }

      await this.audit.log({
        actorId: user.id,
        action: 'CREATE_CLASS_APPOINTMENT',
        entityType: 'Appointment',
        entityId: appointment.id,
        metadata: { classId: cls.id, title: appointment.title, mode: appointment.mode },
      });

      return appointment;
    }

    // ---- CASE B: Per-project appointment ----
    if (!dto.projectId) {
      throw new BadRequestException('Vui lòng chọn đồ án hoặc chọn lớp để đặt lịch hẹn');
    }

    const project = await this.prisma.project.findUnique({
      where: { id: dto.projectId },
      include: {
        members: { include: { user: { select: { id: true, fullName: true, email: true } } } },
      },
    });
    if (!project) throw new NotFoundException('Không tìm thấy đồ án');

    if (user.role !== SystemRole.ADMIN && project.advisorId !== user.id) {
      throw new ForbiddenException('Chỉ GVHD mới có quyền đặt lịch hẹn');
    }

    const appointment = await this.prisma.appointment.create({
      data: {
        projectId: dto.projectId,
        classId: project.classId,
        creatorId: user.id,
        title: dto.title.trim(),
        startTime: start,
        endTime: dto.endTime ? new Date(dto.endTime) : new Date(start.getTime() + 60 * 60 * 1000),
        mode: dto.mode,
        locationOrLink: dto.locationOrLink.trim(),
        notes: dto.notes?.trim() || null,
        status: AppointmentStatus.PENDING,
      },
      include: {
        project: { select: { id: true, title: true, type: true } },
        projectClass: { select: { id: true, code: true, name: true, semester: true } },
        creator: { select: { id: true, fullName: true, email: true } },
      },
    });

    const memberIds = project.members.map((m) => m.userId);
    const memberEmails = project.members.map((m) => m.user.email);

    await this.notifications.createMany(memberIds, {
      title: 'Lời mời lịch hẹn mới từ GVHD',
      body: `${dto.title} — ${start.toLocaleString('vi-VN')} (${dto.mode})`,
      type: 'APPOINTMENT_CREATED',
      link: `/projects/${dto.projectId}?tab=appointments`,
    });

    await this.mail.sendMail(
      memberEmails,
      `[SoICT] Lời mời lịch hẹn: ${dto.title}`,
      this.buildEmailHtml(
        'Lời mời lịch hẹn mới',
        `GVHD <b>${user.fullName}</b> đã đặt lịch hẹn cho đồ án <b>${project.title}</b>.`,
        appointment,
      ),
    );

    await this.audit.log({
      actorId: user.id,
      action: 'CREATE_APPOINTMENT',
      entityType: 'Appointment',
      entityId: appointment.id,
      metadata: { title: appointment.title, mode: appointment.mode },
    });

    return appointment;
  }

  async update(id: string, dto: UpdateAppointmentDto, user: AuthUser) {
    const appt = await this.prisma.appointment.findUnique({
      where: { id },
      include: {
        project: {
          include: {
            members: { include: { user: { select: { id: true, email: true } } } },
          },
        },
        projectClass: {
          include: {
            enrollments: { include: { student: { select: { id: true, email: true } } } },
          },
        },
      },
    });
    if (!appt) throw new NotFoundException('Không tìm thấy lịch hẹn');

    const ownerAdvisorId = appt.project?.advisorId || appt.projectClass?.advisorId;
    if (user.role !== SystemRole.ADMIN && ownerAdvisorId !== user.id) {
      throw new ForbiddenException('Chỉ GVHD quản lý mới có quyền chỉnh sửa lịch hẹn này');
    }

    const data: any = {};
    if (dto.title !== undefined) data.title = dto.title.trim();
    if (dto.mode !== undefined) data.mode = dto.mode;
    if (dto.locationOrLink !== undefined) data.locationOrLink = dto.locationOrLink.trim();
    if (dto.notes !== undefined) data.notes = dto.notes.trim() || null;
    if (dto.startTime !== undefined) {
      const start = new Date(dto.startTime);
      if (isNaN(start.getTime())) {
        throw new BadRequestException('Thời gian bắt đầu không hợp lệ');
      }
      data.startTime = start;
      data.endTime = dto.endTime
        ? new Date(dto.endTime)
        : new Date(start.getTime() + 60 * 60 * 1000);
      data.reminderSent = false;
    }

    const updated = await this.prisma.appointment.update({
      where: { id },
      data,
      include: {
        project: { select: { id: true, title: true, type: true } },
        projectClass: { select: { id: true, code: true, name: true, semester: true } },
        creator: { select: { id: true, fullName: true, email: true } },
      },
    });

    const recipientIds = appt.project
      ? appt.project.members.map((m) => m.userId)
      : appt.projectClass?.enrollments.map((e) => e.studentId) || [];

    if (recipientIds.length > 0) {
      await this.notifications.createMany(recipientIds, {
        title: `GVHD đã cập nhật lịch hẹn: ${updated.title}`,
        body: `Thời gian: ${updated.startTime.toLocaleString('vi-VN')} (${updated.mode})`,
        type: 'APPOINTMENT_CREATED',
        link: appt.projectId ? `/projects/${appt.projectId}?tab=appointments` : '/appointments',
      });
    }

    await this.audit.log({
      actorId: user.id,
      action: 'UPDATE_APPOINTMENT',
      entityType: 'Appointment',
      entityId: id,
      metadata: { title: updated.title, startTime: updated.startTime },
    });

    return updated;
  }

  async remove(id: string, user: AuthUser) {
    const appt = await this.prisma.appointment.findUnique({
      where: { id },
      include: {
        project: {
          include: {
            members: { select: { userId: true } },
          },
        },
        projectClass: {
          include: {
            enrollments: { select: { studentId: true } },
          },
        },
      },
    });
    if (!appt) throw new NotFoundException('Không tìm thấy lịch hẹn');

    const ownerAdvisorId = appt.project?.advisorId || appt.projectClass?.advisorId;
    if (user.role !== SystemRole.ADMIN && ownerAdvisorId !== user.id) {
      throw new ForbiddenException('Chỉ GVHD quản lý mới có quyền xóa lịch hẹn này');
    }

    const recipientIds = appt.project
      ? appt.project.members.map((m) => m.userId)
      : appt.projectClass?.enrollments.map((e) => e.studentId) || [];

    await this.prisma.appointment.delete({ where: { id } });

    if (recipientIds.length > 0) {
      await this.notifications.createMany(recipientIds, {
        title: `GVHD đã hủy lịch hẹn: ${appt.title}`,
        body: `Buổi hẹn lúc ${appt.startTime.toLocaleString('vi-VN')} đã bị xóa bởi giảng viên.`,
        type: 'APPOINTMENT_CANCELLED',
        link: '/appointments',
      });
    }

    await this.audit.log({
      actorId: user.id,
      action: 'DELETE_APPOINTMENT',
      entityType: 'Appointment',
      entityId: id,
      metadata: { title: appt.title },
    });

    return { deleted: true };
  }

  async confirm(id: string, user: AuthUser) {
    const appt = await this.getWithProject(id);
    if (!appt.project) {
      throw new BadRequestException('Lịch hẹn chung cả lớp đã được xác nhận mặc định');
    }
    this.assertCanRespondAsStudent(appt, user);

    const updated = await this.prisma.appointment.update({
      where: { id },
      data: {
        status: AppointmentStatus.CONFIRMED,
        proposedTime: null,
        rescheduleReason: null,
      },
      include: {
        project: { select: { id: true, title: true, advisorId: true, advisor: { select: { email: true } } } },
      },
    });

    await this.notifications.create({
      userId: appt.project.advisorId,
      title: 'Lịch hẹn đã được xác nhận',
      body: `${user.fullName} đã xác nhận tham gia "${appt.title}"`,
      type: 'APPOINTMENT_CONFIRMED',
      link: `/appointments`,
    });

    if (updated.project?.advisor?.email) {
      await this.mail.sendMail(
        updated.project.advisor.email,
        `[SoICT] Đã xác nhận lịch hẹn: ${appt.title}`,
        this.buildEmailHtml(
          'Xác nhận lịch hẹn',
          `Sinh viên <b>${user.fullName}</b> đã xác nhận tham gia buổi hẹn.`,
          updated,
        ),
      );
    }

    return updated;
  }

  async reschedule(id: string, dto: RescheduleAppointmentDto, user: AuthUser) {
    const appt = await this.getWithProject(id);
    if (!appt.project) {
      throw new BadRequestException('Không thể đề xuất đổi lịch đối với lịch hẹn chung cả lớp');
    }
    this.assertCanRespondAsStudent(appt, user);

    const proposed = new Date(dto.proposedTime);
    if (isNaN(proposed.getTime()) || proposed.getTime() < Date.now()) {
      throw new BadRequestException('Khung giờ đề xuất mới phải lớn hơn thời gian hiện tại');
    }

    const updated = await this.prisma.appointment.update({
      where: { id },
      data: {
        status: AppointmentStatus.RESCHEDULE_REQUESTED,
        proposedTime: proposed,
        rescheduleReason: dto.rescheduleReason.trim(),
      },
      include: {
        project: { select: { id: true, title: true, advisorId: true, advisor: { select: { email: true } } } },
      },
    });

    await this.notifications.create({
      userId: appt.project.advisorId,
      title: 'Đề xuất đổi lịch hẹn',
      body: `${user.fullName} đề xuất đổi "${appt.title}" sang ${proposed.toLocaleString('vi-VN')}`,
      type: 'APPOINTMENT_RESCHEDULE',
      link: `/appointments`,
    });

    if (updated.project?.advisor?.email) {
      await this.mail.sendMail(
        updated.project.advisor.email,
        `[SoICT] Đề xuất đổi lịch: ${appt.title}`,
        `<div style="font-family:sans-serif;line-height:1.5">
          <h3>Đề xuất đổi lịch hẹn</h3>
          <p>Sinh viên <b>${user.fullName}</b> đề xuất đổi lịch hẹn <b>${appt.title}</b>.</p>
          <p><b>Thời gian mới đề xuất:</b> ${proposed.toLocaleString('vi-VN')}</p>
          <p><b>Lý do:</b> ${dto.rescheduleReason}</p>
        </div>`,
      );
    }

    return updated;
  }

  async respondReschedule(id: string, dto: RespondRescheduleDto, user: AuthUser) {
    const appt = await this.getWithProject(id);
    if (!appt.project) {
      throw new BadRequestException('Lịch hẹn chung cả lớp không có đề xuất đổi lịch');
    }
    if (user.role !== SystemRole.ADMIN && appt.project.advisorId !== user.id) {
      throw new ForbiddenException('Chỉ GVHD mới có quyền duyệt đề xuất đổi lịch');
    }
    if (appt.status !== AppointmentStatus.RESCHEDULE_REQUESTED) {
      throw new BadRequestException('Lịch hẹn này không có đề xuất đổi lịch chờ duyệt');
    }

    const updated = await this.prisma.appointment.update({
      where: { id },
      data: dto.approve && appt.proposedTime
        ? {
            startTime: appt.proposedTime,
            endTime: new Date(appt.proposedTime.getTime() + 60 * 60 * 1000),
            status: AppointmentStatus.CONFIRMED,
            proposedTime: null,
            rescheduleReason: null,
            reminderSent: false,
          }
        : {
            status: AppointmentStatus.PENDING,
            proposedTime: null,
            rescheduleReason: null,
          },
      include: {
        project: {
          include: {
            members: { include: { user: { select: { id: true, email: true } } } },
          },
        },
      },
    });

    const memberIds = updated.project?.members.map((m) => m.userId) || [];
    const memberEmails = updated.project?.members.map((m) => m.user.email) || [];
    const decisionText = dto.approve ? 'ĐỒNG Ý đổi lịch' : 'TỪ CHỐI đề xuất đổi lịch';

    if (memberIds.length > 0) {
      await this.notifications.createMany(memberIds, {
        title: `GVHD đã ${decisionText}`,
        body: `Lịch hẹn "${appt.title}" — ${updated.startTime.toLocaleString('vi-VN')}`,
        type: 'APPOINTMENT_RESCHEDULE_RESPONSE',
        link: `/appointments`,
      });

      await this.mail.sendMail(
        memberEmails,
        `[SoICT] Phản hồi đổi lịch: ${appt.title}`,
        this.buildEmailHtml(
          `GVHD đã ${decisionText}`,
          `Phản hồi từ <b>${user.fullName}</b> cho yêu cầu đổi lịch hẹn đồ án <b>${updated.project?.title || ''}</b>.`,
          updated,
        ),
      );
    }

    return updated;
  }

  @Cron(CronExpression.EVERY_10_MINUTES)
  async sendUpcomingReminders() {
    const now = new Date();
    const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const upcoming = await this.prisma.appointment.findMany({
      where: {
        status: AppointmentStatus.CONFIRMED,
        reminderSent: false,
        startTime: { gte: now, lte: in24h },
      },
      include: {
        project: {
          include: {
            advisor: { select: { id: true, email: true } },
            members: { include: { user: { select: { id: true, email: true } } } },
          },
        },
        projectClass: {
          include: {
            advisor: { select: { id: true, email: true } },
            enrollments: { include: { student: { select: { id: true, email: true } } } },
          },
        },
      },
    });

    for (const appt of upcoming) {
      let emails: string[] = [];
      let userIds: string[] = [];
      if (appt.project) {
        emails = [appt.project.advisor.email, ...appt.project.members.map((m) => m.user.email)];
        userIds = [appt.project.advisorId, ...appt.project.members.map((m) => m.userId)];
      } else if (appt.projectClass) {
        emails = [
          appt.projectClass.advisor.email,
          ...appt.projectClass.enrollments.map((e) => e.student.email),
        ];
        userIds = [
          appt.projectClass.advisorId,
          ...appt.projectClass.enrollments.map((e) => e.studentId),
        ];
      }

      if (emails.length > 0) {
        await this.mail.sendMail(
          emails,
          `[SoICT] Nhắc lịch hẹn sắp diễn ra: ${appt.title}`,
          this.buildEmailHtml('Nhắc lịch hẹn', 'Bạn có lịch hẹn đồ án trong vòng 24 giờ tới.', appt),
        );
      }
      if (userIds.length > 0) {
        await this.notifications.createMany(userIds, {
          title: 'Nhắc lịch hẹn sắp diễn ra',
          body: `${appt.title} lúc ${appt.startTime.toLocaleString('vi-VN')}`,
          type: 'APPOINTMENT_REMINDER',
          link: `/appointments`,
        });
      }
      await this.prisma.appointment.update({
        where: { id: appt.id },
        data: { reminderSent: true },
      });
      this.logger.log(`Sent reminder for appointment ${appt.id}`);
    }
  }

  private async getWithProject(id: string) {
    const appt = await this.prisma.appointment.findUnique({
      where: { id },
      include: { project: { include: { members: true } } },
    });
    if (!appt) throw new NotFoundException('Không tìm thấy lịch hẹn');
    return appt;
  }

  private assertCanRespondAsStudent(appt: any, user: AuthUser) {
    if (user.role === SystemRole.ADMIN || appt.project.advisorId === user.id) return;
    const member = appt.project.members.find((m: any) => m.userId === user.id);
    if (!member) {
      throw new ForbiddenException('Bạn không thuộc đồ án của lịch hẹn này');
    }
    if (member.role === MemberRole.MEMBER) {
      throw new ForbiddenException('Chỉ Sinh viên cá nhân hoặc Trưởng nhóm mới xác nhận/đổi lịch hẹn');
    }
  }

  private buildEmailHtml(heading: string, intro: string, appt: any) {
    return `<div style="font-family:Arial,sans-serif;max-width:560px;line-height:1.6;color:#1e293b">
      <h2 style="color:#4f46e5;margin-bottom:8px">${heading}</h2>
      <p>${intro}</p>
      <table style="border-collapse:collapse;width:100%;background:#f8fafc;border-radius:8px;padding:12px">
        <tr><td style="padding:6px 10px;font-weight:bold">Tiêu đề:</td><td style="padding:6px 10px">${appt.title}</td></tr>
        <tr><td style="padding:6px 10px;font-weight:bold">Thời gian:</td><td style="padding:6px 10px">${new Date(appt.startTime).toLocaleString('vi-VN')}</td></tr>
        <tr><td style="padding:6px 10px;font-weight:bold">Hình thức:</td><td style="padding:6px 10px">${appt.mode}</td></tr>
        <tr><td style="padding:6px 10px;font-weight:bold">Địa điểm / Link:</td><td style="padding:6px 10px">${appt.locationOrLink}</td></tr>
        ${appt.notes ? `<tr><td style="padding:6px 10px;font-weight:bold">Ghi chú:</td><td style="padding:6px 10px">${appt.notes}</td></tr>` : ''}
      </table>
    </div>`;
  }
}
