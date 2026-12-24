import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';

// Contract tests against the real database (needs server/.env).
describe('API contract (e2e)', () => {
  let app: INestApplication;
  const email = `fan-${Date.now()}@test.dev`;
  let fanToken = '';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();

    // Make sure the demo match row exists even though the simulator is off.
    await app.get(PrismaService).match.upsert({
      where: { id: 'demo' },
      update: {},
      create: { id: 'demo', title: 'Demo', teamA: 'A', teamB: 'B' },
    });
  });

  afterAll(async () => {
    await app.get(PrismaService).user.deleteMany({ where: { email } });
    await app.close();
  });

  it('GET /api/health returns { status: "ok" }', () => {
    return request(app.getHttpServer())
      .get('/api/health')
      .expect(200)
      .expect({ status: 'ok' });
  });

  it('signup returns a token and a fan user', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/signup')
      .send({ email, password: 'secret123', name: 'Test Fan' })
      .expect(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({
      email,
      name: 'Test Fan',
      role: 'fan',
    });
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('signup rejects a duplicate email', () => {
    return request(app.getHttpServer())
      .post('/api/auth/signup')
      .send({ email, password: 'secret123', name: 'Again' })
      .expect(409);
  });

  it('login works with the right password and fails with a wrong one', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password: 'secret123' })
      .expect(200);
    fanToken = res.body.token;
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password: 'wrong-password' })
      .expect(401);
  });

  it('GET /api/auth/me needs a valid Bearer token', async () => {
    await request(app.getHttpServer()).get('/api/auth/me').expect(401);
    const res = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${fanToken}`)
      .expect(200);
    expect(res.body.user.email).toBe(email);
  });

  it('a fan cannot call the admin-only simulate route', () => {
    return request(app.getHttpServer())
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanToken}`)
      .expect(403);
  });

  it('GET /api/matches lists the demo match', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/matches')
      .expect(200);
    expect(res.body.matches.map((m: { id: string }) => m.id)).toContain('demo');
  });

  it('GET /api/matches/demo/balls?since=0 returns balls in seq order', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/matches/demo/balls?since=0')
      .expect(200);
    const seqs = res.body.balls.map((b: { seq: number }) => b.seq);
    expect(seqs).toEqual([...seqs].sort((a, b) => a - b));
  });

  it('predictions: accepts one per over, rejects duplicates and bad buckets', async () => {
    const balls = await app.get(PrismaService).ball.findFirst({
      where: { matchId: 'demo' },
      orderBy: { seq: 'desc' },
    });
    const innings = (balls?.innings ?? 1) + 1; // next innings: no ball bowled yet
    const server = app.getHttpServer();
    const auth = { Authorization: `Bearer ${fanToken}` };

    await request(server)
      .post('/api/matches/demo/predictions')
      .set(auth)
      .send({ innings, over: 0, bucket: '6-10' })
      .expect(201);
    await request(server)
      .post('/api/matches/demo/predictions')
      .set(auth)
      .send({ innings, over: 0, bucket: '0-5' })
      .expect(409);
    await request(server)
      .post('/api/matches/demo/predictions')
      .set(auth)
      .send({ innings, over: 1, bucket: '7' })
      .expect(400);
    await request(server)
      .post('/api/matches/demo/predictions')
      .send({ innings, over: 1, bucket: '0-5' })
      .expect(401);
  });

  it('GET /api/matches/demo/leaderboard returns a list', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/matches/demo/leaderboard')
      .expect(200);
    expect(Array.isArray(res.body.leaderboard)).toBe(true);
  });

  it('chat: posts, blocks abuse with 422, rate limits with 429', async () => {
    const server = app.getHttpServer();
    const auth = { Authorization: `Bearer ${fanToken}` };
    await request(server)
      .post('/api/matches/demo/chat')
      .set(auth)
      .send({ text: 'What a game!' })
      .expect(201);
    await request(server)
      .post('/api/matches/demo/chat')
      .set(auth)
      .send({ text: 'you are an idiot' })
      .expect(422);
    // 2 used so far; 3 more allowed, then the 6th in 10 s is rejected.
    for (let i = 0; i < 3; i++) {
      await request(server)
        .post('/api/matches/demo/chat')
        .set(auth)
        .send({ text: `msg ${i}` });
    }
    await request(server)
      .post('/api/matches/demo/chat')
      .set(auth)
      .send({ text: 'one too many' })
      .expect(429);
  });

  it('ask: returns an answer string', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/matches/demo/ask')
      .send({ question: 'Who is the top scorer?' })
      .expect(200);
    expect(res.body.answer).toEqual(expect.any(String));
  });
});
