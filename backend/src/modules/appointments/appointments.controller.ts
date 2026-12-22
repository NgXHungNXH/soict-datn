import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  AppointmentsService,
  CreateAppointmentDto,
  RescheduleAppointmentDto,
  RespondRescheduleDto,
  UpdateAppointmentDto,
} from './appointments.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Appointments (UC-04)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query('projectId') projectId?: string,
    @Query('classId') classId?: string,
  ) {
    return this.appointmentsService.list(user, projectId, classId);
  }

  @Post()
  create(@Body() dto: CreateAppointmentDto, @CurrentUser() user: AuthUser) {
    return this.appointmentsService.create(dto, user);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateAppointmentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.appointmentsService.update(id, dto, user);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.appointmentsService.remove(id, user);
  }

  @Patch(':id/confirm')
  confirm(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.appointmentsService.confirm(id, user);
  }

  @Patch(':id/reschedule')
  reschedule(
    @Param('id') id: string,
    @Body() dto: RescheduleAppointmentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.appointmentsService.reschedule(id, dto, user);
  }

  @Patch(':id/respond-reschedule')
  respondReschedule(
    @Param('id') id: string,
    @Body() dto: RespondRescheduleDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.appointmentsService.respondReschedule(id, dto, user);
  }
}
