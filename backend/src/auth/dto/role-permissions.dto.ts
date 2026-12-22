import { ApiProperty } from '@nestjs/swagger';
import { ArrayUnique, IsArray, IsIn } from 'class-validator';
import type { StaffPermission } from '../../../generated/prisma/index.js';
import { PERMISSIONS } from '../permissions.js';

const MESSAGE = 'Choose permissions from the list';

const permissionList = () => (target: object, key: string) => {
  ApiProperty({ enum: PERMISSIONS, isArray: true })(target, key);
  IsArray({ message: MESSAGE })(target, key);
  ArrayUnique({ message: MESSAGE })(target, key);
  IsIn(PERMISSIONS, { each: true, message: MESSAGE })(target, key);
};

/** The full set of permissions for each role that can be changed. */
export class UpdateRolePermissionsDto {
  @permissionList()
  TEAM_LEAD: StaffPermission[];

  @permissionList()
  CASE_OFFICER: StaffPermission[];

  @permissionList()
  AUDITOR: StaffPermission[];

  @permissionList()
  SENIOR_MANAGER: StaffPermission[];

  @permissionList()
  LAWYER: StaffPermission[];
}
