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
    await this.assertProjectAccess(projectId, user);
    await this.prisma.notification.updateMany({
      where: {
        userId: user.id,
        type: 'CHAT_MESSAGE',
        isRead: false,
        link: { startsWith: `/projects/${projectId}` },
      },
      data: { isRead: true },
    });
    return this.prisma.message.findMany({
      where: { projectId },
      orderBy: { createdAt: 'asc' },
      take: 200,
      include: {
        sender: { select: { id: true, fullName: true, email: true, role: true } },
      },
    });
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

    const message = await this.prisma.message.create({
      data: {
        projectId,
        senderId: user.id,
        content: trimmed,
        fileName: saved?.fileName || null,
        fileUrl: saved?.fileUrl || null,
        fileSize: saved?.fileSize || null,
      },
      include: {
        sender: { select: { id: true, fullName: true, email: true, role: true } },
      },
    });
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

  private async assertProjectAccess(projectId: string, user: AuthUser) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: { members: true },
    });
    if (!project) throw new NotFoundException('Không tìm thấy đồ án');
    if (user.role === SystemRole.ADMIN || project.advisorId === user.id) return project;
    if (!project.members.some((m) => m.userId === user.id)) {
      throw new ForbiddenException('Không có quyền truy cập kênh chat đồ án này');
    }
    return project;
  }
}
