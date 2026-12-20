import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { RolePermissionsController } from './role-permissions.controller.js';
import { RolePermissionsService } from './role-permissions.service.js';
import { SessionGuard } from './session.guard.js';

@Module({
  controllers: [AuthController, RolePermissionsController],
  providers: [AuthService, SessionGuard, RolePermissionsService],
  exports: [AuthService, SessionGuard, RolePermissionsService],
})
export class AuthModule {}
