import { Controller, Delete, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthGuard } from '../auth/guards/auth.guard';
import { CsrfGuard } from '../auth/guards/csrf.guard';
import type { SafeUserDto } from '../users/dto/safe-user.dto';
import { ListNotificationsQueryDto } from './dto/notifications.dto';
import { NotificationsService } from './notifications.service';

@ApiTags('Notifications')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'List paginated in-app notifications for the authenticated user' })
  list(@CurrentUser() user: SafeUserDto, @Query() query: ListNotificationsQueryDto) {
    return this.notificationsService.list(user.id, query);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Get unread notification count for the authenticated user' })
  unreadCount(@CurrentUser() user: SafeUserDto) {
    return this.notificationsService.getUnreadCount(user.id);
  }

  @Patch('read-all')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Mark all unread notifications as read' })
  markAllRead(@CurrentUser() user: SafeUserDto) {
    return this.notificationsService.markAllRead(user.id);
  }

  @Patch(':notificationId/read')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Mark a single notification as read' })
  markRead(@CurrentUser() user: SafeUserDto, @Param('notificationId') notificationId: string) {
    return this.notificationsService.markRead(user.id, notificationId);
  }

  @Delete(':notificationId')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Delete a notification belonging to the authenticated user' })
  remove(@CurrentUser() user: SafeUserDto, @Param('notificationId') notificationId: string) {
    return this.notificationsService.remove(user.id, notificationId);
  }
}
