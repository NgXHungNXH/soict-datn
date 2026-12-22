import {
  Body,
  Controller,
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
import { ReportsService, ReviewReportDto, SubmitReportDto } from './reports.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Weekly Reports (UC-07)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('classes/:classId/reports')
  listByClass(@Param('classId') classId: string, @CurrentUser() user: AuthUser) {
    return this.reportsService.listByClass(classId, user);
  }

  @Get('projects/:projectId/reports')
  listByProject(@Param('projectId') projectId: string, @CurrentUser() user: AuthUser) {
    return this.reportsService.listByProject(projectId, user);
  }

  @Post('projects/:projectId/reports')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: multer.memoryStorage(),
      limits: { fileSize: 55 * 1024 * 1024 },
    }),
  )
  submit(
    @Param('projectId') projectId: string,
    @Body() dto: SubmitReportDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reportsService.submit(projectId, dto, file, user);
  }

  @Patch('reports/:id/review')
  review(
    @Param('id') id: string,
    @Body() dto: ReviewReportDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reportsService.review(id, dto, user);
  }
}
