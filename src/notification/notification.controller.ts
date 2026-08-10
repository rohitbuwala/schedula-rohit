import { Controller, Get, Req, UseGuards } from '@nestjs/common';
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
}
