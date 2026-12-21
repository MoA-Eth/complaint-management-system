import { Controller, Get, Header, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/auth.decorators.js';
import { CategoriesService, type PublicCategory } from './categories.service.js';

@ApiTags('Public portal')
@Public()
@Controller('public/categories')
export class PublicCategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @Header('Cache-Control', 'public, max-age=300')
  @ApiOperation({ summary: 'Active report types and subtypes for one kind of report, in order' })
  @ApiQuery({ name: 'kind', enum: ['COMPLAINT', 'TIP'], required: false })
  list(@Query('kind') kind?: string): Promise<PublicCategory[]> {
    // Anything but COMPLAINT gets the tip types, as before there were two kinds.
    return this.categories.listPublic(kind === 'COMPLAINT' ? 'COMPLAINT' : 'TIP');
  }
}
