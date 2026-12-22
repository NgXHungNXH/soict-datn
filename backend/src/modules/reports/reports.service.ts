import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { IsEnum, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ReportStatus, SystemRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditService } from '../../common/services/audit.service';
import { AuthUser } from '../../common/decorators/current-user.decorator';

export class SubmitReportDto {
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  weekNumber: number;

  @IsString()
  workDone: string;

  @IsOptional()
  @IsString()
  issues?: string;

  @IsOptional()
  @IsString()
  nextPlan?: string;
}

export class ReviewReportDto {
  @IsEnum(ReportStatus)
  status: ReportStatus;

  @IsOptional()
  @IsString()
  advisorFeedback?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(10)
  score?: number;
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  async listByClass(classId: string, user: AuthUser) {
    const cls = await this.prisma.projectClass.findUnique({ where: { id: classId } });
    if (!cls) throw new NotFoundException('Không tìm thấy lớp đồ án');

    const isAdvisorOrAdmin = user.role === SystemRole.ADMIN || cls.advisorId === user.id;

    if (!isAdvisorOrAdmin) {
      const enrolled = await this.prisma.classEnrollment.findUnique({
        where: { classId_studentId: { classId, studentId: user.id } },
      });
      if (!enrolled) {
        throw new ForbiddenException('Bạn không thuộc lớp đồ án này');
      }
    }

    return this.prisma.weeklyReport.findMany({
      where: isAdvisorOrAdmin
        ? { project: { classId } }
        : { project: { classId, members: { some: { userId: user.id } } } },
      orderBy: [{ weekNumber: 'desc' }, { submittedAt: 'desc' }],
      include: {
        author: { select: { id: true, fullName: true, email: true, studentCode: true } },
        project: { select: { id: true, title: true, type: true, category: true } },
        attachments: { orderBy: { createdAt: 'desc' } },
      },
    });
  }

  async listByProject(projectId: string, user: AuthUser) {
    await this.assertProjectAccess(projectId, user);
    return this.prisma.weeklyReport.findMany({
      where: { projectId },
      orderBy: [{ weekNumber: 'desc' }, { submittedAt: 'desc' }],
      include: {
        author: { select: { id: true, fullName: true, email: true, studentCode: true } },
        attachments: { orderBy: { createdAt: 'desc' } },
        comments: {
          orderBy: { createdAt: 'asc' },
          include: { author: { select: { id: true, fullName: true, role: true } } },
        },
      },
    });
  }

  async submit(
    projectId: string,
    dto: SubmitReportDto,
    file: Express.Multer.File | undefined,
    user: AuthUser,
  ) {
    const project = await this.assertProjectAccess(projectId, user);

    if (!dto.workDone?.trim()) {
      throw new BadRequestException('Vui lòng nhập nội dung công việc đã làm trong tuần');
    }

    // Validate file before writing report
    const savedFile = file ? this.storage.validateAndSave(file) : null;

    const report = await this.prisma.weeklyReport.upsert({
      where: {
        projectId_authorId_weekNumber: {
          projectId,
          authorId: user.id,
          weekNumber: Math.floor(dto.weekNumber),
        },
      },
      update: {
        workDone: dto.workDone.trim(),
        issues: dto.issues?.trim() || null,
        nextPlan: dto.nextPlan?.trim() || null,
        status: ReportStatus.SUBMITTED,
        submittedAt: new Date(),
      },
      create: {
        projectId,
        authorId: user.id,
        weekNumber: Math.floor(dto.weekNumber),
        workDone: dto.workDone.trim(),
        issues: dto.issues?.trim() || null,
        nextPlan: dto.nextPlan?.trim() || null,
        status: ReportStatus.SUBMITTED,
      },
    });

    if (savedFile) {
      await this.prisma.attachment.create({
        data: {
          ...savedFile,
          reportId: report.id,
          uploadedById: user.id,
        },
      });
    }

    // Update individual project progress based on submitted weeks (assuming 12-week cycle) if no tasks exist
    const taskCount = await this.prisma.task.count({ where: { projectId } });
    if (taskCount === 0) {
      const reportCount = await this.prisma.weeklyReport.count({ where: { projectId } });
      const progressPercent = Math.min(100, Math.round((reportCount / 12) * 1000) / 10);
      await this.prisma.project.update({
        where: { id: projectId },
        data: { progressPercent },
      });
    }

    await this.notifications.create({
      userId: project.advisorId,
      title: `Báo cáo Tuần ${report.weekNumber} mới`,
      body: `Sinh viên ${user.fullName} đã nộp Báo cáo Tuần ${report.weekNumber}`,
      type: 'REPORT_SUBMITTED',
      link: `/projects/${projectId}`,
    });

    await this.audit.log({
      actorId: user.id,
      action: 'SUBMIT_WEEKLY_REPORT',
      entityType: 'WeeklyReport',
      entityId: report.id,
      metadata: { projectId, weekNumber: report.weekNumber, hasFile: Boolean(savedFile) },
    });

    return this.prisma.weeklyReport.findUnique({
      where: { id: report.id },
      include: {
        author: { select: { id: true, fullName: true, email: true, studentCode: true } },
        attachments: true,
      },
    });
  }

  async review(reportId: string, dto: ReviewReportDto, user: AuthUser) {
    const report = await this.prisma.weeklyReport.findUnique({
      where: { id: reportId },
      include: { project: true },
    });
    if (!report) throw new NotFoundException('Không tìm thấy báo cáo tuần');

    if (user.role !== SystemRole.ADMIN && report.project.advisorId !== user.id) {
      throw new ForbiddenException('Chỉ GVHD mới có quyền duyệt báo cáo tuần');
    }

    const updated = await this.prisma.weeklyReport.update({
      where: { id: reportId },
      data: {
        status: dto.status,
        advisorFeedback: dto.advisorFeedback?.trim() || null,
        score: dto.score ?? null,
        reviewedAt: new Date(),
      },
      include: {
        author: { select: { id: true, fullName: true, email: true, studentCode: true } },
        attachments: true,
      },
    });

    const statusLabel = dto.status === ReportStatus.APPROVED ? 'Đã duyệt' : 'Yêu cầu chỉnh sửa';
    await this.notifications.create({
      userId: report.authorId,
      title: `GVHD đã đánh giá Báo cáo Tuần ${report.weekNumber}`,
      body: `Trạng thái: ${statusLabel}${dto.score !== undefined ? ` — Điểm: ${dto.score}/10` : ''}`,
      type: 'REPORT_REVIEWED',
      link: `/projects/${report.projectId}`,
    });

    return updated;
  }

  private async assertProjectAccess(projectId: string, user: AuthUser) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: { members: true },
    });
    if (!project) throw new NotFoundException('Không tìm thấy đồ án');
    if (user.role === SystemRole.ADMIN || project.advisorId === user.id) return project;
    if (!project.members.some((m) => m.userId === user.id)) {
      throw new ForbiddenException('Bạn không có quyền truy cập đồ án này');
    }
    return project;
  }
}
