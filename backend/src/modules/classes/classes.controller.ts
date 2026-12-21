import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SystemRole } from '@prisma/client';
import { ClassesService, CreateClassDto, CreateCourseDto, UpdateClassDto } from './classes.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Courses & Classes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class ClassesController {
  constructor(private readonly classesService: ClassesService) {}

  @Get('courses')
  getCourses() {
    return this.classesService.getCourses();
  }

  @Post('courses')
  @Roles(SystemRole.ADMIN)
  createCourse(@Body() dto: CreateCourseDto, @CurrentUser() user: AuthUser) {
    return this.classesService.createCourse(dto, user.id);
  }

  @Get('classes')
  getClasses(
    @CurrentUser() user: AuthUser,
    @Query('semester') semester?: string,
    @Query('courseCode') courseCode?: string,
  ) {
    return this.classesService.getClasses(user, { semester, courseCode });
  }

  @Post('classes')
  @Roles(SystemRole.ADMIN, SystemRole.ADVISOR)
  createClass(@Body() dto: CreateClassDto, @CurrentUser() user: AuthUser) {
    return this.classesService.createClass(dto, user);
  }

  @Patch('classes/:id')
  @Roles(SystemRole.ADMIN)
  updateClass(@Param('id') id: string, @Body() dto: UpdateClassDto, @CurrentUser() user: AuthUser) {
    return this.classesService.updateClass(id, dto, user.id);
  }

  @Delete('classes/:id')
  @Roles(SystemRole.ADMIN, SystemRole.ADVISOR)
  deleteClass(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.classesService.deleteClass(id, user);
  }
}
