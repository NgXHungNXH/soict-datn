import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AnalyticsService } from './analytics.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Analytics & Contribution %')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('analytics/overview')
  getOverview(@CurrentUser() user: AuthUser) {
    return this.analyticsService.getOverview(user);
  }

  @Get('projects/:projectId/analytics')
  getProjectAnalytics(@Param('projectId') projectId: string, @CurrentUser() user: AuthUser) {
    return this.analyticsService.getProjectAnalytics(projectId, user);
  }
}
