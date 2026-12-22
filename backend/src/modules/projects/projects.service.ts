import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { MemberRole, ProjectCategory, ProjectType, SystemRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/services/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUser } from '../../common/decorators/current-user.decorator';

export class InitialMemberDto {
  @IsString()
  userId: string;

  @IsEnum(MemberRole)
  role: MemberRole;
}

export class CreateProjectDto {
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(ProjectType)
  type: ProjectType;

  @IsOptional()
  @IsEnum(ProjectCategory)
  category?: ProjectCategory;

  @IsString()
  classId: string;

  @IsOptional()
  @IsString()
  advisorId?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InitialMemberDto)
  members?: InitialMemberDto[];
}

export class AddMemberDto {
  @IsString()
  userId: string;

  @IsEnum(MemberRole)
  role: MemberRole;
}

export class UpdateMemberRoleDto {
  @IsEnum(MemberRole)
  role: MemberRole;
}

export class CreateMilestoneDto {
  @IsString()
  title: string;

  @IsDateString()
  dueDate: string;
}

export class MemberGradeInputDto {
  @IsString()
  memberId: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(10)
  processScore?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(10)
  finalScore?: number | null;

  @IsOptional()
  @IsString()
  gradeComment?: string;
}

export class SaveProjectGradesDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MemberGradeInputDto)
  grades: MemberGradeInputDto[];
}

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async findAll(
    user: AuthUser,
    query: { classId?: string; type?: ProjectType; category?: ProjectCategory; search?: string },
  ) {
    const where: any = {};
    if (query.classId) where.classId = query.classId;
    if (query.type) where.type = query.type;
    if (query.category) where.category = query.category;
    if (query.search) {
      where.title = { contains: query.search, mode: 'insensitive' };
    }

    if (user.role === SystemRole.ADVISOR) {
      where.advisorId = user.id;
    } else if (user.role === SystemRole.STUDENT) {
      where.members = { some: { userId: user.id } };
    }

    return this.prisma.project.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      include: {
        projectClass: { include: { course: true } },
        advisor: { select: { id: true, fullName: true, email: true } },
        members: {
          include: {
            user: { select: { id: true, fullName: true, email: true, studentCode: true } },
          },
        },
        _count: {
          select: { tasks: true, weeklyReports: true, appointments: true },
        },
      },
    });
  }

  async findById(id: string, user: AuthUser) {
    const project = await this.prisma.project.findUnique({
      where: { id },
      include: {
        projectClass: { include: { course: true } },
        advisor: { select: { id: true, fullName: true, email: true } },
        members: {
          orderBy: { joinedAt: 'asc' },
          include: {
            user: { select: { id: true, fullName: true, email: true, studentCode: true, role: true } },
          },
        },
        milestones: { orderBy: { dueDate: 'asc' } },
        _count: {
          select: { tasks: true, weeklyReports: true, appointments: true },
        },
      },
    });
    if (!project) throw new NotFoundException('Không tìm thấy đồ án');

    this.assertAccess(project, user);
    return project;
  }

  async create(dto: CreateProjectDto, user: AuthUser) {
    const projectClass = await this.prisma.projectClass.findUnique({ where: { id: dto.classId } });
    if (!projectClass) throw new NotFoundException('Không tìm thấy lớp đồ án');

    const advisorId =
      user.role === SystemRole.ADMIN && dto.advisorId ? dto.advisorId : projectClass.advisorId;

    const project = await this.prisma.project.create({
      data: {
        title: dto.title.trim(),
        description: dto.description?.trim(),
        type: dto.type,
        category: dto.category || projectClass.defaultCategory || ProjectCategory.DATN,
        classId: dto.classId,
        advisorId,
        members: dto.members?.length
          ? {
              create: dto.members.map((m) => ({
                userId: m.userId,
                role: dto.type === ProjectType.INDIVIDUAL ? MemberRole.SOLO : m.role,
              })),
            }
          : undefined,
      },
      include: {
        projectClass: { include: { course: true } },
        advisor: { select: { id: true, fullName: true, email: true } },
        members: {
          include: {
            user: { select: { id: true, fullName: true, email: true, studentCode: true } },
          },
        },
      },
    });

    await this.audit.log({
      actorId: user.id,
      action: 'CREATE_PROJECT',
      entityType: 'Project',
      entityId: project.id,
      metadata: { title: project.title, type: project.type },
    });

    if (dto.members?.length) {
      await this.notifications.createMany(
        dto.members.map((m) => m.userId),
        {
          title: 'Bạn đã được thêm vào đồ án mới',
          body: `Đồ án: ${project.title}`,
          type: 'PROJECT_ASSIGNED',
          link: `/projects/${project.id}`,
        },
      );
    }

    return project;
  }

  async addMember(projectId: string, dto: AddMemberDto, user: AuthUser) {
    const project = await this.findById(projectId, user);
    await this.assertCanManageMembers(project, user);

    const member = await this.prisma.projectMember.upsert({
      where: { projectId_userId: { projectId, userId: dto.userId } },
      update: { role: dto.role },
      create: { projectId, userId: dto.userId, role: dto.role },
      include: {
        user: { select: { id: true, fullName: true, email: true, studentCode: true } },
      },
    });

    await this.syncRegistrationMembers(projectId);

    await this.notifications.create({
      userId: dto.userId,
      title: 'Thêm vào Workspace đồ án',
      body: `Bạn đã được thêm vào "${project.title}"`,
      type: 'MEMBER_ADDED',
      link: `/projects/${projectId}`,
    });

    return member;
  }

  async updateMemberRole(
    projectId: string,
    memberId: string,
    dto: UpdateMemberRoleDto,
    user: AuthUser,
  ) {
    const project = await this.findById(projectId, user);
    await this.assertCanManageMembers(project, user);

    const updated = await this.prisma.projectMember.update({
      where: { id: memberId },
      data: { role: dto.role },
      include: {
        user: { select: { id: true, fullName: true, email: true, studentCode: true } },
      },
    });

    await this.syncRegistrationMembers(projectId);
    return updated;
  }

  async removeMember(projectId: string, memberId: string, user: AuthUser) {
    const project = await this.findById(projectId, user);
    await this.assertCanManageMembers(project, user);

    const existingMember = await this.prisma.projectMember.findUnique({
      where: { id: memberId },
    });
    if (!existingMember || existingMember.projectId !== projectId) {
      throw new NotFoundException('Không tìm thấy thành viên trong đồ án');
    }

    await this.prisma.projectMember.delete({ where: { id: memberId } });
    await this.syncRegistrationMembers(projectId);

    await this.notifications.create({
      userId: existingMember.userId,
      title: 'Bạn đã được xóa khỏi nhóm đồ án',
      body: `Bạn không còn thuộc "${project.title}" và có thể đăng ký đề tài mới trong lớp.`,
      type: 'MEMBER_REMOVED',
      link: `/classes/${project.classId}`,
    });

    return { deleted: true };
  }

  private async syncRegistrationMembers(projectId: string) {
    const reg = await this.prisma.topicRegistration.findUnique({
      where: { projectId },
    });
    if (!reg) return;

    const currentMembers = await this.prisma.projectMember.findMany({
      where: { projectId },
      orderBy: { joinedAt: 'asc' },
    });
    const nextMemberIds = currentMembers.map((m) => m.userId);
    const leader = currentMembers.find((m) => m.role === MemberRole.LEADER);
    const nextLeaderId = leader?.userId || nextMemberIds[0] || null;

    await this.prisma.topicRegistration.update({
      where: { id: reg.id },
      data: {
        memberIds: nextMemberIds,
        leaderId: nextLeaderId,
        ...(nextMemberIds.length > 0 && !nextMemberIds.includes(reg.submittedById)
          ? { submittedById: nextLeaderId || nextMemberIds[0] }
          : {}),
      },
    });
  }

  async getMilestones(projectId: string, user: AuthUser) {
    await this.findById(projectId, user);
    return this.prisma.milestone.findMany({
      where: { projectId },
      orderBy: { dueDate: 'asc' },
      include: { _count: { select: { tasks: true } } },
    });
  }

  async createMilestone(projectId: string, dto: CreateMilestoneDto, user: AuthUser) {
    await this.findById(projectId, user);
    return this.prisma.milestone.create({
      data: {
        projectId,
        title: dto.title.trim(),
        dueDate: new Date(dto.dueDate),
      },
    });
  }

  // ==================== PROJECT GRADING ====================

  private async computePhase1AvgMap(classId: string, studentIds: string[]) {
    const map = new Map<string, number | null>();
    if (studentIds.length === 0) return map;

    const assignments = await this.prisma.classAssignment.findMany({
      where: { classId },
      select: {
        id: true,
        maxScore: true,
        submissions: {
          where: { studentId: { in: studentIds }, score: { not: null } },
          select: { studentId: true, score: true },
        },
      },
    });

    for (const sid of studentIds) {
      const scores: number[] = [];
      for (const as of assignments) {
        const sub = as.submissions.find((s) => s.studentId === sid);
        if (sub && sub.score !== null && sub.score !== undefined) {
          const normalized = as.maxScore > 0 ? (Number(sub.score) / as.maxScore) * 10 : Number(sub.score);
          scores.push(normalized);
        }
      }
      if (scores.length > 0) {
        const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
        map.set(sid, Math.round(avg * 2) / 2); // rounded to .0 or .5
      } else {
        map.set(sid, null);
      }
    }
    return map;
  }

  async getGrades(projectId: string, user: AuthUser) {
    const project = await this.findById(projectId, user);
    const isAdvisor = user.role === SystemRole.ADMIN || project.advisorId === user.id;
    const isProject1 = project.category === ProjectCategory.PROJECT_1;

    const studentIds = project.members.map((m) => m.userId);
    const phase1Map = isProject1
      ? await this.computePhase1AvgMap(project.classId, studentIds)
      : new Map<string, number | null>();

    const visibleMembers = isAdvisor
      ? project.members
      : project.members.filter((m) => m.userId === user.id);

    return {
      projectId: project.id,
      title: project.title,
      type: project.type,
      category: project.category,
      isProject1,
      members: visibleMembers.map((m) => {
        const phase1Avg = isProject1 ? (phase1Map.get(m.userId) ?? null) : null;
        const effectiveQT = isProject1 ? phase1Avg : (m.processScore ?? null);
        const effectiveCK = m.finalScore ?? null;
        const effectiveTotal =
          effectiveQT !== null && effectiveCK !== null
            ? Math.round(((effectiveQT + effectiveCK) / 2) * 100) / 100
            : m.totalScore ?? null;
        return {
          memberId: m.id,
          userId: m.userId,
          role: m.role,
          user: m.user,
          phase1AvgScore: phase1Avg,
          processScore: effectiveQT,
          finalScore: effectiveCK,
          totalScore: effectiveTotal,
          gradeComment: m.gradeComment ?? null,
          gradedAt: m.gradedAt ?? null,
        };
      }),
    };
  }

  async saveGrades(projectId: string, dto: SaveProjectGradesDto, user: AuthUser) {
    const project = await this.findById(projectId, user);
    if (user.role !== SystemRole.ADMIN && project.advisorId !== user.id) {
      throw new ForbiddenException('Chỉ GVHD mới có quyền chấm điểm đồ án');
    }

    const isProject1 = project.category === ProjectCategory.PROJECT_1;
    const studentIds = project.members.map((m) => m.userId);
    const phase1Map = isProject1
      ? await this.computePhase1AvgMap(project.classId, studentIds)
      : new Map<string, number | null>();

    const memberMap = new Map(project.members.map((m) => [m.id, m]));

    for (const item of dto.grades) {
      const member = memberMap.get(item.memberId);
      if (!member) continue;

      const qt = isProject1
        ? (phase1Map.get(member.userId) ?? null)
        : item.processScore !== undefined && item.processScore !== null
          ? Number(item.processScore)
          : null;
      const ck =
        item.finalScore !== undefined && item.finalScore !== null ? Number(item.finalScore) : null;
      const total = qt !== null && ck !== null ? Math.round(((qt + ck) / 2) * 100) / 100 : null;

      await this.prisma.projectMember.update({
        where: { id: member.id },
        data: {
          processScore: qt,
          finalScore: ck,
          totalScore: total,
          gradeComment: item.gradeComment?.trim() || null,
          gradedAt: new Date(),
        },
      });

      const scoreSummary = [
        qt !== null ? `QT: ${qt}` : null,
        ck !== null ? `CK: ${ck}` : null,
        total !== null ? `Tổng kết: ${total}` : null,
      ]
        .filter(Boolean)
        .join(' • ');

      if (scoreSummary) {
        await this.notifications.create({
          userId: member.userId,
          title: `GVHD đã chấm điểm đồ án: ${project.title}`,
          body: scoreSummary,
          type: 'PROJECT_GRADED',
          link: `/projects/${project.id}?tab=grades`,
        });
      }
    }

    await this.audit.log({
      actorId: user.id,
      action: 'GRADE_PROJECT',
      entityType: 'Project',
      entityId: project.id,
      metadata: { count: dto.grades.length },
    });

    return this.getGrades(projectId, user);
  }

  async getMyGrades(user: AuthUser) {
    const memberships = await this.prisma.projectMember.findMany({
      where: { userId: user.id },
      orderBy: { joinedAt: 'desc' },
      include: {
        project: {
          include: {
            projectClass: { include: { course: true } },
            advisor: { select: { id: true, fullName: true, email: true } },
          },
        },
      },
    });

    const p1ClassIds = [
      ...new Set(
        memberships
          .filter((m) => m.project.category === ProjectCategory.PROJECT_1)
          .map((m) => m.project.classId),
      ),
    ];

    const phase1ByClass = new Map<string, number | null>();
    for (const cid of p1ClassIds) {
      const map = await this.computePhase1AvgMap(cid, [user.id]);
      phase1ByClass.set(cid, map.get(user.id) ?? null);
    }

    return memberships.map((m) => {
      const isP1 = m.project.category === ProjectCategory.PROJECT_1;
      const qt = isP1 ? (phase1ByClass.get(m.project.classId) ?? null) : (m.processScore ?? null);
      const ck = m.finalScore ?? null;
      const total = qt !== null && ck !== null ? Math.round(((qt + ck) / 2) * 100) / 100 : m.totalScore ?? null;
      return {
        memberId: m.id,
        projectId: m.projectId,
        projectTitle: m.project.title,
        projectType: m.project.type,
        category: m.project.category,
        role: m.role,
        classCode: m.project.projectClass.code || m.project.projectClass.course.code,
        className: m.project.projectClass.name,
        courseCode: m.project.projectClass.course.code,
        semester: m.project.projectClass.semester || '2026.1',
        advisorName: m.project.advisor.fullName,
        processScore: qt,
        finalScore: ck,
        totalScore: total,
        gradeComment: m.gradeComment ?? null,
        gradedAt: m.gradedAt ?? null,
      };
    });
  }

  async getDossier(projectId: string, user: AuthUser) {
    const project = await this.findById(projectId, user);
    const memberIds = project.members.map((m) => m.userId);

    const [weeklyReports, tasks, registration, classAssignments] = await Promise.all([
      this.prisma.weeklyReport.findMany({
        where: { projectId },
        orderBy: [{ weekNumber: 'asc' }, { submittedAt: 'asc' }],
        include: {
          author: { select: { id: true, fullName: true, studentCode: true, email: true } },
          attachments: {
            include: { uploadedBy: { select: { id: true, fullName: true } } },
            orderBy: { createdAt: 'desc' },
          },
        },
      }),
      this.prisma.task.findMany({
        where: { projectId },
        orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
        include: {
          assignee: { select: { id: true, fullName: true, studentCode: true } },
          milestone: { select: { id: true, title: true, dueDate: true } },
          attachments: {
            include: { uploadedBy: { select: { id: true, fullName: true } } },
            orderBy: { createdAt: 'desc' },
          },
        },
      }),
      this.prisma.topicRegistration.findUnique({
        where: { projectId },
        include: {
          submittedBy: { select: { id: true, fullName: true } },
          topicProposal: true,
        },
      }),
      this.prisma.classAssignment.findMany({
        where: { classId: project.classId },
        orderBy: { createdAt: 'asc' },
        include: {
          creator: { select: { id: true, fullName: true } },
          submissions: {
            where:
              memberIds.length > 0 ? { studentId: { in: memberIds } } : { studentId: '__none__' },
            include: { student: { select: { id: true, fullName: true, studentCode: true } } },
          },
        },
      }),
    ]);

    type DossierSource =
      | 'WEEKLY_REPORT'
      | 'TASK'
      | 'REGISTRATION'
      | 'TOPIC_PROPOSAL'
      | 'ASSIGNMENT'
      | 'SUBMISSION';

    const files: {
      id: string;
      source: DossierSource;
      sourceLabel: string;
      fileName: string;
      fileUrl: string;
      fileSize: number;
      uploadedBy: string;
      createdAt: Date;
      weekNumber?: number;
    }[] = [];

    for (const r of weeklyReports) {
      for (const att of r.attachments) {
        files.push({
          id: `wr-${att.id}`,
          source: 'WEEKLY_REPORT',
          sourceLabel: `Báo cáo Tuần ${r.weekNumber} (${r.author.fullName})`,
          fileName: att.fileName,
          fileUrl: att.fileUrl,
          fileSize: att.fileSize,
          uploadedBy: att.uploadedBy?.fullName || r.author.fullName,
          createdAt: att.createdAt,
          weekNumber: r.weekNumber,
        });
      }
    }

    for (const t of tasks) {
      for (const att of t.attachments) {
        files.push({
          id: `task-${att.id}`,
          source: 'TASK',
          sourceLabel: `Task: ${t.title}`,
          fileName: att.fileName,
          fileUrl: att.fileUrl,
          fileSize: att.fileSize,
          uploadedBy: att.uploadedBy?.fullName || t.assignee?.fullName || 'Thành viên',
          createdAt: att.createdAt,
        });
      }
    }

    if (registration?.fileUrl) {
      files.push({
        id: `reg-${registration.id}`,
        source: 'REGISTRATION',
        sourceLabel: 'Phiếu đăng ký đề tài / Đề cương',
        fileName: registration.fileName || 'Tệp đề cương',
        fileUrl: registration.fileUrl,
        fileSize: registration.fileSize || 0,
        uploadedBy: registration.submittedBy?.fullName || 'Sinh viên',
        createdAt: registration.createdAt,
      });
    }

    if (registration?.topicProposal?.fileUrl) {
      files.push({
        id: `prop-${registration.topicProposal.id}`,
        source: 'TOPIC_PROPOSAL',
        sourceLabel: `Đề tài đề xuất GVHD: ${registration.topicProposal.title}`,
        fileName: registration.topicProposal.fileName || 'Tệp mô tả đề tài',
        fileUrl: registration.topicProposal.fileUrl,
        fileSize: registration.topicProposal.fileSize || 0,
        uploadedBy: project.advisor.fullName,
        createdAt: registration.topicProposal.createdAt,
      });
    }

    for (const as of classAssignments) {
      if (as.fileUrl) {
        files.push({
          id: `as-${as.id}`,
          source: 'ASSIGNMENT',
          sourceLabel: `Đề bài tập: ${as.title}`,
          fileName: as.fileName || 'Tệp đề bài',
          fileUrl: as.fileUrl,
          fileSize: as.fileSize || 0,
          uploadedBy: as.creator?.fullName || project.advisor.fullName,
          createdAt: as.createdAt,
        });
      }
      for (const sub of as.submissions) {
        if (sub.fileUrl) {
          files.push({
            id: `sub-${sub.id}`,
            source: 'SUBMISSION',
            sourceLabel: `Bài nộp: ${as.title} (${sub.student.fullName})`,
            fileName: sub.fileName || 'Tệp bài nộp',
            fileUrl: sub.fileUrl,
            fileSize: sub.fileSize || 0,
            uploadedBy: sub.student.fullName,
            createdAt: sub.submittedAt,
          });
        }
      }
    }

    files.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const completedTasks = tasks
      .filter((t) => t.status === 'DONE')
      .map((t) => ({
        id: t.id,
        title: t.title,
        description: t.description,
        priority: t.priority,
        completedAt: t.completedAt || t.updatedAt,
        assignee: t.assignee,
        milestone: t.milestone,
        attachments: t.attachments.map((a) => ({
          id: a.id,
          fileName: a.fileName,
          fileUrl: a.fileUrl,
          fileSize: a.fileSize,
        })),
      }));

    const bySource = {
      WEEKLY_REPORT: files.filter((f) => f.source === 'WEEKLY_REPORT').length,
      TASK: files.filter((f) => f.source === 'TASK').length,
      PROPOSAL_REG: files.filter(
        (f) => f.source === 'REGISTRATION' || f.source === 'TOPIC_PROPOSAL',
      ).length,
      ASSIGNMENT: files.filter((f) => f.source === 'ASSIGNMENT' || f.source === 'SUBMISSION')
        .length,
    };

    return {
      project: {
        id: project.id,
        title: project.title,
        description: project.description,
        type: project.type,
        category: project.category,
        progressPercent: project.progressPercent,
        projectClass: project.projectClass,
        advisor: project.advisor,
        members: project.members,
      },
      summary: {
        totalFiles: files.length,
        totalFileSize: files.reduce((acc, f) => acc + (f.fileSize || 0), 0),
        weeklyReportCount: weeklyReports.length,
        approvedReportCount: weeklyReports.filter((r) => r.status === 'APPROVED').length,
        totalTasks: tasks.length,
        doneTasks: completedTasks.length,
        bySource,
      },
      files,
      weeklyReports,
      completedTasks,
    };
  }

  async buildDossierWordHtml(projectId: string, user: AuthUser) {
    const dossier = await this.getDossier(projectId, user);
    const esc = (v?: string | null) =>
      String(v || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\n/g, '<br/>');

    const fmtDate = (d?: Date | string | null) => {
      if (!d) return '—';
      const dt = new Date(d);
      return `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;
    };

    const fmtSize = (bytes: number) => {
      if (!bytes) return '—';
      if (bytes < 1024) return `${bytes} B`;
      if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
      return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    };

    const categoryLabelMap: Record<string, string> = {
      PROJECT_1: 'Project I',
      PROJECT_2: 'Project II',
      PROJECT_3: 'Project III',
      DATN: 'Đồ án Tốt nghiệp (ĐATN)',
      BAI_TAP_LON: 'Bài Tập Lớn',
    };

    const memberRows = dossier.project.members
      .map(
        (m, idx) => `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td>${esc(m.user.fullName)}</td>
          <td>${esc(m.user.studentCode || '—')}</td>
          <td>${esc(m.user.email)}</td>
          <td>${esc(m.role)}</td>
        </tr>`,
      )
      .join('');

    const reportBlocks =
      dossier.weeklyReports.length === 0
        ? '<p><i>Chưa có báo cáo tuần nào được nộp.</i></p>'
        : dossier.weeklyReports
            .map(
              (r) => `
        <div style="margin-bottom:14px; padding:10px; border:1px solid #d1d5db;">
          <h3 style="margin:0 0 6px 0; color:#8C1524;">Tuần ${r.weekNumber} — ${esc(r.author.fullName)} (${fmtDate(r.submittedAt)})${r.score !== null && r.score !== undefined ? ` • Điểm: ${r.score}/10` : ''}</h3>
          <p style="margin:4px 0;"><b>Công việc đã hoàn thành:</b><br/>${esc(r.workDone)}</p>
          ${r.issues ? `<p style="margin:4px 0;"><b>Khó khăn / Vấn đề:</b><br/>${esc(r.issues)}</p>` : ''}
          ${r.nextPlan ? `<p style="margin:4px 0;"><b>Kế hoạch tiếp theo:</b><br/>${esc(r.nextPlan)}</p>` : ''}
          ${r.advisorFeedback ? `<p style="margin:4px 0; color:#065f46;"><b>Nhận xét của GVHD:</b> ${esc(r.advisorFeedback)}</p>` : ''}
          ${
            r.attachments.length > 0
              ? `<p style="margin:4px 0;"><b>Tệp đính kèm:</b> ${r.attachments.map((a) => esc(a.fileName)).join(', ')}</p>`
              : ''
          }
        </div>`,
            )
            .join('');

    const taskRows =
      dossier.completedTasks.length === 0
        ? '<tr><td colspan="5" style="text-align:center;">Chưa có công việc nào ở trạng thái Hoàn thành (DONE).</td></tr>'
        : dossier.completedTasks
            .map(
              (t, idx) => `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td><b>${esc(t.title)}</b>${t.description ? `<br/><span style="color:#475569;font-size:11px;">${esc(t.description)}</span>` : ''}</td>
          <td>${esc(t.milestone?.title || '—')}</td>
          <td>${esc(t.assignee?.fullName || '—')}</td>
          <td>${fmtDate(t.completedAt)}</td>
        </tr>`,
            )
            .join('');

    const fileRows =
      dossier.files.length === 0
        ? '<tr><td colspan="5" style="text-align:center;">Chưa có tệp tài liệu nào được đính kèm.</td></tr>'
        : dossier.files
            .map(
              (f, idx) => `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td>${esc(f.fileName)}</td>
          <td>${esc(f.sourceLabel)}</td>
          <td>${esc(f.uploadedBy)}</td>
          <td>${fmtSize(f.fileSize)} • ${fmtDate(f.createdAt)}</td>
        </tr>`,
            )
            .join('');

    const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Tổng hợp Báo cáo — ${esc(dossier.project.title)}</title>
  <style>
    body { font-family: "Times New Roman", serif; font-size: 13pt; line-height: 1.5; color: #111827; }
    h1, h2, h3 { font-family: "Times New Roman", serif; }
    table { width: 100%; border-collapse: collapse; margin: 10px 0 18px 0; font-size: 11.5pt; }
    th, td { border: 1px solid #9ca3af; padding: 6px 8px; vertical-align: top; }
    th { background: #f3f4f6; text-align: left; }
    .header-box { text-align: center; border-bottom: 2px solid #8C1524; padding-bottom: 12px; margin-bottom: 18px; }
    .section-title { color: #8C1524; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px; margin-top: 22px; }
  </style>
</head>
<body>
  <div class="header-box">
    <div style="font-size:12pt; font-weight:bold;">ĐẠI HỌC BÁCH KHOA HÀ NỘI</div>
    <div style="font-size:12pt; font-weight:bold; color:#8C1524;">TRƯỜNG CÔNG NGHỆ THÔNG TIN VÀ TRUYỀN THÔNG (SoICT)</div>
    <h1 style="margin:14px 0 6px 0; font-size:18pt;">BẢN TỔNG HỢP TÀI LIỆU &amp; TIẾN ĐỘ ĐỒ ÁN</h1>
    <div style="font-size:13pt; font-weight:bold;">Đề tài: ${esc(dossier.project.title)}</div>
    <div style="font-size:11pt; color:#4b5563; margin-top:4px;">
      Thể loại: ${esc(categoryLabelMap[dossier.project.category] || dossier.project.category)} •
      Lớp: ${esc(dossier.project.projectClass.code || dossier.project.projectClass.course.code)} (${esc(dossier.project.projectClass.name)}) •
      Học kỳ: ${esc(dossier.project.projectClass.semester || '2026.1')}
    </div>
  </div>

  <h2 class="section-title">I. THÔNG TIN CHUNG</h2>
  <p><b>Giảng viên hướng dẫn:</b> ${esc(dossier.project.advisor.fullName)} (${esc(dossier.project.advisor.email)})</p>
  <p><b>Hình thức thực hiện:</b> ${dossier.project.type === 'GROUP' ? 'Đồ án Nhóm' : 'Đồ án Cá nhân'} • <b>Tiến độ hiện tại:</b> ${dossier.project.progressPercent}%</p>
  ${dossier.project.description ? `<p><b>Mô tả đề tài:</b><br/>${esc(dossier.project.description)}</p>` : ''}

  <table>
    <thead>
      <tr>
        <th style="width:45px; text-align:center;">STT</th>
        <th>Họ và tên sinh viên</th>
        <th>MSSV</th>
        <th>Email</th>
        <th>Vai trò</th>
      </tr>
    </thead>
    <tbody>${memberRows}</tbody>
  </table>

  <h2 class="section-title">II. TỔNG HỢP NỘI DUNG BÁO CÁO TUẦN (${dossier.summary.weeklyReportCount} báo cáo)</h2>
  ${reportBlocks}

  <h2 class="section-title">III. DANH SÁCH CÔNG VIỆC / CHỨC NĂNG ĐÃ HOÀN THÀNH (${dossier.summary.doneTasks}/${dossier.summary.totalTasks} task)</h2>
  <table>
    <thead>
      <tr>
        <th style="width:45px; text-align:center;">STT</th>
        <th>Công việc / Chức năng</th>
        <th>Cột mốc</th>
        <th>Người thực hiện</th>
        <th>Hoàn thành</th>
      </tr>
    </thead>
    <tbody>${taskRows}</tbody>
  </table>

  <h2 class="section-title">IV. DANH MỤC TOÀN BỘ TÀI LIỆU &amp; TỆP ĐÍNH KÈM (${dossier.summary.totalFiles} tệp)</h2>
  <table>
    <thead>
      <tr>
        <th style="width:45px; text-align:center;">STT</th>
        <th>Tên tệp</th>
        <th>Nguồn / Ngữ cảnh</th>
        <th>Người tải lên</th>
        <th>Dung lượng &amp; Ngày tải</th>
      </tr>
    </thead>
    <tbody>${fileRows}</tbody>
  </table>
</body>
</html>`;

    const safeSlug = dossier.project.title
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 40);

    return {
      filename: `Tong_hop_Bao_cao_${safeSlug || 'SoICT'}.doc`,
      html,
    };
  }

  private assertAccess(project: any, user: AuthUser) {
    if (user.role === SystemRole.ADMIN) return;
    if (project.advisorId === user.id) return;
    const isMember = project.members?.some((m: any) => m.userId === user.id);
    if (!isMember) {
      throw new ForbiddenException('Bạn không có quyền truy cập đồ án này');
    }
  }

  private async assertCanManageMembers(project: any, user: AuthUser) {
    if (user.role === SystemRole.ADMIN || project.advisorId === user.id) return;
    const membership = project.members?.find((m: any) => m.userId === user.id);
    if (membership?.role === MemberRole.LEADER) return;
    throw new ForbiddenException('Chỉ GVHD hoặc Trưởng nhóm mới có quyền quản lý thành viên');
  }
}
