import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/index.js';
import type { Env } from '../config/env.js';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: ConfigService<Env, true>) {
    super({
      adapter: new PrismaPg({
        connectionString: config.get('DATABASE_URL'),
        // Talk to the database in UTC. The driver drops the offset from timestamps, so with the
        // server's local time zone (Addis Ababa) every stored time was 3 hours early.
        options: '-c TimeZone=UTC',
      }),
    });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
