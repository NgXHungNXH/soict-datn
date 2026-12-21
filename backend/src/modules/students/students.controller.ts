import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import * as multer from 'multer';
import { ProjectCategory, SystemRole } from '@prisma/client';
import {
  AddManualStudentDto,
  AssignProjectsDto,
  StudentsService,
} from './students.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Students & Excel Import (GVHD)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(SystemRole.ADMIN, SystemRole.ADVISOR)
@Controller('students')
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

  @Get('template')
  downloadTemplate(@Res() res: Response) {
    const buffer = this.studentsService.generateTemplateBuffer();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="mau-danh-sach-sinh-vien.xlsx"',
    );
    res.send(buffer);
  }

  @Post('import')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: multer.memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  importExcel(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('courseId') courseId: string | undefined,
    @Body('classId') classId: string | undefined,
    @Body('forceTargetClass') forceTargetClass: string | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.studentsService.importFromExcel(
      file,
      courseId || undefined,
      classId || undefined,
      forceTargetClass === 'true',
      user,
    );
  }

  @Get()
  listManagedStudents(
    @CurrentUser() user: AuthUser,
    @Query('classId') classId?: string,
    @Query('semester') semester?: string,
    @Query('courseCode') courseCode?: string,
    @Query('search') search?: string,
    @Query('assignmentStatus') assignmentStatus?: string,
    @Query('category') category?: ProjectCategory,
  ) {
    return this.studentsService.listManagedStudents(user, {
      classId,
      semester,
      courseCode,
      search,
      assignmentStatus,
      category,
    });
  }

  @Post('manual')
  addManual(@Body() dto: AddManualStudentDto, @CurrentUser() user: AuthUser) {
    return this.studentsService.addManualStudent(dto, user);
  }

  @Delete('enrollments/:id')
  removeEnrollment(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.studentsService.removeEnrollment(id, user);
  }

  @Post('assign-projects')
  assignProjects(@Body() dto: AssignProjectsDto, @CurrentUser() user: AuthUser) {
    return this.studentsService.assignProjects(dto, user);
  }
}
