import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service.js';

@ApiTags('Health')
@Controller('api/health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('live')
  @ApiOperation({ summary: 'Liveness probe: the process is running' })
  live() {
    return { status: 'alive', uptime: process.uptime(), timestamp: new Date().toISOString() };
  }

  @Get()
  @ApiOperation({ summary: 'Readiness probe: the database is reachable' })
  async health() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException({ status: 'unhealthy', database: 'unavailable' });
    }
    return {
      status: 'healthy',
      database: 'connected',
      environment: process.env.APP_ENV ?? 'dev',
      version: process.env.APP_VERSION ?? '0.1.0',
      commit: process.env.APP_COMMIT ?? 'dev',
      timestamp: new Date().toISOString(),
    };
  }
}
