import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('API (e2e)', () => {
  const prisma = {
    $queryRaw: vi.fn<() => Promise<unknown>>(),
    $disconnect: vi.fn<() => Promise<void>>(),
  };
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health/live answers with security headers and a request id', async () => {
    const res = await request(app.getHttpServer()).get('/api/health/live').expect(200);
    expect(res.body.status).toBe('alive');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('GET /api/health reports the database state', async () => {
    prisma.$queryRaw.mockResolvedValueOnce([{ ok: 1 }]);
    await request(app.getHttpServer()).get('/api/health').expect(200);

    prisma.$queryRaw.mockRejectedValueOnce(new Error('down'));
    const res = await request(app.getHttpServer()).get('/api/health').expect(503);
    expect(res.body.database).toBe('unavailable');
  });

  it('keeps the request id sent by the caller', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/health/live')
      .set('X-Request-Id', 'abc-123')
      .expect(200);
    expect(res.headers['x-request-id']).toBe('abc-123');
  });

  it('closes staff routes to callers without a session, before touching the database', async () => {
    const res = await request(app.getHttpServer()).get('/api/staff/complaints').expect(401);
    expect(res.body.code).toBe('UNAUTHENTICATED');
    await request(app.getHttpServer()).post('/api/staff/users').send({}).expect(401);
  });

  it('returns 404 for unknown routes', async () => {
    await request(app.getHttpServer()).get('/api/nothing-here').expect(404);
  });

  it('serves the API docs outside production', async () => {
    await request(app.getHttpServer()).get('/api/docs').expect(200);
  });
});
