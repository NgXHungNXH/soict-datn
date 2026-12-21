import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import * as multer from 'multer';
import { SystemRole } from '@prisma/client';
import {
  ClassWorkflowService,
  CreateAssignmentDto,
  CreateClassNoticeDto,
  CreateTopicProposalDto,
  CreateTopicRegistrationDto,
  GradeSubmissionDto,
  ReviewTopicRegistrationDto,
  SubmitAssignmentDto,
  SubmitClassNoticeDto,
  UpdateClassPhaseDto,
} from './class-workflow.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Class Workflow (Exercises, Topic Proposals & Registrations)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class ClassWorkflowController {
  constructor(private readonly service: ClassWorkflowService) {}

  @Get('classes/:classId/workspace')
  getWorkspace(@Param('classId') classId: string, @CurrentUser() user: AuthUser) {
    return this.service.getWorkspace(classId, user);
  }

  @Patch('classes/:classId/phase')
  @Roles(SystemRole.ADMIN, SystemRole.ADVISOR)
  updatePhase(
    @Param('classId') classId: string,
    @Body() dto: UpdateClassPhaseDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.updatePhase(classId, dto, user);
  }

  // ---- Project I Exercises ----

  @Get('classes/:classId/assignments')
  listAssignments(@Param('classId') classId: string, @CurrentUser() user: AuthUser) {
    return this.service.listAssignments(classId, user);
  }

  @Post('classes/:classId/assignments')
  @Roles(SystemRole.ADMIN, SystemRole.ADVISOR)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: multer.memoryStorage(),
      limits: { fileSize: 55 * 1024 * 1024 },
    }),
  )
  createAssignment(
    @Param('classId') classId: string,
    @Body() dto: CreateAssignmentDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.createAssignment(classId, dto, file, user);
  }

  @Delete('assignments/:id')
  @Roles(SystemRole.ADMIN, SystemRole.ADVISOR)
  deleteAssignment(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.deleteAssignment(id, user);
  }

  @Post('assignments/:id/submit')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: multer.memoryStorage(),
      limits: { fileSize: 55 * 1024 * 1024 },
    }),
  )
  submitAssignment(
    @Param('id') id: string,
    @Body() dto: SubmitAssignmentDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.submitAssignment(id, dto, file, user);
  }

  @Patch('submissions/:id/grade')
  @Roles(SystemRole.ADMIN, SystemRole.ADVISOR)
  gradeSubmission(
    @Param('id') id: string,
    @Body() dto: GradeSubmissionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.gradeSubmission(id, dto, user);
  }

  // ---- Topic Proposals ----

  @Get('classes/:classId/topics')
  listTopics(@Param('classId') classId: string, @CurrentUser() user: AuthUser) {
    return this.service.listTopics(classId, user);
  }

  @Post('classes/:classId/topics')
  @Roles(SystemRole.ADMIN, SystemRole.ADVISOR)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: multer.memoryStorage(),
      limits: { fileSize: 55 * 1024 * 1024 },
    }),
  )
  createTopic(
    @Param('classId') classId: string,
    @Body() dto: CreateTopicProposalDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.createTopic(classId, dto, file, user);
  }

  @Delete('topics/:id')
  @Roles(SystemRole.ADMIN, SystemRole.ADVISOR)
  deleteTopic(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.deleteTopic(id, user);
  }

  @Post('classes/:classId/topics/publish')
  @Roles(SystemRole.ADMIN, SystemRole.ADVISOR)
  publishTopics(@Param('classId') classId: string, @CurrentUser() user: AuthUser) {
    return this.service.publishTopics(classId, user);
  }

  // ---- Topic Registrations ----

  @Get('classes/:classId/registrations')
  listRegistrations(@Param('classId') classId: string, @CurrentUser() user: AuthUser) {
    return this.service.listRegistrations(classId, user);
  }

  @Post('classes/:classId/registrations')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: multer.memoryStorage(),
      limits: { fileSize: 55 * 1024 * 1024 },
    }),
  )
  createRegistration(
    @Param('classId') classId: string,
    @Body() dto: CreateTopicRegistrationDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.createRegistration(classId, dto, file, user);
  }

  @Patch('registrations/:id/review')
  @Roles(SystemRole.ADMIN, SystemRole.ADVISOR)
  reviewRegistration(
    @Param('id') id: string,
    @Body() dto: ReviewTopicRegistrationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.reviewRegistration(id, dto, user);
  }

  // ---- Class Notices (Shared Deadlines / Requirements & Reference Materials) ----

  @Get('classes/:classId/notices')
  listNotices(
    @Param('classId') classId: string,
    @Query('projectId') projectId: string | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.listNotices(classId, user, projectId);
  }

  @Post('classes/:classId/notices')
  @Roles(SystemRole.ADMIN, SystemRole.ADVISOR)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: multer.memoryStorage(),
      limits: { fileSize: 55 * 1024 * 1024 },
    }),
  )
  createNotice(
    @Param('classId') classId: string,
    @Body() dto: CreateClassNoticeDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.createNotice(classId, dto, file, user);
  }

  @Delete('notices/:id')
  @Roles(SystemRole.ADMIN, SystemRole.ADVISOR)
  deleteNotice(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.deleteNotice(id, user);
  }

  @Post('notices/:id/submit')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: multer.memoryStorage(),
      limits: { fileSize: 55 * 1024 * 1024 },
    }),
  )
  submitNotice(
    @Param('id') id: string,
    @Body() dto: SubmitClassNoticeDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.submitNotice(id, dto, file, user);
  }
}
