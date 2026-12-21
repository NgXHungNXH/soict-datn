import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ProjectType, ReportStatus, SystemRole, TaskPriority, TaskStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthUser } from '../../common/decorators/current-user.decorator';

const PRIORITY_WEIGHT: Record<TaskPriority, number> = {
  [TaskPriority.LOW]: 1,
  [TaskPriority.MEDIUM]: 2,
  [TaskPriority.HIGH]: 3,
};

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview(user: AuthUser) {
    const projectWhere: any =
      user.role === SystemRole.ADMIN
        ? {}
        : user.role === SystemRole.ADVISOR
          ? { advisorId: user.id }
          : { members: { some: { userId: user.id } } };

    const projects = await this.prisma.project.findMany({
      where: projectWhere,
      select: { id: true, type: true, progressPercent: true },
    });

    const projectIds = projects.map((p) => p.id);
    const individualCount = projects.filter((p) => p.type === ProjectType.INDIVIDUAL).length;
    const groupCount = projects.filter((p) => p.type === ProjectType.GROUP).length;

    const [taskStats, pendingReports, upcomingAppointments, overdueTasks] = await Promise.all([
      this.prisma.task.groupBy({
        by: ['status'],
        where: { projectId: { in: projectIds } },
        _count: { _all: true },
      }),
      this.prisma.weeklyReport.count({
        where: { projectId: { in: projectIds }, status: ReportStatus.SUBMITTED },
      }),
      this.prisma.appointment.count({
        where: { projectId: { in: projectIds }, startTime: { gte: new Date() } },
      }),
      this.prisma.task.count({
        where: {
          projectId: { in: projectIds },
          status: { not: TaskStatus.DONE },
          deadline: { lt: new Date() },
        },
      }),
    ]);

    const statusCounts: Record<string, number> = {
      TODO: 0,
      IN_PROGRESS: 0,
      REVIEW: 0,
      DONE: 0,
    };
    let totalTasks = 0;
    for (const row of taskStats) {
      statusCounts[row.status] = row._count._all;
      totalTasks += row._count._all;
    }

    const avgProgress =
      projects.length > 0
        ? Math.round(
            (projects.reduce((acc, p) => acc + p.progressPercent, 0) / projects.length) * 10,
          ) / 10
        : 0;

    return {
      totalProjects: projects.length,
      individualProjects: individualCount,
      groupProjects: groupCount,
      totalTasks,
      doneTasks: statusCounts.DONE,
      statusCounts,
      pendingReports,
      upcomingAppointments,
      overdueTasks,
      avgProgress,
    };
  }

  async getProjectAnalytics(projectId: string, user: AuthUser) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: {
        members: {
          include: {
            user: { select: { id: true, fullName: true, email: true, studentCode: true } },
          },
        },
        tasks: true,
        weeklyReports: { orderBy: { weekNumber: 'asc' } },
      },
    });
    if (!project) throw new NotFoundException('Không tìm thấy đồ án');

    if (
      user.role !== SystemRole.ADMIN &&
      project.advisorId !== user.id &&
      !project.members.some((m) => m.userId === user.id)
    ) {
      throw new ForbiddenException('Không có quyền xem thống kê đồ án này');
    }

    const statusBreakdown = {
      TODO: 0,
      IN_PROGRESS: 0,
      REVIEW: 0,
      DONE: 0,
    };
    for (const t of project.tasks) {
      statusBreakdown[t.status]++;
    }

    // Weighted Member Contribution % calculation
    const memberMap = new Map<
      string,
      {
        userId: string;
        fullName: string;
        studentCode: string | null;
        role: string;
        tasksAssigned: number;
        tasksDone: number;
        tasksOnTime: number;
        score: number;
      }
    >();

    for (const m of project.members) {
      memberMap.set(m.userId, {
        userId: m.userId,
        fullName: m.user.fullName,
        studentCode: m.user.studentCode,
        role: m.role,
        tasksAssigned: 0,
        tasksDone: 0,
        tasksOnTime: 0,
        score: 0,
      });
    }

    for (const task of project.tasks) {
      if (!task.assigneeId) continue;
      const entry = memberMap.get(task.assigneeId);
      if (!entry) continue;

      entry.tasksAssigned += 1;
      const weight = PRIORITY_WEIGHT[task.priority] ?? 1;

      if (task.status === TaskStatus.DONE) {
        entry.tasksDone += 1;
        const isLate =
          task.deadline && task.completedAt
            ? task.completedAt.getTime() > task.deadline.getTime()
            : false;
        if (!isLate) {
          entry.tasksOnTime += 1;
          entry.score += 1.0 * weight;
        } else {
          entry.score += 0.7 * weight;
        }
      } else if (task.status === TaskStatus.REVIEW) {
        entry.score += 0.5 * weight;
      } else if (task.status === TaskStatus.IN_PROGRESS) {
        entry.score += 0.2 * weight;
      }
    }

    const rawContributions = Array.from(memberMap.values());
    const totalScore = rawContributions.reduce((acc, c) => acc + c.score, 0);

    const contributions = rawContributions
      .map((c) => ({
        ...c,
        score: Math.round(c.score * 100) / 100,
        contributionPercent:
          totalScore > 0 ? Math.round((c.score / totalScore) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.contributionPercent - a.contributionPercent);

    return {
      projectId: project.id,
      progressPercent: project.progressPercent,
      totalTasks: project.tasks.length,
      statusBreakdown,
      contributions,
      totalScore: Math.round(totalScore * 100) / 100,
      reportCount: project.weeklyReports.length,
      approvedReports: project.weeklyReports.filter((r) => r.status === ReportStatus.APPROVED).length,
      formula: {
        weights: PRIORITY_WEIGHT,
        coefficients: {
          DONE_ON_TIME: 1.0,
          DONE_LATE: 0.7,
          REVIEW: 0.5,
          IN_PROGRESS: 0.2,
          TODO: 0,
        },
      },
    };
  }
}
