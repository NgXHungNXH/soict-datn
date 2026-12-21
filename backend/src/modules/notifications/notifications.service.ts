import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async create(params: {
    userId: string;
    title: string;
    body: string;
    type: string;
    link?: string;
  }) {
    const notification = await this.prisma.notification.create({
      data: {
        userId: params.userId,
        title: params.title,
        body: params.body,
        type: params.type,
        link: params.link,
      },
    });
    this.realtime.emitToUser(params.userId, 'NOTIFICATION_NEW', notification);
    return notification;
  }

  async createMany(
    userIds: string[],
    payload: { title: string; body: string; type: string; link?: string },
  ) {
    const uniqueIds = [...new Set(userIds.filter(Boolean))];
    return Promise.all(uniqueIds.map((userId) => this.create({ userId, ...payload })));
  }

  listForUser(userId: string) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });
  }

  markRead(userId: string, id: string) {
    return this.prisma.notification.updateMany({
      where: { id, userId },
      data: { isRead: true },
    });
  }

  markAllRead(userId: string) {
    return this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
  }
}
