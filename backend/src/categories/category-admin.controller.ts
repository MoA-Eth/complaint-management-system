import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentStaff, Roles, type StaffPrincipal } from '../auth/auth.decorators.js';
import { SESSION_COOKIE } from '../auth/session-token.js';
import { ReqMeta, type RequestMeta } from '../common/request-meta.js';
import { CategoryAdminService, type AdminCategory } from './category-admin.service.js';
import { CreateCategoryDto, UpdateCategoryDto } from './dto/category.dto.js';

@ApiTags('Settings: categories')
@ApiCookieAuth(SESSION_COOKIE)
@Roles('ADMIN')
@Controller('staff/categories')
export class CategoryAdminController {
  constructor(private readonly categories: CategoryAdminService) {}

  @Get()
  @ApiOperation({ summary: 'All categories, including inactive ones, with complaint counts' })
  list(): Promise<AdminCategory[]> {
    return this.categories.listAll();
  }

  @Post()
  @ApiOperation({ summary: 'Add a category or subcategory' })
  create(
    @Body() dto: CreateCategoryDto,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.categories.create(dto, actor, meta);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Rename, reorder, mark sensitive, or deactivate a category' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCategoryDto,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.categories.update(id, dto, actor, meta);
  }
}
