import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ProjectCategory, ProjectType, SystemRole } from '@prisma/client';
import {
  AddMemberDto,
  CreateMilestoneDto,
  CreateProjectDto,
  ProjectsService,
  SaveProjectGradesDto,
  UpdateMemberRoleDto,
} from './projects.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Projects')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Get()
  findAll(
    @CurrentUser() user: AuthUser,
    @Query('classId') classId?: string,
    @Query('type') type?: ProjectType,
    @Query('category') category?: ProjectCategory,
    @Query('search') search?: string,
  ) {
    return this.projectsService.findAll(user, { classId, type, category, search });
  }

  @Get('my-grades')
  getMyGrades(@CurrentUser() user: AuthUser) {
    return this.projectsService.getMyGrades(user);
  }

  @Post()
  @Roles(SystemRole.ADMIN, SystemRole.ADVISOR)
  create(@Body() dto: CreateProjectDto, @CurrentUser() user: AuthUser) {
    return this.projectsService.create(dto, user);
  }

  @Get(':id')
  findById(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.projectsService.findById(id, user);
  }

  @Post(':id/members')
  addMember(@Param('id') id: string, @Body() dto: AddMemberDto, @CurrentUser() user: AuthUser) {
    return this.projectsService.addMember(id, dto, user);
  }

  @Patch(':id/members/:memberId')
  updateMemberRole(
    @Param('id') id: string,
    @Param('memberId') memberId: string,
    @Body() dto: UpdateMemberRoleDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.projectsService.updateMemberRole(id, memberId, dto, user);
  }

  @Delete(':id/members/:memberId')
  removeMember(
    @Param('id') id: string,
    @Param('memberId') memberId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.projectsService.removeMember(id, memberId, user);
  }

  @Get(':id/milestones')
  getMilestones(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.projectsService.getMilestones(id, user);
  }

  @Post(':id/milestones')
  createMilestone(
    @Param('id') id: string,
    @Body() dto: CreateMilestoneDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.projectsService.createMilestone(id, dto, user);
  }

  @Get(':id/grades')
  getGrades(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.projectsService.getGrades(id, user);
  }

  @Patch(':id/grades')
  @Roles(SystemRole.ADMIN, SystemRole.ADVISOR)
  saveGrades(
    @Param('id') id: string,
    @Body() dto: SaveProjectGradesDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.projectsService.saveGrades(id, dto, user);
  }

  @Get(':id/dossier')
  getDossier(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.projectsService.getDossier(id, user);
  }

  @Get(':id/dossier/export-word')
  async exportDossierWord(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ) {
    const { filename, html } = await this.projectsService.buildDossierWordHtml(id, user);
    res.setHeader('Content-Type', 'application/msword; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send('\uFEFF' + html);
  }
}
