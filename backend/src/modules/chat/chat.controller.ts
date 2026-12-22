import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import * as multer from 'multer';
import { ChatService, SendMessageDto } from './chat.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Chat')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('projects/:projectId/messages')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get()
  list(@Param('projectId') projectId: string, @CurrentUser() user: AuthUser) {
    return this.chatService.list(projectId, user);
  }

  @Post('read')
  markRead(@Param('projectId') projectId: string, @CurrentUser() user: AuthUser) {
    return this.chatService.markRead(projectId, user);
  }

  @Post()
  @ApiConsumes('multipart/form-data', 'application/json')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: multer.memoryStorage(),
      limits: { fileSize: 55 * 1024 * 1024 },
    }),
  )
  send(
    @Param('projectId') projectId: string,
    @Body() dto: SendMessageDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.chatService.send(projectId, dto, file, user);
  }
}
