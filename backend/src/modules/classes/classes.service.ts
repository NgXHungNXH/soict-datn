import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { ClassPhase, ProjectCategory, SystemRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/services/audit.service';
import { AuthUser } from '../../common/decorators/current-user.decorator';

export class CreateCourseDto {
  @IsString()
  code: string;

  @IsString()
  name: string;

  @IsString()
  semester: string;

  @IsOptional()
  @IsString()
  description?: string;
}

export class CreateClassDto {
  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  semester?: string;

  @IsOptional()
  @IsString()
  courseCode?: string;

  @IsOptional()
  @IsString()
  courseId?: string;

  @IsOptional()
  @IsString()
  advisorId?: string;

  @IsOptional()
  @IsEnum(ProjectCategory)
  defaultCategory?: ProjectCategory;
}

export class UpdateClassDto {
  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  semester?: string;

  @IsOptional()
  @IsString()
  advisorId?: string;

  @IsOptional()
  @IsEnum(ProjectCategory)
  defaultCategory?: ProjectCategory;
}

@Injectable()
export class ClassesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  getCourses() {
    return this.prisma.course.findMany({
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { classes: true } } },
    });
  }

  async createCourse(dto: CreateCourseDto, actorId: string) {
    const existing = await this.prisma.course.findUnique({ where: { code: dto.code.toUpperCase() } });
    if (existing) throw new ConflictException('Mã học phần đã tồn tại');

    const course = await this.prisma.course.create({
      data: {
        code: dto.code.toUpperCase().trim(),
        name: dto.name.trim(),
        semester: dto.semester.trim(),
        description: dto.description?.trim(),
      },
    });
    await this.audit.log({
      actorId,
      action: 'CREATE_COURSE',
      entityType: 'Course',
      entityId: course.id,
      metadata: { code: course.code, name: course.name },
    });
    return course;
  }

  getClasses(user: AuthUser, query?: { semester?: string; courseCode?: string }) {
    const where: any =
      user.role === SystemRole.ADMIN
        ? {}
        : user.role === SystemRole.ADVISOR
          ? { advisorId: user.id }
          : {
              OR: [
                { enrollments: { some: { studentId: user.id } } },
                { projects: { some: { members: { some: { userId: user.id } } } } },
              ],
            };

    if (query?.semester?.trim()) {
      where.semester = { equals: query.semester.trim(), mode: 'insensitive' };
    }
    if (query?.courseCode?.trim()) {
      where.course = { code: { contains: query.courseCode.trim(), mode: 'insensitive' } };
    }

    return this.prisma.projectClass.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        course: true,
        advisor: { select: { id: true, fullName: true, email: true } },
        _count: {
          select: {
            projects: true,
            enrollments: true,
            assignments: true,
            topicProposals: true,
            registrations: true,
          },
        },
      },
    });
  }

  async createClass(dto: CreateClassDto, user: AuthUser) {
    const advisorId =
      user.role === SystemRole.ADMIN && dto.advisorId ? dto.advisorId : user.id;

    const code = dto.code?.trim().toUpperCase() || null;
    const semester = dto.semester?.trim() || '2026.1';
    const name = dto.name?.trim() || (code ? `Lớp ${code}` : '');
    if (!name) {
      throw new ConflictException('Vui lòng nhập Mã lớp hoặc Tên lớp');
    }

    if (code) {
      const duplicate = await this.prisma.projectClass.findFirst({
        where: {
          advisorId,
          code: { equals: code, mode: 'insensitive' },
          semester: { equals: semester, mode: 'insensitive' },
        },
      });
      if (duplicate) {
        throw new ConflictException(
          `Mã lớp "${code}" trong kỳ ${semester} đã tồn tại trong danh sách của bạn`,
        );
      }
    }

    const category = dto.defaultCategory || ProjectCategory.DATN;

    let courseId = dto.courseId;
    if (!courseId && dto.courseCode?.trim()) {
      const normalizedCourseCode = dto.courseCode.trim().toUpperCase();
      let course = await this.prisma.course.findUnique({
        where: { code: normalizedCourseCode },
      });
      if (!course) {
        course = await this.prisma.course.create({
          data: {
            code: normalizedCourseCode,
            name: name.replace(new RegExp(`^${normalizedCourseCode}\\s*[-–:]?\\s*`, 'i'), '').trim() || name,
            semester,
          },
        });
      }
      courseId = course.id;
    }

    if (!courseId) {
      const preferredCode =
        category === ProjectCategory.PROJECT_1
          ? 'IT3150'
          : category === ProjectCategory.PROJECT_2
            ? 'IT3930'
            : category === ProjectCategory.PROJECT_3
              ? 'IT3940'
              : category === ProjectCategory.BAI_TAP_LON
                ? 'IT3180'
                : 'IT4995';
      const course =
        (await this.prisma.course.findUnique({ where: { code: preferredCode } })) ||
        (await this.prisma.course.findFirst({ orderBy: { createdAt: 'asc' } }));
      if (!course) {
        const created = await this.prisma.course.create({
          data: { code: 'DATN-GEN', name: 'Đồ án Chung', semester },
        });
        courseId = created.id;
      } else {
        courseId = course.id;
      }
    }

    const initialPhase =
      category === ProjectCategory.PROJECT_1
        ? ClassPhase.EXERCISES
        : ClassPhase.TOPIC_REGISTRATION;
    const topicsPublished = category === ProjectCategory.DATN;

    const projectClass = await this.prisma.projectClass.create({
      data: {
        code,
        name,
        semester,
        courseId,
        advisorId,
        defaultCategory: category,
        phase: initialPhase,
        topicsPublished,
      },
      include: {
        course: true,
        advisor: { select: { id: true, fullName: true, email: true } },
        _count: {
          select: {
            projects: true,
            enrollments: true,
            assignments: true,
            topicProposals: true,
            registrations: true,
          },
        },
      },
    });

    await this.audit.log({
      actorId: user.id,
      action: 'CREATE_CLASS',
      entityType: 'ProjectClass',
      entityId: projectClass.id,
      metadata: { code: projectClass.code, name: projectClass.name, defaultCategory: projectClass.defaultCategory },
    });

    return projectClass;
  }

  async updateClass(id: string, dto: UpdateClassDto, actorId: string) {
    const existing = await this.prisma.projectClass.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Không tìm thấy lớp đồ án');

    const updated = await this.prisma.projectClass.update({
      where: { id },
      data: dto,
      include: {
        course: true,
        advisor: { select: { id: true, fullName: true, email: true } },
      },
    });

    await this.audit.log({
      actorId,
      action: 'UPDATE_CLASS',
      entityType: 'ProjectClass',
      entityId: id,
      metadata: dto,
    });
    return updated;
  }

  async deleteClass(id: string, user: AuthUser) {
    const existing = await this.prisma.projectClass.findUnique({
      where: { id },
      include: { _count: { select: { enrollments: true, projects: true } } },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy lớp đồ án');
    if (user.role !== SystemRole.ADMIN && existing.advisorId !== user.id) {
      throw new ForbiddenException('Bạn không có quyền xóa lớp này');
    }

    await this.prisma.projectClass.delete({ where: { id } });

    await this.audit.log({
      actorId: user.id,
      action: 'DELETE_CLASS',
      entityType: 'ProjectClass',
      entityId: id,
      metadata: {
        code: existing.code,
        name: existing.name,
        enrollmentsCount: existing._count.enrollments,
        projectsCount: existing._count.projects,
      },
    });

    return { deleted: true, id };
  }
}
