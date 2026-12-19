import { Controller, Get, Header } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/auth.decorators.js';
import { CategoriesService, type PublicCategory } from './categories.service.js';

@ApiTags('Public portal')
@Public()
@Controller('public/categories')
export class PublicCategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @Header('Cache-Control', 'public, max-age=300')
  @ApiOperation({ summary: 'Active complaint categories and subcategories, in display order' })
  list(): Promise<PublicCategory[]> {
    return this.categories.listPublic();
  }
}
