import { createServer, Server } from 'http';
import { AddressInfo } from 'net';
import { WebSocket } from 'ws';
import { WsHub } from './ws-hub.service';

// A fake database with balls 1..5 already stored for match "demo".
function fakePrisma(stored: number[]) {
  const row = (seq: number) => ({
    id: seq,
    matchId: 'demo',
    seq,
    innings: 1,
    over: 0,
    ballInOver: 1,
    batter: 'A',
    bowler: 'B',
    runs: 1,
    extras: 0,
    extraType: null,
    isLegal: true,
    isWicket: false,
    wicketType: null,
    commentary: null,
    createdAt: new Date(),
  });
  return {
    match: {
      findUnique: async ({ where }: any) =>
        where.id === 'demo' ? { id: 'demo' } : null,
    },
    ball: {
      findMany: async ({ where, take }: any) => {
        // Small delay so live balls can arrive while the replay is running.
        await new Promise((r) => setTimeout(r, 20));
        return stored
          .filter((s) => s > where.seq.gt)
          .slice(0, take)
          .map(row);
      },
    },
  } as any;
}

describe('WsHub reconnect replay', () => {
  let server: Server;
  let hub: WsHub;
  let port: number;

  beforeEach(async () => {
    server = createServer();
    hub = new WsHub(fakePrisma([1, 2, 3, 4, 5]));
    hub.attach(server);
    await new Promise<void>((r) => server.listen(0, r));
    port = (server.address() as AddressInfo).port;
  });

  afterEach(async () => {
    hub.onModuleDestroy();
    await new Promise((r) => server.close(r));
  });

  it('sends missed balls in order, then live balls, with no gaps or duplicates', async () => {
    const seqs: number[] = [];
    const ws = new WebSocket(`ws://localhost:${port}/ws?matchId=demo&since=2`);
    const done = new Promise<void>((resolve) => {
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'ball') seqs.push(msg.seq);
        if (seqs.length === 5) resolve();
      });
    });
    await new Promise((r) => ws.on('open', r));

    // Live balls published during the replay: 5 is a duplicate of a stored ball.
    hub.publishBall('demo', { seq: 5, type: 'ball' } as any);
    hub.publishBall('demo', { seq: 6, type: 'ball' } as any);
    await new Promise((r) => setTimeout(r, 100));
    hub.publishBall('demo', { seq: 7, type: 'ball' } as any);

    await done;
    ws.close();
    expect(seqs).toEqual([3, 4, 5, 6, 7]);
  });

  it('rejects an unknown match', async () => {
    const ws = new WebSocket(`ws://localhost:${port}/ws?matchId=nope`);
    const code = await new Promise<number>((r) => ws.on('close', (c) => r(c)));
    expect(code).toBe(1008);
  });
});
