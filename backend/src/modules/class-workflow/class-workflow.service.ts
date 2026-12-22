import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import {
  ClassNoticeType,
  ClassPhase,
  MemberRole,
  ProjectCategory,
  ProjectType,
  RegistrationStatus,
  SystemRole,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditService } from '../../common/services/audit.service';
import { AuthUser } from '../../common/decorators/current-user.decorator';

export class UpdateClassPhaseDto {
  @IsEnum(ClassPhase)
  phase: ClassPhase;
}

export class CreateAssignmentDto {
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  maxScore?: number;
}

export class SubmitAssignmentDto {
  @IsOptional()
  @IsString()
  content?: string;
}

export class GradeSubmissionDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  score: number;

  @IsOptional()
  @IsString()
  advisorComment?: string;
}

export class CreateTopicProposalDto {
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(ProjectType)
  suggestedType?: ProjectType;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  maxSlots?: number;
}

export class CreateTopicRegistrationDto {
  @IsOptional()
  @IsString()
  topicProposalId?: string;

  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return value;
  })
  @IsBoolean()
  isCustomTopic?: boolean;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(ProjectType)
  projectType: ProjectType;

  @IsOptional()
  @Transform(({ value }) => {
    if (Array.isArray(value)) return value;
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed) return [];
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        return trimmed.split(',').map((s) => s.trim()).filter(Boolean);
      }
      return [trimmed];
    }
    return undefined;
  })
  @IsArray()
  @IsString({ each: true })
  memberIds?: string[];

  @IsOptional()
  @IsString()
  leaderId?: string;
}

export class ReviewTopicRegistrationDto {
  @IsBoolean()
  approve: boolean;

  @IsOptional()
  @IsString()
  advisorComment?: string;
}

export class CreateClassNoticeDto {
  @IsEnum(ClassNoticeType)
  type: ClassNoticeType;

  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @IsString()
  projectId?: string;
}

export class SubmitClassNoticeDto {
  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsString()
  projectId?: string;
}

@Injectable()
export class ClassWorkflowService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  // ==================== CLASS WORKSPACE & PHASE ====================

  async getWorkspace(classId: string, user: AuthUser) {
    const cls = await this.assertClassAccess(classId, user);
    const full = await this.prisma.projectClass.findUnique({
      where: { id: cls.id },
      include: {
        course: true,
        advisor: { select: { id: true, fullName: true, email: true } },
        enrollments: {
          orderBy: { student: { studentCode: 'asc' } },
          include: {
            student: {
              select: { id: true, fullName: true, studentCode: true, email: true },
            },
          },
        },
        projects: {
          orderBy: { createdAt: 'desc' },
          include: {
            members: {
              include: {
                user: { select: { id: true, fullName: true, studentCode: true, email: true } },
              },
            },
            _count: { select: { tasks: true, weeklyReports: true } },
          },
        },
        _count: {
          select: {
            enrollments: true,
            projects: true,
            assignments: true,
            topicProposals: true,
            registrations: true,
          },
        },
      },
    });

    const isAdvisor = user.role === SystemRole.ADMIN || cls.advisorId === user.id;
    return {
      projectClass: full,
      isAdvisor,
      enrolledStudents: full?.enrollments.map((e) => e.student) || [],
      approvedProjects: full?.projects || [],
    };
  }

  async updatePhase(classId: string, dto: UpdateClassPhaseDto, user: AuthUser) {
    const cls = await this.assertAdvisorAccess(classId, user);
    const updated = await this.prisma.projectClass.update({
      where: { id: cls.id },
      data: {
        phase: dto.phase,
        ...(dto.phase === ClassPhase.TOPIC_REGISTRATION && cls.defaultCategory === ProjectCategory.DATN
          ? { topicsPublished: true }
          : {}),
      },
    });

    const enrollments = await this.prisma.classEnrollment.findMany({
      where: { classId: cls.id },
      select: { studentId: true },
    });
    const studentIds = enrollments.map((e) => e.studentId);

    if (dto.phase === ClassPhase.TOPIC_REGISTRATION && studentIds.length > 0) {
      await this.notifications.createMany(studentIds, {
        title: `Mở đăng ký đề tài — ${cls.code || cls.name}`,
        body: 'Giảng viên đã mở giai đoạn đăng ký đề tài. Hãy vào lớp để xem đề xuất và nộp Phiếu đăng ký.',
        type: 'CLASS_PHASE_CHANGED',
        link: `/classes/${cls.id}`,
      });
    }

    await this.audit.log({
      actorId: user.id,
      action: 'UPDATE_CLASS_PHASE',
      entityType: 'ProjectClass',
      entityId: cls.id,
      metadata: { phase: dto.phase },
    });

    return updated;
  }

  // ==================== PROJECT I: EXERCISES ====================

  async listAssignments(classId: string, user: AuthUser) {
    const cls = await this.assertClassAccess(classId, user);
    const isAdvisor = user.role === SystemRole.ADMIN || cls.advisorId === user.id;

    return this.prisma.classAssignment.findMany({
      where: { classId: cls.id },
      orderBy: { createdAt: 'desc' },
      include: {
        creator: { select: { id: true, fullName: true } },
        submissions: {
          where: isAdvisor ? undefined : { studentId: user.id },
          orderBy: { submittedAt: 'desc' },
          include: {
            student: { select: { id: true, fullName: true, studentCode: true, email: true } },
          },
        },
        _count: { select: { submissions: true } },
      },
    });
  }

  async createAssignment(
    classId: string,
    dto: CreateAssignmentDto,
    file: Express.Multer.File | undefined,
    user: AuthUser,
  ) {
    const cls = await this.assertAdvisorAccess(classId, user);
    if (!dto.title?.trim()) {
      throw new BadRequestException('Tiêu đề bài tập không được để trống');
    }

    const savedFile = file ? this.storage.validateAndSave(file) : null;

    const assignment = await this.prisma.classAssignment.create({
      data: {
        classId: cls.id,
        creatorId: user.id,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        fileName: savedFile?.fileName || null,
        fileUrl: savedFile?.fileUrl || null,
        fileSize: savedFile?.fileSize || null,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
        maxScore: dto.maxScore ?? 10,
      },
      include: {
        creator: { select: { id: true, fullName: true } },
        submissions: true,
        _count: { select: { submissions: true } },
      },
    });

    const enrollments = await this.prisma.classEnrollment.findMany({
      where: { classId: cls.id },
      select: { studentId: true },
    });
    await this.notifications.createMany(
      enrollments.map((e) => e.studentId),
      {
        title: `Bài tập mới — ${cls.code || cls.name}`,
        body: assignment.title,
        type: 'ASSIGNMENT_CREATED',
        link: `/classes/${cls.id}?tab=exercises`,
      },
    );

    return assignment;
  }

  async deleteAssignment(assignmentId: string, user: AuthUser) {
    const item = await this.prisma.classAssignment.findUnique({ where: { id: assignmentId } });
    if (!item) throw new NotFoundException('Không tìm thấy bài tập');
    await this.assertAdvisorAccess(item.classId, user);
    await this.prisma.classAssignment.delete({ where: { id: assignmentId } });
    return { deleted: true };
  }

  async submitAssignment(
    assignmentId: string,
    dto: SubmitAssignmentDto,
    file: Express.Multer.File | undefined,
    user: AuthUser,
  ) {
    const assignment = await this.prisma.classAssignment.findUnique({
      where: { id: assignmentId },
      include: { projectClass: true },
    });
    if (!assignment) throw new NotFoundException('Không tìm thấy bài tập');

    await this.assertStudentEnrolled(assignment.classId, user);

    if (!dto.content?.trim() && !file) {
      throw new BadRequestException('Vui lòng nhập nội dung bài làm hoặc đính kèm tệp (.pdf, .docx, .zip)');
    }

    const savedFile = file ? this.storage.validateAndSave(file) : null;

    const submission = await this.prisma.assignmentSubmission.upsert({
      where: {
        assignmentId_studentId: {
          assignmentId: assignment.id,
          studentId: user.id,
        },
      },
      update: {
        content: dto.content?.trim() || undefined,
        ...(savedFile
          ? {
              fileName: savedFile.fileName,
              fileUrl: savedFile.fileUrl,
              fileSize: savedFile.fileSize,
            }
          : {}),
        submittedAt: new Date(),
      },
      create: {
        assignmentId: assignment.id,
        studentId: user.id,
        content: dto.content?.trim() || null,
        fileName: savedFile?.fileName || null,
        fileUrl: savedFile?.fileUrl || null,
        fileSize: savedFile?.fileSize || null,
      },
      include: {
        student: { select: { id: true, fullName: true, studentCode: true, email: true } },
      },
    });

    await this.notifications.create({
      userId: assignment.projectClass.advisorId,
      title: `Bài nộp mới — ${assignment.title}`,
      body: `${user.fullName} vừa nộp bài tập trong lớp ${assignment.projectClass.code || assignment.projectClass.name}`,
      type: 'ASSIGNMENT_SUBMITTED',
      link: `/classes/${assignment.classId}?tab=exercises`,
    });

    return submission;
  }

  async gradeSubmission(submissionId: string, dto: GradeSubmissionDto, user: AuthUser) {
    const submission = await this.prisma.assignmentSubmission.findUnique({
      where: { id: submissionId },
      include: { assignment: { include: { projectClass: true } } },
    });
    if (!submission) throw new NotFoundException('Không tìm thấy bài nộp');

    await this.assertAdvisorAccess(submission.assignment.classId, user);

    if (dto.score > submission.assignment.maxScore) {
      throw new BadRequestException(`Điểm tối đa của bài tập là ${submission.assignment.maxScore}`);
    }

    const graded = await this.prisma.assignmentSubmission.update({
      where: { id: submissionId },
      data: {
        score: dto.score,
        advisorComment: dto.advisorComment?.trim() || null,
        gradedAt: new Date(),
      },
      include: {
        student: { select: { id: true, fullName: true, studentCode: true, email: true } },
      },
    });

    await this.notifications.create({
      userId: submission.studentId,
      title: `GVHD đã chấm bài: ${submission.assignment.title}`,
      body: `Điểm: ${dto.score}/${submission.assignment.maxScore}${dto.advisorComment ? ` — ${dto.advisorComment}` : ''}`,
      type: 'ASSIGNMENT_GRADED',
      link: `/classes/${submission.assignment.classId}?tab=exercises`,
    });

    return graded;
  }

  // ==================== TOPIC PROPOSALS ====================

  async listTopics(classId: string, user: AuthUser) {
    const cls = await this.assertClassAccess(classId, user);
    const isAdvisor = user.role === SystemRole.ADMIN || cls.advisorId === user.id;

    if (!isAdvisor && !cls.topicsPublished) {
      return [];
    }

    const topics = await this.prisma.topicProposal.findMany({
      where: { classId: cls.id },
      orderBy: { createdAt: 'desc' },
      include: {
        registrations: {
          select: { id: true, status: true },
        },
      },
    });

    return topics.map((t) => {
      const approvedCount = t.registrations.filter((r) => r.status === RegistrationStatus.APPROVED).length;
      const pendingCount = t.registrations.filter((r) => r.status === RegistrationStatus.PENDING).length;
      return {
        id: t.id,
        classId: t.classId,
        title: t.title,
        description: t.description,
        fileName: t.fileName,
        fileUrl: t.fileUrl,
        fileSize: t.fileSize,
        suggestedType: t.suggestedType,
        maxSlots: t.maxSlots,
        isPublished: t.isPublished,
        createdAt: t.createdAt,
        approvedCount,
        pendingCount,
        remainingSlots: Math.max(0, t.maxSlots - approvedCount),
      };
    });
  }

  async createTopic(
    classId: string,
    dto: CreateTopicProposalDto,
    file: Express.Multer.File | undefined,
    user: AuthUser,
  ) {
    const cls = await this.assertAdvisorAccess(classId, user);
    if (cls.defaultCategory === ProjectCategory.DATN) {
      throw new BadRequestException(
        'Lớp ĐATN sử dụng hình thức sinh viên tự đề xuất đề tài và gửi Phiếu đăng ký cho giảng viên duyệt.',
      );
    }
    if (!dto.title?.trim()) {
      throw new BadRequestException('Tên đề tài đề xuất không được để trống');
    }

    const savedFile = file ? this.storage.validateAndSave(file) : null;

    return this.prisma.topicProposal.create({
      data: {
        classId: cls.id,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        fileName: savedFile?.fileName || null,
        fileUrl: savedFile?.fileUrl || null,
        fileSize: savedFile?.fileSize || null,
        suggestedType: dto.suggestedType || null,
        maxSlots: 999,
      },
    });
  }

  async deleteTopic(topicId: string, user: AuthUser) {
    const topic = await this.prisma.topicProposal.findUnique({ where: { id: topicId } });
    if (!topic) throw new NotFoundException('Không tìm thấy đề tài đề xuất');
    await this.assertAdvisorAccess(topic.classId, user);
    await this.prisma.topicProposal.delete({ where: { id: topicId } });
    return { deleted: true };
  }

  async publishTopics(classId: string, user: AuthUser) {
    const cls = await this.assertAdvisorAccess(classId, user);
    const topicCount = await this.prisma.topicProposal.count({ where: { classId: cls.id } });
    if (cls.defaultCategory !== ProjectCategory.DATN && topicCount === 0) {
      throw new BadRequestException('Vui lòng thêm ít nhất 1 đề tài đề xuất trước khi gửi cho sinh viên');
    }

    const updated = await this.prisma.projectClass.update({
      where: { id: cls.id },
      data: {
        topicsPublished: true,
        phase: cls.phase === ClassPhase.EXERCISES ? ClassPhase.TOPIC_REGISTRATION : cls.phase,
      },
    });

    const enrollments = await this.prisma.classEnrollment.findMany({
      where: { classId: cls.id },
      select: { studentId: true },
    });
    await this.notifications.createMany(
      enrollments.map((e) => e.studentId),
      {
        title: `Danh sách đề xuất đề tài — ${cls.code || cls.name}`,
        body: `GVHD đã gửi ${topicCount} đề tài đề xuất. Vào lớp để chọn đề tài hoặc tự đề xuất và nộp Phiếu đăng ký!`,
        type: 'TOPICS_PUBLISHED',
        link: `/classes/${cls.id}?tab=topics`,
      },
    );

    await this.audit.log({
      actorId: user.id,
      action: 'PUBLISH_TOPICS',
      entityType: 'ProjectClass',
      entityId: cls.id,
      metadata: { topicCount },
    });

    return updated;
  }

  // ==================== TOPIC REGISTRATIONS ====================

  async listRegistrations(classId: string, user: AuthUser) {
    const cls = await this.assertClassAccess(classId, user);
    const isAdvisor = user.role === SystemRole.ADMIN || cls.advisorId === user.id;

    const regs = await this.prisma.topicRegistration.findMany({
      where: { classId: cls.id },
      orderBy: { createdAt: 'desc' },
      include: {
        submittedBy: { select: { id: true, fullName: true, studentCode: true, email: true } },
        topicProposal: { select: { id: true, title: true } },
        project: {
          select: {
            id: true,
            title: true,
            type: true,
            category: true,
            progressPercent: true,
            members: {
              orderBy: { joinedAt: 'asc' },
              include: {
                user: { select: { id: true, fullName: true, studentCode: true, email: true } },
              },
            },
          },
        },
      },
    });

    // For APPROVED registrations linked to a Project, use live project.members as source of truth
    const normalized = regs.map((r) => {
      if (r.status === RegistrationStatus.APPROVED && r.project) {
        const liveMembers = r.project.members.map((m) => m.user);
        const liveMemberIds = liveMembers.map((m) => m.id);
        const liveLeader = r.project.members.find((m) => m.role === MemberRole.LEADER);
        return {
          ...r,
          memberIds: liveMemberIds,
          leaderId: liveLeader?.userId || r.leaderId,
          _liveMembers: liveMembers,
        };
      }
      return { ...r, _liveMembers: null as any };
    });

    const visibleRegs = isAdvisor
      ? normalized
      : normalized.filter((r) => {
          if (r.status === RegistrationStatus.APPROVED && r.project) {
            // Only show approved registration to students who are STILL in the project
            return r.memberIds.includes(user.id);
          }
          return r.submittedById === user.id || r.memberIds.includes(user.id);
        });

    const nonLiveIds = [
      ...new Set(visibleRegs.filter((r) => !r._liveMembers).flatMap((r) => r.memberIds)),
    ];
    const users = nonLiveIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: nonLiveIds } },
          select: { id: true, fullName: true, studentCode: true, email: true },
        })
      : [];
    const userMap = new Map(users.map((u) => [u.id, u]));

    return visibleRegs.map(({ _liveMembers, ...r }) => ({
      ...r,
      members: _liveMembers ?? r.memberIds.map((id) => userMap.get(id)).filter(Boolean),
    }));
  }

  async createRegistration(
    classId: string,
    dto: CreateTopicRegistrationDto,
    file: Express.Multer.File | undefined,
    user: AuthUser,
  ) {
    const cls = await this.assertStudentEnrolled(classId, user);

    // Workflow rule: Project I half-semester gate
    if (cls.defaultCategory === ProjectCategory.PROJECT_1 && cls.phase === ClassPhase.EXERCISES) {
      throw new BadRequestException(
        'Lớp Project I đang ở giai đoạn Bài tập nửa kỳ đầu. Vui lòng đợi GVHD chuyển sang nửa kỳ sau để đăng ký đề tài.',
      );
    }

    // Workflow rule: DATN is always student self-proposed
    const isDatn = cls.defaultCategory === ProjectCategory.DATN;
    const isCustomTopic = isDatn ? true : dto.isCustomTopic ?? !dto.topicProposalId;

    let title = dto.title?.trim() || '';
    let description = dto.description?.trim() || null;
    let topicProposalId: string | null = null;

    if (!isCustomTopic && dto.topicProposalId) {
      const proposal = await this.prisma.topicProposal.findUnique({
        where: { id: dto.topicProposalId },
      });
      if (!proposal || proposal.classId !== cls.id) {
        throw new NotFoundException('Không tìm thấy đề tài đề xuất trong lớp này');
      }
      topicProposalId = proposal.id;
      title = title || proposal.title;
      description = description || proposal.description;
    }

    if (!title) {
      throw new BadRequestException('Vui lòng nhập tên đề tài hoặc chọn từ danh sách đề xuất');
    }

    // Validate members & roles
    let memberIds: string[] = [user.id];
    let leaderId: string | null = null;

    if (dto.projectType === ProjectType.GROUP) {
      memberIds = [...new Set([user.id, ...(dto.memberIds || [])])];
      leaderId = dto.leaderId && memberIds.includes(dto.leaderId) ? dto.leaderId : user.id;

      // Ensure all group members are enrolled in this class
      const enrolledCount = await this.prisma.classEnrollment.count({
        where: { classId: cls.id, studentId: { in: memberIds } },
      });
      if (enrolledCount !== memberIds.length) {
        throw new BadRequestException('Tất cả thành viên nhóm phải thuộc cùng lớp này');
      }
    }

    // Check none of the members have a PENDING registration OR are currently in an active Project in this class
    const existingPending = await this.prisma.topicRegistration.findFirst({
      where: {
        classId: cls.id,
        status: RegistrationStatus.PENDING,
        memberIds: { hasSome: memberIds },
      },
    });
    if (existingPending) {
      throw new BadRequestException(
        'Bạn hoặc một thành viên trong nhóm đã có Phiếu đăng ký đang chờ duyệt trong lớp này',
      );
    }

    const existingMembership = await this.prisma.projectMember.findFirst({
      where: {
        userId: { in: memberIds },
        project: { classId: cls.id },
      },
    });
    if (existingMembership) {
      throw new BadRequestException(
        'Bạn hoặc một thành viên trong nhóm đã thuộc một đồ án đang hoạt động trong lớp này',
      );
    }

    const savedFile = file ? this.storage.validateAndSave(file) : null;

    const registration = await this.prisma.topicRegistration.create({
      data: {
        classId: cls.id,
        submittedById: user.id,
        topicProposalId,
        isCustomTopic,
        title,
        description,
        fileName: savedFile?.fileName || null,
        fileUrl: savedFile?.fileUrl || null,
        fileSize: savedFile?.fileSize || null,
        projectType: dto.projectType,
        memberIds,
        leaderId,
        status: RegistrationStatus.PENDING,
      },
      include: {
        submittedBy: { select: { id: true, fullName: true, studentCode: true, email: true } },
        topicProposal: { select: { id: true, title: true } },
      },
    });

    await this.notifications.create({
      userId: cls.advisorId,
      title: `Phiếu đăng ký đề tài mới — ${cls.code || cls.name}`,
      body: `${user.fullName} đăng ký (${dto.projectType === ProjectType.GROUP ? 'Nhóm' : 'Cá nhân'}): "${title}"`,
      type: 'REGISTRATION_SUBMITTED',
      link: `/classes/${cls.id}?tab=registrations`,
    });

    await this.audit.log({
      actorId: user.id,
      action: 'SUBMIT_TOPIC_REGISTRATION',
      entityType: 'TopicRegistration',
      entityId: registration.id,
      metadata: { classId: cls.id, title, projectType: dto.projectType, isCustomTopic },
    });

    return registration;
  }

  async reviewRegistration(registrationId: string, dto: ReviewTopicRegistrationDto, user: AuthUser) {
    const reg = await this.prisma.topicRegistration.findUnique({
      where: { id: registrationId },
      include: { projectClass: true },
    });
    if (!reg) throw new NotFoundException('Không tìm thấy phiếu đăng ký đề tài');

    await this.assertAdvisorAccess(reg.classId, user);

    if (reg.status !== RegistrationStatus.PENDING) {
      throw new BadRequestException('Phiếu đăng ký này đã được xử lý trước đó');
    }

    if (!dto.approve) {
      const rejected = await this.prisma.topicRegistration.update({
        where: { id: reg.id },
        data: {
          status: RegistrationStatus.REJECTED,
          advisorComment: dto.advisorComment?.trim() || 'Đề tài chưa phù hợp, vui lòng chỉnh sửa và đăng ký lại.',
          reviewedAt: new Date(),
        },
      });

      await this.notifications.createMany(reg.memberIds, {
        title: `Phiếu đăng ký đề tài bị từ chối — ${reg.projectClass.code || reg.projectClass.name}`,
        body: rejected.advisorComment || 'Vui lòng gửi lại phiếu đăng ký mới.',
        type: 'REGISTRATION_REJECTED',
        link: `/classes/${reg.classId}?tab=registrations`,
      });

      return rejected;
    }

    // Approve: atomically create finalized Project + ProjectMembers and link to registration
    const result = await this.prisma.$transaction(async (tx) => {
      const project = await tx.project.create({
        data: {
          title: reg.title,
          description: reg.description,
          type: reg.projectType,
          category: reg.projectClass.defaultCategory,
          classId: reg.classId,
          advisorId: reg.projectClass.advisorId,
          members: {
            create: reg.memberIds.map((studentId) => ({
              userId: studentId,
              role:
                reg.projectType === ProjectType.INDIVIDUAL
                  ? MemberRole.SOLO
                  : studentId === (reg.leaderId || reg.submittedById)
                    ? MemberRole.LEADER
                    : MemberRole.MEMBER,
            })),
          },
        },
        include: {
          members: {
            include: { user: { select: { id: true, fullName: true, studentCode: true } } },
          },
        },
      });

      const approvedReg = await tx.topicRegistration.update({
        where: { id: reg.id },
        data: {
          status: RegistrationStatus.APPROVED,
          advisorComment: dto.advisorComment?.trim() || null,
          projectId: project.id,
          reviewedAt: new Date(),
        },
        include: {
          project: true,
        },
      });

      return { registration: approvedReg, project };
    });

    await this.notifications.createMany(reg.memberIds, {
      title: `Phiếu đăng ký đề tài đã ĐƯỢC DUYỆT!`,
      body: `Đồ án "${result.project.title}" đã sẵn sàng trong Danh sách Đồ án của bạn.`,
      type: 'REGISTRATION_APPROVED',
      link: `/projects/${result.project.id}`,
    });

    await this.audit.log({
      actorId: user.id,
      action: 'APPROVE_TOPIC_REGISTRATION',
      entityType: 'Project',
      entityId: result.project.id,
      metadata: {
        registrationId: reg.id,
        classId: reg.classId,
        title: result.project.title,
        type: result.project.type,
        category: result.project.category,
      },
    });

    return result;
  }

  // ==================== CLASS NOTICES (DEADLINES & SHARED MATERIALS) ====================

  async listNotices(classId: string, user: AuthUser, queryProjectId?: string) {
    const cls = await this.assertClassAccess(classId, user);
    const isAdvisor = user.role === SystemRole.ADMIN || cls.advisorId === user.id;

    let myProjectId: string | null = null;
    if (!isAdvisor) {
      const membership = await this.prisma.projectMember.findFirst({
        where: { userId: user.id, project: { classId: cls.id } },
        select: { projectId: true },
      });
      myProjectId = membership?.projectId || null;
    }

    const scopedProjectId = isAdvisor ? queryProjectId || null : queryProjectId || myProjectId;

    const whereClause: any = { classId: cls.id };
    if (isAdvisor) {
      if (queryProjectId) {
        whereClause.OR = [{ projectId: null }, { projectId: queryProjectId }];
      }
    } else {
      whereClause.OR = scopedProjectId
        ? [{ projectId: null }, { projectId: scopedProjectId }]
        : [{ projectId: null }];
    }

    return this.prisma.classNotice.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      include: {
        creator: { select: { id: true, fullName: true } },
        project: { select: { id: true, title: true, type: true } },
        submissions: {
          where: isAdvisor
            ? queryProjectId
              ? { projectId: queryProjectId }
              : undefined
            : scopedProjectId
              ? { OR: [{ studentId: user.id }, { projectId: scopedProjectId }] }
              : { studentId: user.id },
          orderBy: { submittedAt: 'desc' },
          include: {
            student: { select: { id: true, fullName: true, studentCode: true, email: true } },
            project: { select: { id: true, title: true, type: true } },
          },
        },
        _count: { select: { submissions: true } },
      },
    });
  }

  async createNotice(
    classId: string,
    dto: CreateClassNoticeDto,
    file: Express.Multer.File | undefined,
    user: AuthUser,
  ) {
    const cls = await this.assertAdvisorAccess(classId, user);
    if (!dto.title?.trim()) {
      throw new BadRequestException('Tiêu đề không được để trống');
    }

    let targetProject: {
      id: string;
      title: string;
      members: { userId: string }[];
    } | null = null;
    if (dto.projectId?.trim()) {
      targetProject = await this.prisma.project.findFirst({
        where: { id: dto.projectId.trim(), classId: cls.id },
        select: { id: true, title: true, members: { select: { userId: true } } },
      });
      if (!targetProject) {
        throw new NotFoundException('Không tìm thấy đồ án đích trong lớp này');
      }
    }

    const savedFile = file ? this.storage.validateAndSave(file) : null;

    const notice = await this.prisma.classNotice.create({
      data: {
        classId: cls.id,
        projectId: targetProject?.id || null,
        creatorId: user.id,
        type: dto.type,
        title: dto.title.trim(),
        content: dto.content?.trim() || null,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
        fileName: savedFile?.fileName || null,
        fileUrl: savedFile?.fileUrl || null,
        fileSize: savedFile?.fileSize || null,
      },
      include: {
        creator: { select: { id: true, fullName: true } },
        project: { select: { id: true, title: true, type: true } },
        submissions: true,
        _count: { select: { submissions: true } },
      },
    });

    const isReq = dto.type === ClassNoticeType.SUBMISSION_REQ;

    if (targetProject) {
      // Notify ONLY members of the targeted project
      const notifTitle = isReq
        ? `Yêu cầu nộp bài riêng — ${targetProject.title}`
        : `Tài liệu riêng — ${targetProject.title}`;
      await Promise.all(
        targetProject.members.map((m) =>
          this.notifications.create({
            userId: m.userId,
            title: notifTitle,
            body: notice.title,
            type: isReq ? 'CLASS_SUBMISSION_REQ' : 'CLASS_MATERIAL',
            link: `/projects/${targetProject!.id}?tab=notices`,
          }),
        ),
      );
    } else {
      // Notify every enrolled student in the class
      const [enrollments, classProjects] = await Promise.all([
        this.prisma.classEnrollment.findMany({
          where: { classId: cls.id },
          select: { studentId: true },
        }),
        this.prisma.project.findMany({
          where: { classId: cls.id },
          select: { id: true, members: { select: { userId: true } } },
        }),
      ]);

      const studentProjectMap = new Map<string, string>();
      for (const p of classProjects) {
        for (const m of p.members) {
          studentProjectMap.set(m.userId, p.id);
        }
      }

      const notifTitle = isReq
        ? `Lịch nộp mới — ${cls.code || cls.name}`
        : `Tài liệu mới — ${cls.code || cls.name}`;

      await Promise.all(
        enrollments.map((e) => {
          const projId = studentProjectMap.get(e.studentId);
          return this.notifications.create({
            userId: e.studentId,
            title: notifTitle,
            body: notice.title,
            type: isReq ? 'CLASS_SUBMISSION_REQ' : 'CLASS_MATERIAL',
            link: projId ? `/projects/${projId}?tab=notices` : `/classes/${cls.id}`,
          });
        }),
      );
    }

    return notice;
  }

  async deleteNotice(noticeId: string, user: AuthUser) {
    const notice = await this.prisma.classNotice.findUnique({ where: { id: noticeId } });
    if (!notice) throw new NotFoundException('Không tìm thấy yêu cầu / tài liệu');
    await this.assertAdvisorAccess(notice.classId, user);
    await this.prisma.classNotice.delete({ where: { id: noticeId } });
    return { deleted: true };
  }

  async submitNotice(
    noticeId: string,
    dto: SubmitClassNoticeDto,
    file: Express.Multer.File | undefined,
    user: AuthUser,
  ) {
    const notice = await this.prisma.classNotice.findUnique({
      where: { id: noticeId },
      include: { projectClass: true },
    });
    if (!notice) throw new NotFoundException('Không tìm thấy yêu cầu nộp bài');
    if (notice.type !== ClassNoticeType.SUBMISSION_REQ) {
      throw new BadRequestException('Mục này là tài liệu tham khảo, không yêu cầu nộp bài');
    }

    await this.assertStudentEnrolled(notice.classId, user);

    if (!dto.content?.trim() && !file) {
      throw new BadRequestException('Vui lòng nhập nội dung ghi chú hoặc đính kèm tệp nộp bài');
    }

    let resolvedProjectId: string | null = dto.projectId || null;
    if (!resolvedProjectId) {
      const membership = await this.prisma.projectMember.findFirst({
        where: { userId: user.id, project: { classId: notice.classId } },
        select: { projectId: true },
      });
      resolvedProjectId = membership?.projectId || null;
    }

    const savedFile = file ? this.storage.validateAndSave(file) : null;

    const submission = await this.prisma.classNoticeSubmission.upsert({
      where: {
        noticeId_studentId: {
          noticeId: notice.id,
          studentId: user.id,
        },
      },
      update: {
        content: dto.content?.trim() || undefined,
        projectId: resolvedProjectId,
        ...(savedFile
          ? {
              fileName: savedFile.fileName,
              fileUrl: savedFile.fileUrl,
              fileSize: savedFile.fileSize,
            }
          : {}),
        submittedAt: new Date(),
      },
      create: {
        noticeId: notice.id,
        projectId: resolvedProjectId,
        studentId: user.id,
        content: dto.content?.trim() || null,
        fileName: savedFile?.fileName || null,
        fileUrl: savedFile?.fileUrl || null,
        fileSize: savedFile?.fileSize || null,
      },
      include: {
        student: { select: { id: true, fullName: true, studentCode: true, email: true } },
        project: { select: { id: true, title: true, type: true } },
      },
    });

    await this.notifications.create({
      userId: notice.projectClass.advisorId,
      title: `Bài nộp mới: ${notice.title}`,
      body: `${user.fullName} vừa nộp bài cho lớp ${notice.projectClass.code || notice.projectClass.name}`,
      type: 'CLASS_NOTICE_SUBMITTED',
      link: `/classes/${notice.classId}?tab=notices`,
    });

    return submission;
  }

  // ==================== HELPERS ====================

  private async assertAdvisorAccess(classId: string, user: AuthUser) {
    const cls = await this.prisma.projectClass.findUnique({ where: { id: classId } });
    if (!cls) throw new NotFoundException('Không tìm thấy lớp đồ án');
    if (user.role !== SystemRole.ADMIN && cls.advisorId !== user.id) {
      throw new ForbiddenException('Chỉ GVHD quản lý lớp này mới có quyền thực hiện');
    }
    return cls;
  }

  private async assertStudentEnrolled(classId: string, user: AuthUser) {
    const cls = await this.prisma.projectClass.findUnique({ where: { id: classId } });
    if (!cls) throw new NotFoundException('Không tìm thấy lớp đồ án');
    const enrollment = await this.prisma.classEnrollment.findUnique({
      where: { classId_studentId: { classId, studentId: user.id } },
    });
    if (!enrollment) {
      throw new ForbiddenException('Bạn không nằm trong danh sách sinh viên của lớp này');
    }
    return cls;
  }

  private async assertClassAccess(classId: string, user: AuthUser) {
    const cls = await this.prisma.projectClass.findUnique({ where: { id: classId } });
    if (!cls) throw new NotFoundException('Không tìm thấy lớp đồ án');
    if (user.role === SystemRole.ADMIN || cls.advisorId === user.id) return cls;
    const enrollment = await this.prisma.classEnrollment.findUnique({
      where: { classId_studentId: { classId, studentId: user.id } },
    });
    if (!enrollment) {
      throw new ForbiddenException('Bạn không có quyền truy cập lớp đồ án này');
    }
    return cls;
  }
}
