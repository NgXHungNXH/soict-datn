import {
  BadRequestException,
  ConflictException,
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
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { MemberRole, SystemRole, TaskPriority, TaskStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import { StorageService } from '../storage/storage.service';
import { AuditService } from '../../common/services/audit.service';
import { AuthUser } from '../../common/decorators/current-user.decorator';

export class CreateTaskDto {
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(TaskStatus)
  status?: TaskStatus;

  @IsOptional()
  @IsEnum(TaskPriority)
  priority?: TaskPriority;

  @IsOptional()
  @IsDateString()
  deadline?: string;

  @IsOptional()
  @IsString()
  milestoneId?: string;

  @IsOptional()
  @IsString()
  assigneeId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  labels?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  checklists?: string[];
}

export class UpdateTaskDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(TaskPriority)
  priority?: TaskPriority;

  @IsOptional()
  @IsDateString()
  deadline?: string | null;

  @IsOptional()
  @IsString()
  milestoneId?: string | null;

  @IsOptional()
  @IsString()
  assigneeId?: string | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  labels?: string[];
}

export class MoveTaskDto {
  @IsEnum(TaskStatus)
  status: TaskStatus;

  @IsInt()
  @Min(0)
  position: number;

  @IsInt()
  @Min(1)
  expectedVersion: number;
}

export class CreateChecklistDto {
  @IsString()
  title: string;
}

export class UpdateChecklistDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsBoolean()
  isDone?: boolean;
}

export class CreateCommentDto {
  @IsString()
  content: string;
}

const TASK_INCLUDE = {
  assignee: { select: { id: true, fullName: true, email: true, studentCode: true } },
  creator: { select: { id: true, fullName: true, email: true, role: true } },
  milestone: { select: { id: true, title: true, dueDate: true } },
  checklists: { orderBy: { position: 'asc' as const } },
  attachments: { orderBy: { createdAt: 'desc' as const } },
  comments: {
    orderBy: { createdAt: 'asc' as const },
    include: { author: { select: { id: true, fullName: true, role: true } } },
  },
};

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly notifications: NotificationsService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  async listByProject(projectId: string, user: AuthUser) {
    await this.getProjectWithAccess(projectId, user);
    return this.prisma.task.findMany({
      where: { projectId },
      orderBy: [{ status: 'asc' }, { position: 'asc' }, { createdAt: 'desc' }],
      include: TASK_INCLUDE,
    });
  }

  async create(projectId: string, dto: CreateTaskDto, user: AuthUser) {
    const project = await this.getProjectWithAccess(projectId, user);
    this.assertStudentCanModifyTasks(project, user);

    const title = dto.title?.trim();
    if (!title) {
      throw new BadRequestException('Tiêu đề công việc không được để trống');
    }

    if (dto.deadline) {
      const due = new Date(dto.deadline);
      if (isNaN(due.getTime()) || due.getTime() < Date.now()) {
        throw new BadRequestException('Hạn nộp (Deadline) phải lớn hơn thời gian hiện tại');
      }
    }

    const targetStatus = dto.status ?? TaskStatus.TODO;
    const countInColumn = await this.prisma.task.count({
      where: { projectId, status: targetStatus },
    });

    const task = await this.prisma.task.create({
      data: {
        projectId,
        title,
        description: dto.description?.trim(),
        status: targetStatus,
        priority: dto.priority ?? TaskPriority.MEDIUM,
        position: countInColumn,
        deadline: dto.deadline ? new Date(dto.deadline) : null,
        milestoneId: dto.milestoneId || null,
        assigneeId: dto.assigneeId || null,
        creatorId: user.id,
        labels: dto.labels ?? [],
        checklists: dto.checklists?.length
          ? {
              create: dto.checklists
                .map((c) => c.trim())
                .filter(Boolean)
                .map((c, idx) => ({ title: c, position: idx })),
            }
          : undefined,
      },
      include: TASK_INCLUDE,
    });

    await this.recomputeProjectProgress(projectId);
    this.realtime.emitToProject(projectId, 'TASK_CREATED', task);

    if (dto.assigneeId && dto.assigneeId !== user.id) {
      await this.notifications.create({
        userId: dto.assigneeId,
        title: 'Bạn được phân công Task mới',
        body: `"${task.title}" trong đồ án ${project.title}`,
        type: 'TASK_ASSIGNED',
        link: `/projects/${projectId}`,
      });
    }

    return task;
  }

  async update(taskId: string, dto: UpdateTaskDto, user: AuthUser) {
    const existing = await this.prisma.task.findUnique({ where: { id: taskId } });
    if (!existing) throw new NotFoundException('Không tìm thấy công việc');
    const project = await this.getProjectWithAccess(existing.projectId, user);
    this.assertStudentCanModifyTasks(project, user);

    if (dto.deadline) {
      const due = new Date(dto.deadline);
      if (isNaN(due.getTime())) {
        throw new BadRequestException('Định dạng hạn nộp không hợp lệ');
      }
    }

    const updated = await this.prisma.task.update({
      where: { id: taskId },
      data: {
        title: dto.title !== undefined ? dto.title.trim() : undefined,
        description: dto.description,
        priority: dto.priority,
        deadline: dto.deadline === null ? null : dto.deadline ? new Date(dto.deadline) : undefined,
        milestoneId: dto.milestoneId === null ? null : dto.milestoneId || undefined,
        assigneeId: dto.assigneeId === null ? null : dto.assigneeId || undefined,
        labels: dto.labels,
        version: { increment: 1 },
      },
      include: TASK_INCLUDE,
    });

    this.realtime.emitToProject(existing.projectId, 'TASK_UPDATED', updated);
    return updated;
  }

  async move(taskId: string, dto: MoveTaskDto, user: AuthUser) {
    const existing = await this.prisma.task.findUnique({ where: { id: taskId } });
    if (!existing) throw new NotFoundException('Không tìm thấy công việc');

    const project = await this.getProjectWithAccess(existing.projectId, user);
    this.assertStudentCanModifyTasks(project, user);

    // RBAC Rule: Only Leader (or Solo student) can move tasks to DONE in group projects
    if (dto.status === TaskStatus.DONE && existing.status !== TaskStatus.DONE) {
      const membership = project.members.find((m) => m.userId === user.id);
      if (user.role !== SystemRole.ADMIN && membership?.role === MemberRole.MEMBER) {
        throw new ForbiddenException(
          'Chỉ Trưởng nhóm (Leader) mới có quyền chuyển Task sang trạng thái Hoàn thành (Done)',
        );
      }
    }

    // UC-12 Optimistic Locking: atomic update verifying expectedVersion
    const result = await this.prisma.task.updateMany({
      where: { id: taskId, version: dto.expectedVersion },
      data: {
        status: dto.status,
        position: dto.position,
        version: { increment: 1 },
        completedAt: dto.status === TaskStatus.DONE ? new Date() : null,
      },
    });

    if (result.count === 0) {
      const latestTask = await this.prisma.task.findUnique({
        where: { id: taskId },
        include: TASK_INCLUDE,
      });
      throw new ConflictException({
        message: 'Dữ liệu vừa được cập nhật bởi người dùng khác',
        latestTask,
      });
    }

    const updated = await this.prisma.task.findUnique({
      where: { id: taskId },
      include: TASK_INCLUDE,
    });

    const progressPercent = await this.recomputeProjectProgress(existing.projectId);

    this.realtime.emitToProject(existing.projectId, 'TASK_MOVED', {
      task: updated,
      sourceStatus: existing.status,
      targetStatus: dto.status,
      progressPercent,
      movedBy: user.fullName,
    });

    // UC-12 Alternate Flow 1a-1b: Notify Advisor & Leader when moved to REVIEW
    if (dto.status === TaskStatus.REVIEW && existing.status !== TaskStatus.REVIEW) {
      const leaderIds = project.members
        .filter((m) => m.role === MemberRole.LEADER)
        .map((m) => m.userId);
      const notifyTargets = [project.advisorId, ...leaderIds].filter((id) => id !== user.id);
      await this.notifications.createMany(notifyTargets, {
        title: 'Task chờ kiểm duyệt (Review)',
        body: `${user.fullName} đã chuyển "${updated?.title}" sang cột Review`,
        type: 'TASK_REVIEW',
        link: `/projects/${existing.projectId}`,
      });
    }

    await this.audit.log({
      actorId: user.id,
      action: 'MOVE_TASK',
      entityType: 'Task',
      entityId: taskId,
      metadata: {
        title: updated?.title,
        from: existing.status,
        to: dto.status,
      },
    });

    return { task: updated, progressPercent };
  }

  async remove(taskId: string, user: AuthUser) {
    const existing = await this.prisma.task.findUnique({ where: { id: taskId } });
    if (!existing) throw new NotFoundException('Không tìm thấy công việc');
    const project = await this.getProjectWithAccess(existing.projectId, user);
    this.assertStudentCanModifyTasks(project, user);

    const membership = project.members.find((m) => m.userId === user.id);
    if (
      user.role !== SystemRole.ADMIN &&
      membership?.role !== MemberRole.LEADER &&
      membership?.role !== MemberRole.SOLO &&
      existing.creatorId !== user.id
    ) {
      throw new ForbiddenException('Chỉ Trưởng nhóm hoặc người tạo Task mới có quyền xóa Task');
    }

    await this.prisma.task.delete({ where: { id: taskId } });
    const progressPercent = await this.recomputeProjectProgress(existing.projectId);
    this.realtime.emitToProject(existing.projectId, 'TASK_DELETED', {
      taskId,
      progressPercent,
    });
    return { deleted: true, progressPercent };
  }

  async addChecklist(taskId: string, dto: CreateChecklistDto, user: AuthUser) {
    const task = await this.prisma.task.findUnique({ where: { id: taskId } });
    if (!task) throw new NotFoundException('Không tìm thấy công việc');
    const project = await this.getProjectWithAccess(task.projectId, user);
    this.assertStudentCanModifyTasks(project, user);

    const count = await this.prisma.taskChecklist.count({ where: { taskId } });
    await this.prisma.taskChecklist.create({
      data: { taskId, title: dto.title.trim(), position: count },
    });

    return this.emitRefreshedTask(taskId, task.projectId);
  }

  async updateChecklist(checklistId: string, dto: UpdateChecklistDto, user: AuthUser) {
    const item = await this.prisma.taskChecklist.findUnique({
      where: { id: checklistId },
      include: { task: true },
    });
    if (!item) throw new NotFoundException('Không tìm thấy mục checklist');
    const project = await this.getProjectWithAccess(item.task.projectId, user);
    this.assertStudentCanModifyTasks(project, user);

    await this.prisma.taskChecklist.update({
      where: { id: checklistId },
      data: dto,
    });

    return this.emitRefreshedTask(item.taskId, item.task.projectId);
  }

  async deleteChecklist(checklistId: string, user: AuthUser) {
    const item = await this.prisma.taskChecklist.findUnique({
      where: { id: checklistId },
      include: { task: true },
    });
    if (!item) throw new NotFoundException('Không tìm thấy mục checklist');
    const project = await this.getProjectWithAccess(item.task.projectId, user);
    this.assertStudentCanModifyTasks(project, user);

    await this.prisma.taskChecklist.delete({ where: { id: checklistId } });
    return this.emitRefreshedTask(item.taskId, item.task.projectId);
  }

  async addComment(taskId: string, dto: CreateCommentDto, user: AuthUser) {
    const task = await this.prisma.task.findUnique({ where: { id: taskId } });
    if (!task) throw new NotFoundException('Không tìm thấy công việc');
    await this.getProjectWithAccess(task.projectId, user);

    await this.prisma.comment.create({
      data: {
        taskId,
        authorId: user.id,
        content: dto.content.trim(),
      },
    });

    return this.emitRefreshedTask(taskId, task.projectId);
  }

  async addAttachment(taskId: string, file: Express.Multer.File, user: AuthUser) {
    const task = await this.prisma.task.findUnique({ where: { id: taskId } });
    if (!task) throw new NotFoundException('Không tìm thấy công việc');
    const project = await this.getProjectWithAccess(task.projectId, user);
    this.assertStudentCanModifyTasks(project, user);

    const saved = this.storage.validateAndSave(file);
    await this.prisma.attachment.create({
      data: {
        ...saved,
        taskId,
        uploadedById: user.id,
      },
    });

    return this.emitRefreshedTask(taskId, task.projectId);
  }

  private async emitRefreshedTask(taskId: string, projectId: string) {
    const refreshed = await this.prisma.task.findUnique({
      where: { id: taskId },
      include: TASK_INCLUDE,
    });
    this.realtime.emitToProject(projectId, 'TASK_UPDATED', refreshed);
    return refreshed;
  }

  async recomputeProjectProgress(projectId: string) {
    const tasks = await this.prisma.task.findMany({
      where: { projectId },
      select: { status: true },
    });
    const total = tasks.length;
    const done = tasks.filter((t) => t.status === TaskStatus.DONE).length;
    const progressPercent = total > 0 ? Math.round((done / total) * 1000) / 10 : 0;

    await this.prisma.project.update({
      where: { id: projectId },
      data: { progressPercent },
    });
    return progressPercent;
  }

  private assertStudentCanModifyTasks(project: { members: { userId: string }[] }, user: AuthUser) {
    if (user.role === SystemRole.ADVISOR) {
      throw new ForbiddenException(
        'Giảng viên chỉ có quyền xem bảng Kanban. Chỉ sinh viên trong đồ án mới có thể thêm, sửa, kéo-thả hoặc xóa công việc.',
      );
    }
    if (user.role !== SystemRole.ADMIN && !project.members.some((m) => m.userId === user.id)) {
      throw new ForbiddenException('Chỉ sinh viên thành viên của đồ án mới có quyền chỉnh sửa Kanban');
    }
  }

  private async getProjectWithAccess(projectId: string, user: AuthUser) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: { members: true },
    });
    if (!project) throw new NotFoundException('Không tìm thấy đồ án');
    if (user.role === SystemRole.ADMIN || project.advisorId === user.id) return project;
    if (!project.members.some((m) => m.userId === user.id)) {
      throw new ForbiddenException('Bạn không có quyền thao tác trong đồ án này');
    }
    return project;
  }
}
