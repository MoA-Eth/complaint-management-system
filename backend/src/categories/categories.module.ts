import { Module } from '@nestjs/common';
import { CategoryAdminController } from './category-admin.controller.js';
import { CategoryAdminService } from './category-admin.service.js';
import { CategoriesService } from './categories.service.js';
import { PublicCategoriesController } from './public-categories.controller.js';

@Module({
  controllers: [PublicCategoriesController, CategoryAdminController],
  providers: [CategoriesService, CategoryAdminService],
  exports: [CategoriesService],
})
export class CategoriesModule {}
