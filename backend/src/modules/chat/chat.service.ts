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

  async send(
    projectId: string,
    dto: SendMessageDto,
    file: Express.Multer.File | undefined,
    user: AuthUser,
  ) {
    await this.assertProjectAccess(projectId, user);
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
