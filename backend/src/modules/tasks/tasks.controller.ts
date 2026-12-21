import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import * as multer from 'multer';
import {
  CreateChecklistDto,
  CreateCommentDto,
  CreateTaskDto,
  MoveTaskDto,
  TasksService,
  UpdateChecklistDto,
  UpdateTaskDto,
} from './tasks.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Tasks & Kanban (UC-11, UC-12)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Get('projects/:projectId/tasks')
  listByProject(@Param('projectId') projectId: string, @CurrentUser() user: AuthUser) {
    return this.tasksService.listByProject(projectId, user);
  }

  @Post('projects/:projectId/tasks')
  create(
    @Param('projectId') projectId: string,
    @Body() dto: CreateTaskDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tasksService.create(projectId, dto, user);
  }

  @Patch('tasks/:id')
  update(@Param('id') id: string, @Body() dto: UpdateTaskDto, @CurrentUser() user: AuthUser) {
    return this.tasksService.update(id, dto, user);
  }

  @Patch('tasks/:id/move')
  move(@Param('id') id: string, @Body() dto: MoveTaskDto, @CurrentUser() user: AuthUser) {
    return this.tasksService.move(id, dto, user);
  }

  @Delete('tasks/:id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.tasksService.remove(id, user);
  }

  @Post('tasks/:id/checklists')
  addChecklist(
    @Param('id') id: string,
    @Body() dto: CreateChecklistDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tasksService.addChecklist(id, dto, user);
  }

  @Patch('checklists/:checklistId')
  updateChecklist(
    @Param('checklistId') checklistId: string,
    @Body() dto: UpdateChecklistDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tasksService.updateChecklist(checklistId, dto, user);
  }

  @Delete('checklists/:checklistId')
  deleteChecklist(@Param('checklistId') checklistId: string, @CurrentUser() user: AuthUser) {
    return this.tasksService.deleteChecklist(checklistId, user);
  }

  @Post('tasks/:id/comments')
  addComment(
    @Param('id') id: string,
    @Body() dto: CreateCommentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tasksService.addComment(id, dto, user);
  }

  @Post('tasks/:id/attachments')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: multer.memoryStorage(),
      limits: { fileSize: 55 * 1024 * 1024 },
    }),
  )
  addAttachment(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tasksService.addAttachment(id, file, user);
  }
}
