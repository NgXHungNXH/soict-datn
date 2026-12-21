import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { IsString, MinLength } from 'class-validator';
import { SystemRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { AuthUser } from '../../common/decorators/current-user.decorator';

export class SendMessageDto {
  @IsString()
  @MinLength(1)
  content: string;
}

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async list(projectId: string, user: AuthUser) {
    await this.assertProjectAccess(projectId, user);
    return this.prisma.message.findMany({
      where: { projectId },
      orderBy: { createdAt: 'asc' },
      take: 200,
      include: {
        sender: { select: { id: true, fullName: true, email: true, role: true } },
      },
    });
  }

  async send(projectId: string, dto: SendMessageDto, user: AuthUser) {
    await this.assertProjectAccess(projectId, user);
    const message = await this.prisma.message.create({
      data: {
        projectId,
        senderId: user.id,
        content: dto.content.trim(),
      },
      include: {
        sender: { select: { id: true, fullName: true, email: true, role: true } },
      },
    });
    this.realtime.emitToProject(projectId, 'MESSAGE_SENT', message);
    return message;
  }

  private async assertProjectAccess(projectId: string, user: AuthUser) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: { members: true },
    });
    if (!project) throw new NotFoundException('Không tìm thấy đồ án');
    if (user.role === SystemRole.ADMIN || project.advisorId === user.id) return;
    if (!project.members.some((m) => m.userId === user.id)) {
      throw new ForbiddenException('Không có quyền truy cập kênh chat đồ án này');
    }
  }
}
