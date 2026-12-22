import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import { SystemRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { StorageService } from '../storage/storage.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUser } from '../../common/decorators/current-user.decorator';

export class SendMessageDto {
  @IsOptional()
  @IsString()
  content?: string;
}

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(projectId: string, user: AuthUser) {
    const project = await this.assertProjectAccess(projectId, user);
    await this.markMessagesAsReadInternal(projectId, user);

    const messages = await this.prisma.message.findMany({
      where: { projectId },
      orderBy: { createdAt: 'asc' },
      take: 200,
      include: {
        sender: { select: { id: true, fullName: true, email: true, role: true } },
      },
    });

    const participantMap = this.buildParticipantMap(project);
    return messages.map((m) => ({
      ...m,
      readBy: (m.readByIds || [])
        .filter((uid) => uid !== m.senderId)
        .map((uid) => participantMap.get(uid))
        .filter((p): p is { id: string; fullName: string } => Boolean(p)),
    }));
  }

  async markRead(projectId: string, user: AuthUser) {
    await this.assertProjectAccess(projectId, user);
    const updatedCount = await this.markMessagesAsReadInternal(projectId, user);
    return { updatedCount };
  }

  private async markMessagesAsReadInternal(projectId: string, user: AuthUser): Promise<number> {
    await this.prisma.notification.updateMany({
      where: {
        userId: user.id,
        type: 'CHAT_MESSAGE',
        isRead: false,
        link: { startsWith: `/projects/${projectId}` },
      },
      data: { isRead: true },
    });

    const unread = await this.prisma.message.findMany({
      where: {
        projectId,
        senderId: { not: user.id },
        NOT: { readByIds: { has: user.id } },
      },
      select: { id: true },
    });

    if (unread.length > 0) {
      await this.prisma.message.updateMany({
        where: { id: { in: unread.map((u) => u.id) } },
        data: { readByIds: { push: user.id } },
      });
      this.realtime.emitToProject(projectId, 'MESSAGES_READ', {
        projectId,
        reader: { id: user.id, fullName: user.fullName },
      });
    }

    return unread.length;
  }

  async send(
    projectId: string,
    dto: SendMessageDto,
    file: Express.Multer.File | undefined,
    user: AuthUser,
  ) {
    const project = await this.assertProjectAccess(projectId, user);
    const trimmed = (dto?.content || '').trim();
    if (!trimmed && !file) {
      throw new BadRequestException('Vui lòng nhập nội dung tin nhắn hoặc đính kèm tài liệu');
    }

    const saved = file ? this.storage.validateAndSave(file) : null;

    const created = await this.prisma.message.create({
      data: {
        projectId,
        senderId: user.id,
        content: trimmed,
        fileName: saved?.fileName || null,
        fileUrl: saved?.fileUrl || null,
        fileSize: saved?.fileSize || null,
        readByIds: [user.id],
      },
      include: {
        sender: { select: { id: true, fullName: true, email: true, role: true } },
      },
    });
    const message = { ...created, readBy: [] as { id: string; fullName: string }[] };
    this.realtime.emitToProject(projectId, 'MESSAGE_SENT', message);

    const recipientIds = new Set<string>();
    if (project.advisorId && project.advisorId !== user.id) {
      recipientIds.add(project.advisorId);
    }
    for (const m of project.members) {
      if (m.userId !== user.id) recipientIds.add(m.userId);
    }

    const preview = trimmed
      ? trimmed.length > 100
        ? `${trimmed.slice(0, 100)}…`
        : trimmed
      : saved
        ? `Đã gửi tệp đính kèm: ${saved.fileName}`
        : 'Tin nhắn mới';

    await Promise.all(
      Array.from(recipientIds).map((recipientId) =>
        this.notifications.create({
          userId: recipientId,
          title: `Tin nhắn mới — ${project.title}`,
          body: `${user.fullName}: ${preview}`,
          type: 'CHAT_MESSAGE',
          link: `/projects/${projectId}?tab=chat`,
        }),
      ),
    );

    return message;
  }

  private buildParticipantMap(project: {
    advisor: { id: string; fullName: string };
    members: { user: { id: string; fullName: string } }[];
  }) {
    const map = new Map<string, { id: string; fullName: string }>();
    if (project.advisor) {
      map.set(project.advisor.id, { id: project.advisor.id, fullName: project.advisor.fullName });
    }
    for (const m of project.members) {
      if (m.user) {
        map.set(m.user.id, { id: m.user.id, fullName: m.user.fullName });
      }
    }
    return map;
  }

  private async assertProjectAccess(projectId: string, user: AuthUser) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: {
        advisor: { select: { id: true, fullName: true } },
        members: { include: { user: { select: { id: true, fullName: true } } } },
      },
    });
    if (!project) throw new NotFoundException('Không tìm thấy đồ án');
    if (user.role === SystemRole.ADMIN || project.advisorId === user.id) return project;
    if (!project.members.some((m) => m.userId === user.id)) {
      throw new ForbiddenException('Không có quyền truy cập kênh chat đồ án này');
    }
    return project;
  }
}
