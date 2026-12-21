import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';
import { PrismaService } from '../../prisma/prisma.service';
import { SystemRole } from '@prisma/client';

@WebSocketGateway({
  cors: {
    origin: '*',
  },
})
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(RealtimeGateway.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const rawToken =
        client.handshake.auth?.token ||
        (typeof client.handshake.query?.token === 'string' ? client.handshake.query.token : '');
      const token = rawToken.replace(/^Bearer\s+/i, '');
      if (!token) {
        client.disconnect(true);
        return;
      }

      const payload = await this.jwtService.verifyAsync(token);
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, role: true, fullName: true, isActive: true },
      });
      if (!user || !user.isActive) {
        client.disconnect(true);
        return;
      }

      client.data.user = user;
      await client.join(`user:${user.id}`);
      this.logger.log(`WS connected: ${user.fullName} (${client.id})`);
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    if (client.data?.user) {
      this.logger.log(`WS disconnected: ${client.data.user.fullName} (${client.id})`);
    }
  }

  @SubscribeMessage('JOIN_PROJECT')
  async handleJoinProject(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { projectId: string },
  ) {
    const user = client.data?.user;
    if (!user || !payload?.projectId) return { ok: false };

    const allowed = await this.canAccessProject(user.id, user.role, payload.projectId);
    if (!allowed) {
      return { ok: false, message: 'Không có quyền tham gia phòng đồ án này' };
    }

    await client.join(`project:${payload.projectId}`);
    return { ok: true, room: `project:${payload.projectId}` };
  }

  @SubscribeMessage('LEAVE_PROJECT')
  async handleLeaveProject(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { projectId: string },
  ) {
    if (payload?.projectId) {
      await client.leave(`project:${payload.projectId}`);
    }
    return { ok: true };
  }

  emitToProject(projectId: string, event: string, data: any) {
    if (this.server) {
      this.server.to(`project:${projectId}`).emit(event, data);
    }
  }

  emitToUser(userId: string, event: string, data: any) {
    if (this.server) {
      this.server.to(`user:${userId}`).emit(event, data);
    }
  }

  private async canAccessProject(userId: string, role: SystemRole, projectId: string) {
    if (role === SystemRole.ADMIN) return true;
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: {
        advisorId: true,
        members: { where: { userId }, select: { id: true } },
      },
    });
    if (!project) return false;
    return project.advisorId === userId || project.members.length > 0;
  }
}
