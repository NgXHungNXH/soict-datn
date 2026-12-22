import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { MemberRole, ProjectCategory, ProjectType, SystemRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as path from 'path';
import * as XLSX from 'xlsx';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/services/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUser } from '../../common/decorators/current-user.decorator';

const DEFAULT_STUDENT_PASSWORD = 'Password123!';
const ALLOWED_EXCEL_EXTS = new Set(['.xlsx', '.xls', '.csv']);

export class AddManualStudentDto {
  @IsString()
  fullName: string;

  @IsString()
  studentCode: string;

  @IsString()
  account: string;

  @IsOptional()
  @IsString()
  classId?: string;

  @IsOptional()
  @IsString()
  classCode?: string;

  @IsOptional()
  @IsString()
  courseId?: string;
}

export class IndividualAssignmentItemDto {
  @IsString()
  studentId: string;

  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(ProjectCategory)
  category?: ProjectCategory;
}

export enum AssignProjectMode {
  INDIVIDUAL = 'INDIVIDUAL',
  GROUP = 'GROUP',
  ADD_TO_EXISTING_GROUP = 'ADD_TO_EXISTING_GROUP',
}

export class AssignProjectsDto {
  @IsEnum(AssignProjectMode)
  mode: AssignProjectMode;

  @IsString()
  classId: string;

  @IsOptional()
  @IsEnum(ProjectCategory)
  category?: ProjectCategory;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => IndividualAssignmentItemDto)
  items?: IndividualAssignmentItemDto[];

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  studentIds?: string[];

  @IsOptional()
  @IsString()
  leaderId?: string;

  @IsOptional()
  @IsString()
  projectId?: string;
}

function normalizeHeader(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function normalizeEmailAccount(raw: string): string {
  const cleaned = String(raw || '').trim().toLowerCase();
  if (!cleaned) return '';
  if (cleaned.includes('@')) return cleaned;
  const slug = cleaned.replace(/[^a-z0-9._-]+/g, '');
  return slug ? `${slug}@datn.edu.vn` : '';
}

function mapRowFields(rawRow: Record<string, any>) {
  const entries = Object.entries(rawRow).map(([k, v]) => [normalizeHeader(k), String(v ?? '').trim()]);
  const findVal = (aliases: string[]) => {
    for (const [normKey, val] of entries) {
      if (aliases.includes(normKey)) return val;
    }
    return '';
  };

  const fullName = findVal(['ten', 'ho ten', 'ho va ten', 'ten sinh vien', 'fullname', 'full name', 'name']);
  const studentCode = findVal([
    'ma so sinh vien',
    'mssv',
    'msv',
    'ma sv',
    'ma sinh vien',
    'studentcode',
    'student code',
  ]);
  const accountRaw = findVal(['tai khoan', 'email', 'account', 'username', 'ten dang nhap', 'mail']);
  const classCode = findVal([
    'ma lop',
    'lop',
    'class',
    'classcode',
    'class code',
    'ma lop hoc phan',
    'ma lop hp',
  ]);

  return {
    fullName,
    studentCode,
    accountRaw,
    email: normalizeEmailAccount(accountRaw),
    classCode: classCode.toUpperCase(),
  };
}

@Injectable()
export class StudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  generateTemplateBuffer(): Buffer {
    const sampleRows = [
      {
        'Tên': 'Nguyễn Văn Hùng',
        'Mã số sinh viên': '21010101',
        'Tài khoản': 'hung.nv@datn.edu.vn',
        'Mã lớp': 'IT4995-02',
      },
      {
        'Tên': 'Trần Thị Mai',
        'Mã số sinh viên': '21010102',
        'Tài khoản': 'mai.tt@datn.edu.vn',
        'Mã lớp': 'IT4995-02',
      },
      {
        'Tên': 'Lê Đức Thành',
        'Mã số sinh viên': '21010201',
        'Tài khoản': 'thanh.ld',
        'Mã lớp': 'IT3180-02',
      },
      {
        'Tên': 'Phạm Ngọc Linh',
        'Mã số sinh viên': '21010202',
        'Tài khoản': 'linh.pn@datn.edu.vn',
        'Mã lớp': 'IT3180-02',
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(sampleRows);
    worksheet['!cols'] = [{ wch: 24 }, { wch: 18 }, { wch: 28 }, { wch: 14 }];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'DanhSachSinhVien');
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  }

  async importFromExcel(
    file: Express.Multer.File | undefined,
    courseId: string | undefined,
    targetClassId: string | undefined,
    forceTargetClass: boolean,
    user: AuthUser,
  ) {
    if (!file) {
      throw new BadRequestException('Vui lòng chọn file Excel (.xlsx, .xls, .csv)');
    }
    const decodedName = Buffer.from(file.originalname, 'latin1').toString('utf8');
    const ext = path.extname(decodedName).toLowerCase();
    if (!ALLOWED_EXCEL_EXTS.has(ext)) {
      throw new BadRequestException('Định dạng file không hợp lệ. Chỉ hỗ trợ .xlsx, .xls hoặc .csv');
    }

    let fixedTargetClass: any = null;
    if (targetClassId) {
      fixedTargetClass = await this.prisma.projectClass.findUnique({ where: { id: targetClassId } });
      if (!fixedTargetClass) {
        throw new NotFoundException('Không tìm thấy lớp đồ án đích đã chọn');
      }
      if (user.role !== SystemRole.ADMIN && fixedTargetClass.advisorId !== user.id) {
        throw new ForbiddenException('Bạn không quản lý lớp đồ án đích này');
      }
    }

    const workbook = XLSX.read(file.buffer, { type: 'buffer' });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new BadRequestException('File Excel không có trang tính nào');
    }
    const worksheet = workbook.Sheets[firstSheetName];
    const rows = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, { defval: '' });

    if (rows.length === 0) {
      throw new BadRequestException('File Excel không có dữ liệu sinh viên');
    }

    const targetCourse = await this.resolveCourse(courseId);

    let processedRows = 0;
    let createdClasses = 0;
    let createdStudents = 0;
    let existingStudents = 0;
    let enrolledCount = 0;
    const classesMap = new Map<string, { id: string; code: string; name: string }>();
    const errors: { row: number; message: string }[] = [];

    for (let i = 0; i < rows.length; i++) {
      const rowNumber = i + 2; // 1-indexed including header row
      const parsed = mapRowFields(rows[i]);

      const useFixedClass = Boolean(fixedTargetClass && (forceTargetClass || !parsed.classCode));
      const effectiveClassCode = useFixedClass
        ? (fixedTargetClass.code || fixedTargetClass.name).toUpperCase()
        : parsed.classCode;

      if (!parsed.fullName || !parsed.studentCode || !parsed.email || !effectiveClassCode) {
        const missing: string[] = [];
        if (!parsed.fullName) missing.push('Tên');
        if (!parsed.studentCode) missing.push('MSSV');
        if (!parsed.email) missing.push('Tài khoản');
        if (!effectiveClassCode) missing.push('Mã lớp');
        errors.push({ row: rowNumber, message: `Thiếu cột bắt buộc: ${missing.join(', ')}` });
        continue;
      }

      // 1. Find or create ProjectClass owned by advisor
      let projectClass: any = null;
      if (useFixedClass) {
        projectClass = fixedTargetClass;
      } else {
        projectClass = classesMap.get(effectiveClassCode)
          ? await this.prisma.projectClass.findUnique({
              where: { id: classesMap.get(effectiveClassCode)!.id },
            })
          : await this.prisma.projectClass.findFirst({
              where: {
                advisorId: user.id,
                OR: [
                  { code: { equals: effectiveClassCode, mode: 'insensitive' } },
                  { name: { equals: effectiveClassCode, mode: 'insensitive' } },
                ],
              },
            });

        if (!projectClass) {
          projectClass = await this.prisma.projectClass.create({
            data: {
              code: effectiveClassCode,
              name: `Lớp ${effectiveClassCode}`,
              courseId: targetCourse.id,
              advisorId: user.id,
            },
          });
          createdClasses += 1;
        } else if (!projectClass.code) {
          projectClass = await this.prisma.projectClass.update({
            where: { id: projectClass.id },
            data: { code: effectiveClassCode },
          });
        }
      }

      classesMap.set(effectiveClassCode, {
        id: projectClass.id,
        code: projectClass.code || effectiveClassCode,
        name: projectClass.name,
      });

      // 2. Find or create Student User
      let student = await this.prisma.user.findFirst({
        where: {
          OR: [{ email: parsed.email }, { studentCode: parsed.studentCode }],
        },
      });

      if (!student) {
        student = await this.prisma.user.create({
          data: {
            email: parsed.email,
            passwordHash: await bcrypt.hash(parsed.studentCode, 10),
            mustChangePassword: true,
            fullName: parsed.fullName,
            studentCode: parsed.studentCode,
            role: SystemRole.STUDENT,
          },
        });
        createdStudents += 1;
      } else {
        existingStudents += 1;
        if (student.role === SystemRole.STUDENT) {
          const updateData: any = {};
          if (parsed.fullName && parsed.fullName !== student.fullName) {
            updateData.fullName = parsed.fullName;
          }
          if (parsed.studentCode && parsed.studentCode !== student.studentCode) {
            updateData.studentCode = parsed.studentCode;
            if (student.mustChangePassword) {
              updateData.passwordHash = await bcrypt.hash(parsed.studentCode, 10);
            }
          }
          if (parsed.email && parsed.email !== student.email) {
            const emailTaken = await this.prisma.user.findUnique({
              where: { email: parsed.email },
              select: { id: true },
            });
            if (!emailTaken) {
              updateData.email = parsed.email;
            }
          }
          if (Object.keys(updateData).length > 0) {
            student = await this.prisma.user.update({
              where: { id: student.id },
              data: updateData,
            });
          }
        }
      }

      // 3. Upsert ClassEnrollment
      await this.prisma.classEnrollment.upsert({
        where: {
          classId_studentId: {
            classId: projectClass.id,
            studentId: student.id,
          },
        },
        update: {},
        create: {
          classId: projectClass.id,
          studentId: student.id,
        },
      });

      enrolledCount += 1;
      processedRows += 1;
    }

    const classesAffected = Array.from(classesMap.values());

    await this.audit.log({
      actorId: user.id,
      action: 'IMPORT_STUDENTS_EXCEL',
      entityType: 'ProjectClass',
      metadata: {
        fileName: decodedName,
        totalRows: rows.length,
        processedRows,
        createdClasses,
        createdStudents,
        existingStudents,
        errorCount: errors.length,
      },
    });

    return {
      totalRows: rows.length,
      processedRows,
      createdClasses,
      classesAffected,
      createdStudents,
      existingStudents,
      enrolledCount,
      defaultPassword: 'Mã số sinh viên',
      errors,
    };
  }

  async listManagedStudents(
    user: AuthUser,
    query: {
      classId?: string;
      semester?: string;
      courseCode?: string;
      search?: string;
      assignmentStatus?: string;
      category?: ProjectCategory;
    },
  ) {
    const classWhere: any = user.role === SystemRole.ADMIN ? {} : { advisorId: user.id };
    if (query.semester?.trim()) {
      classWhere.semester = { equals: query.semester.trim(), mode: 'insensitive' };
    }
    if (query.courseCode?.trim()) {
      classWhere.course = { code: { contains: query.courseCode.trim(), mode: 'insensitive' } };
    }

    const classes = await this.prisma.projectClass.findMany({
      where: classWhere,
      orderBy: { createdAt: 'desc' },
      include: {
        course: true,
        _count: { select: { enrollments: true, projects: true } },
      },
    });

    const allowedClassIds = classes.map((c) => c.id);
    const effectiveClassId =
      query.classId && allowedClassIds.includes(query.classId) ? query.classId : undefined;
    const targetClassIds = effectiveClassId ? [effectiveClassId] : allowedClassIds;

    if (targetClassIds.length === 0) {
      return {
        classes,
        students: [],
        existingGroupProjects: [],
      };
    }

    const searchTrimmed = query.search?.trim();
    const enrollments = await this.prisma.classEnrollment.findMany({
      where: {
        classId: { in: targetClassIds },
        ...(searchTrimmed
          ? {
              student: {
                OR: [
                  { fullName: { contains: searchTrimmed, mode: 'insensitive' } },
                  { studentCode: { contains: searchTrimmed, mode: 'insensitive' } },
                  { email: { contains: searchTrimmed, mode: 'insensitive' } },
                ],
              },
            }
          : {}),
      },
      orderBy: [{ projectClass: { code: 'asc' } }, { student: { studentCode: 'asc' } }],
      include: {
        projectClass: { include: { course: true } },
        student: {
          select: {
            id: true,
            fullName: true,
            studentCode: true,
            email: true,
            isActive: true,
          },
        },
      },
    });

    const projects = await this.prisma.project.findMany({
      where: { classId: { in: targetClassIds } },
      include: {
        members: true,
        _count: { select: { members: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const projectMapByClassStudent = new Map<
      string,
      {
        projectId: string;
        title: string;
        type: ProjectType;
        category: ProjectCategory;
        memberRole: MemberRole;
        progressPercent: number;
        processScore: number | null;
        finalScore: number | null;
        totalScore: number | null;
        gradeComment: string | null;
      }[]
    >();

    // Precompute Phase 1 exercise averages for PROJECT_1 classes
    const p1ClassIds = classes
      .filter((c) => c.defaultCategory === ProjectCategory.PROJECT_1)
      .map((c) => c.id);
    const phase1AvgByClassStudent = new Map<string, number | null>();
    if (p1ClassIds.length > 0) {
      const p1Assignments = await this.prisma.classAssignment.findMany({
        where: { classId: { in: p1ClassIds } },
        select: {
          classId: true,
          maxScore: true,
          submissions: {
            where: { score: { not: null } },
            select: { studentId: true, score: true },
          },
        },
      });
      const scoresBucket = new Map<string, number[]>();
      for (const as of p1Assignments) {
        for (const sub of as.submissions) {
          if (sub.score !== null && sub.score !== undefined) {
            const key = `${as.classId}:${sub.studentId}`;
            const norm = as.maxScore > 0 ? (Number(sub.score) / as.maxScore) * 10 : Number(sub.score);
            const arr = scoresBucket.get(key) || [];
            arr.push(norm);
            scoresBucket.set(key, arr);
          }
        }
      }
      for (const [key, arr] of scoresBucket.entries()) {
        const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
        phase1AvgByClassStudent.set(key, Math.round(avg * 2) / 2);
      }
    }

    for (const p of projects) {
      for (const m of p.members) {
        const key = `${p.classId}:${m.userId}`;
        const list = projectMapByClassStudent.get(key) || [];
        const isP1 = p.category === ProjectCategory.PROJECT_1;
        const qt = isP1
          ? (phase1AvgByClassStudent.get(key) ?? m.processScore ?? null)
          : (m.processScore ?? null);
        const ck = m.finalScore ?? null;
        const total =
          qt !== null && ck !== null
            ? Math.round(((qt + ck) / 2) * 100) / 100
            : m.totalScore ?? null;
        list.push({
          projectId: p.id,
          title: p.title,
          type: p.type,
          category: p.category,
          memberRole: m.role,
          progressPercent: p.progressPercent,
          processScore: qt,
          finalScore: ck,
          totalScore: total,
          gradeComment: m.gradeComment ?? null,
        });
        projectMapByClassStudent.set(key, list);
      }
    }

    let students = enrollments.map((en) => {
      const key = `${en.classId}:${en.studentId}`;
      const assignedProjects = projectMapByClassStudent.get(key) || [];
      const primary = assignedProjects[0];
      const isP1 = en.projectClass.defaultCategory === ProjectCategory.PROJECT_1;
      const processScore = primary
        ? primary.processScore
        : isP1
          ? (phase1AvgByClassStudent.get(key) ?? null)
          : null;
      const finalScore = primary ? primary.finalScore : null;
      const totalScore = primary ? primary.totalScore : null;
      return {
        enrollmentId: en.id,
        classId: en.classId,
        classCode: en.projectClass.code || en.projectClass.name,
        className: en.projectClass.name,
        defaultCategory: en.projectClass.defaultCategory,
        courseCode: en.projectClass.course.code,
        courseName: en.projectClass.course.name,
        student: en.student,
        assignedProjects,
        processScore,
        finalScore,
        totalScore,
        createdAt: en.createdAt,
      };
    });

    if (query.assignmentStatus === 'UNASSIGNED') {
      students = students.filter((s) => s.assignedProjects.length === 0);
    } else if (query.assignmentStatus === 'INDIVIDUAL') {
      students = students.filter((s) => s.assignedProjects.some((p) => p.type === ProjectType.INDIVIDUAL));
    } else if (query.assignmentStatus === 'GROUP') {
      students = students.filter((s) => s.assignedProjects.some((p) => p.type === ProjectType.GROUP));
    }

    if (query.category) {
      students = students.filter((s) => s.assignedProjects.some((p) => p.category === query.category));
    }

    const existingGroupProjects = projects
      .filter((p) => p.type === ProjectType.GROUP)
      .map((p) => ({
        id: p.id,
        title: p.title,
        classId: p.classId,
        category: p.category,
        memberCount: p._count.members,
      }));

    return {
      classes,
      students,
      existingGroupProjects,
    };
  }

  async addManualStudent(dto: AddManualStudentDto, user: AuthUser) {
    const email = normalizeEmailAccount(dto.account);
    if (!email) {
      throw new BadRequestException('Tài khoản / Email sinh viên không hợp lệ');
    }

    let projectClass: any = null;
    if (dto.classId) {
      projectClass = await this.prisma.projectClass.findUnique({ where: { id: dto.classId } });
      if (!projectClass) throw new NotFoundException('Không tìm thấy lớp đồ án');
      if (user.role !== SystemRole.ADMIN && projectClass.advisorId !== user.id) {
        throw new ForbiddenException('Bạn không quản lý lớp này');
      }
    } else if (dto.classCode?.trim()) {
      const codeUpper = dto.classCode.trim().toUpperCase();
      projectClass = await this.prisma.projectClass.findFirst({
        where: {
          advisorId: user.id,
          OR: [
            { code: { equals: codeUpper, mode: 'insensitive' } },
            { name: { equals: codeUpper, mode: 'insensitive' } },
          ],
        },
      });
      if (!projectClass) {
        const course = await this.resolveCourse(dto.courseId);
        projectClass = await this.prisma.projectClass.create({
          data: {
            code: codeUpper,
            name: `Lớp ${codeUpper}`,
            courseId: course.id,
            advisorId: user.id,
          },
        });
      }
    } else {
      throw new BadRequestException('Vui lòng chọn lớp có sẵn hoặc nhập mã lớp mới');
    }

    let student = await this.prisma.user.findFirst({
      where: {
        OR: [{ email }, { studentCode: dto.studentCode.trim() }],
      },
    });

    const isNew = !student;
    if (!student) {
      const passwordHash = await bcrypt.hash(dto.studentCode.trim(), 10);
      student = await this.prisma.user.create({
        data: {
          email,
          passwordHash,
          fullName: dto.fullName.trim(),
          studentCode: dto.studentCode.trim(),
          role: SystemRole.STUDENT,
          mustChangePassword: true,
        },
      });
    }

    const enrollment = await this.prisma.classEnrollment.upsert({
      where: {
        classId_studentId: {
          classId: projectClass.id,
          studentId: student.id,
        },
      },
      update: {},
      create: {
        classId: projectClass.id,
        studentId: student.id,
      },
    });

    return {
      enrollment,
      student: {
        id: student.id,
        fullName: student.fullName,
        studentCode: student.studentCode,
        email: student.email,
      },
      classCode: projectClass.code || projectClass.name,
      isNewAccount: isNew,
      defaultPassword: isNew ? dto.studentCode.trim() : null,
    };
  }

  async removeEnrollment(enrollmentId: string, user: AuthUser) {
    const enrollment = await this.prisma.classEnrollment.findUnique({
      where: { id: enrollmentId },
      include: { projectClass: true },
    });
    if (!enrollment) throw new NotFoundException('Không tìm thấy sinh viên trong lớp');
    if (user.role !== SystemRole.ADMIN && enrollment.projectClass.advisorId !== user.id) {
      throw new ForbiddenException('Bạn không có quyền xóa sinh viên khỏi lớp này');
    }

    await this.prisma.classEnrollment.delete({ where: { id: enrollmentId } });
    return { deleted: true };
  }

  async assignProjects(dto: AssignProjectsDto, user: AuthUser) {
    const projectClass = await this.prisma.projectClass.findUnique({
      where: { id: dto.classId },
    });
    if (!projectClass) throw new NotFoundException('Không tìm thấy lớp đồ án');
    if (user.role !== SystemRole.ADMIN && projectClass.advisorId !== user.id) {
      throw new ForbiddenException('Bạn không có quyền phân đồ án cho lớp này');
    }

    if (dto.mode === AssignProjectMode.INDIVIDUAL) {
      if (!dto.items || dto.items.length === 0) {
        throw new BadRequestException('Danh sách sinh viên phân đồ án cá nhân đang trống');
      }

      const createdProjects: any[] = [];
      for (const item of dto.items) {
        const title = item.title?.trim();
        if (!title) {
          throw new BadRequestException('Tên đề tài cá nhân không được để trống');
        }
        const project = await this.prisma.project.create({
          data: {
            title,
            description: item.description?.trim() || null,
            type: ProjectType.INDIVIDUAL,
            category: item.category || dto.category || projectClass.defaultCategory || ProjectCategory.DATN,
            classId: projectClass.id,
            advisorId: projectClass.advisorId,
            members: {
              create: [{ userId: item.studentId, role: MemberRole.SOLO }],
            },
          },
        });
        createdProjects.push(project);

        await this.notifications.create({
          userId: item.studentId,
          title: 'Bạn được phân công Đồ án Cá nhân',
          body: `Đề tài: ${project.title}`,
          type: 'PROJECT_ASSIGNED',
          link: `/projects/${project.id}`,
        });
      }

      await this.audit.log({
        actorId: user.id,
        action: 'ASSIGN_INDIVIDUAL_PROJECTS',
        entityType: 'Project',
        metadata: { classId: projectClass.id, count: createdProjects.length },
      });

      return { mode: dto.mode, createdProjects };
    }

    if (dto.mode === AssignProjectMode.GROUP) {
      if (!dto.title?.trim()) {
        throw new BadRequestException('Vui lòng nhập tên đề tài nhóm');
      }
      const uniqueStudentIds = [...new Set(dto.studentIds || [])];
      if (uniqueStudentIds.length === 0) {
        throw new BadRequestException('Vui lòng chọn ít nhất 1 sinh viên cho nhóm');
      }
      const leaderId =
        dto.leaderId && uniqueStudentIds.includes(dto.leaderId)
          ? dto.leaderId
          : uniqueStudentIds[0];

      const project = await this.prisma.project.create({
        data: {
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          type: ProjectType.GROUP,
          category: dto.category || projectClass.defaultCategory || ProjectCategory.DATN,
          classId: projectClass.id,
          advisorId: projectClass.advisorId,
          members: {
            create: uniqueStudentIds.map((studentId) => ({
              userId: studentId,
              role: studentId === leaderId ? MemberRole.LEADER : MemberRole.MEMBER,
            })),
          },
        },
        include: {
          members: { include: { user: { select: { id: true, fullName: true } } } },
        },
      });

      await this.notifications.createMany(uniqueStudentIds, {
        title: 'Bạn được phân công Đồ án Nhóm',
        body: `Đề tài: ${project.title}`,
        type: 'PROJECT_ASSIGNED',
        link: `/projects/${project.id}`,
      });

      await this.audit.log({
        actorId: user.id,
        action: 'ASSIGN_GROUP_PROJECT',
        entityType: 'Project',
        entityId: project.id,
        metadata: { classId: projectClass.id, memberCount: uniqueStudentIds.length },
      });

      return { mode: dto.mode, project };
    }

    if (dto.mode === AssignProjectMode.ADD_TO_EXISTING_GROUP) {
      if (!dto.projectId) {
        throw new BadRequestException('Vui lòng chọn nhóm đồ án có sẵn');
      }
      const uniqueStudentIds = [...new Set(dto.studentIds || [])];
      if (uniqueStudentIds.length === 0) {
        throw new BadRequestException('Vui lòng chọn sinh viên để thêm vào nhóm');
      }

      const project = await this.prisma.project.findUnique({ where: { id: dto.projectId } });
      if (!project || project.type !== ProjectType.GROUP) {
        throw new NotFoundException('Không tìm thấy đồ án nhóm hợp lệ');
      }
      if (user.role !== SystemRole.ADMIN && project.advisorId !== user.id) {
        throw new ForbiddenException('Bạn không quản lý đồ án nhóm này');
      }

      for (const studentId of uniqueStudentIds) {
        await this.prisma.projectMember.upsert({
          where: { projectId_userId: { projectId: project.id, userId: studentId } },
          update: {},
          create: {
            projectId: project.id,
            userId: studentId,
            role: MemberRole.MEMBER,
          },
        });
      }

      await this.notifications.createMany(uniqueStudentIds, {
        title: 'Bạn đã được thêm vào Đồ án Nhóm',
        body: `Đề tài: ${project.title}`,
        type: 'MEMBER_ADDED',
        link: `/projects/${project.id}`,
      });

      await this.audit.log({
        actorId: user.id,
        action: 'ADD_STUDENTS_TO_GROUP',
        entityType: 'Project',
        entityId: project.id,
        metadata: { addedCount: uniqueStudentIds.length },
      });

      return { mode: dto.mode, projectId: project.id, addedCount: uniqueStudentIds.length };
    }

    throw new BadRequestException('Chế độ phân đồ án không hợp lệ');
  }

  private async resolveCourse(courseId?: string) {
    if (courseId) {
      const course = await this.prisma.course.findUnique({ where: { id: courseId } });
      if (!course) throw new NotFoundException('Không tìm thấy học phần đã chọn');
      return course;
    }

    const first = await this.prisma.course.findFirst({ orderBy: { createdAt: 'asc' } });
    if (first) return first;

    return this.prisma.course.upsert({
      where: { code: 'DATN-GEN' },
      update: {},
      create: {
        code: 'DATN-GEN',
        name: 'Đồ án Chung',
        semester: '20261',
        description: 'Học phần mặc định khi import danh sách lớp từ Excel',
      },
    });
  }
}
