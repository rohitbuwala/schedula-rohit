import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { UserRole } from '../users/user-role.enum';
import { NotificationService } from './notification.service';

type AuthenticatedRequest = Request & {
  user: AuthenticatedUser;
};

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  @Get('notifications/my')
  @Roles(UserRole.PATIENT)
  getMyNotifications(@Req() request: AuthenticatedRequest) {
    return this.notificationService.getPatientNotifications(request.user.id);
  }

  @Patch('notifications/:id/read')
  @Roles(UserRole.PATIENT)
  markNotificationAsRead(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.notificationService.markNotificationAsRead(request.user.id, id);
  }

  @Patch('notifications/read-all')
  @Roles(UserRole.PATIENT)
  markAllNotificationsAsRead(@Req() request: AuthenticatedRequest) {
    return this.notificationService.markAllNotificationsAsRead(request.user.id);
  }

  @Delete('notifications/:id')
  @HttpCode(204)
  @Roles(UserRole.PATIENT)
  deleteNotification(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.notificationService.deleteNotification(request.user.id, id);
  }
}
