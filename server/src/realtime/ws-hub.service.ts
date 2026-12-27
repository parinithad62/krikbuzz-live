import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import type { IncomingMessage, Server } from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import { PrismaService } from '../prisma/prisma.service';
import { toBallMessage } from './messages';

const REPLAY_PAGE = 500;
const HEARTBEAT_MS = 30_000;

interface Client {
  socket: WebSocket;
  matchId: string;
  lastSeq: number; // highest ball seq this client has been sent
  replaying: boolean; // true while missed balls are being sent from the database
  queue: { seq: number; data: string }[]; // live balls that arrived during replay
  alive: boolean;
}

// The WebSocket hub at /ws?matchId=<id>&since=<seq>.
//
// Reconnect replay: a client sends the last seq it saw. We add it to the room
// first (so no live ball can be missed), then send every ball after `since`
// from the database in order. Live balls that arrive meanwhile are queued and
// sent afterwards, skipping any seq already sent. Result: every ball, in order,
// no gaps, no duplicates.
@Injectable()
export class WsHub implements OnModuleDestroy {
  private readonly logger = new Logger(WsHub.name);
  private wss?: WebSocketServer;
  private heartbeat?: NodeJS.Timeout;
  private readonly rooms = new Map<string, Set<Client>>();

  constructor(private readonly prisma: PrismaService) {}

  // Called from main.ts with Nest's HTTP server, so HTTP and WS share one port.
  attach(server: Server) {
    this.wss = new WebSocketServer({ server, path: '/ws' });
    this.wss.on('connection', (socket, req) => {
      this.onConnection(socket, req).catch((err) => {
        this.logger.error(`connection failed: ${err}`);
        socket.close(1011, 'server error');
      });
    });

    // Drop connections that stopped answering pings (e.g. phone lost network).
    this.heartbeat = setInterval(() => {
      for (const room of this.rooms.values()) {
        for (const client of room) {
          if (!client.alive) {
            client.socket.terminate();
            continue;
          }
          client.alive = false;
          client.socket.ping();
        }
      }
    }, HEARTBEAT_MS);
  }

  // On shutdown, drop every open socket. Otherwise the HTTP server waits for
  // these long-lived connections to end and Ctrl+C / restarts hang.
  onModuleDestroy() {
    if (this.heartbeat) clearInterval(this.heartbeat);
    for (const room of this.rooms.values()) {
      for (const client of room) client.socket.terminate();
    }
    this.rooms.clear();
    this.wss?.close();
  }

  connectionCount(matchId?: string): number {
    if (matchId) return this.rooms.get(matchId)?.size ?? 0;
    let total = 0;
    for (const room of this.rooms.values()) total += room.size;
    return total;
  }

  // Send a new ball to every fan of the match. JSON is built once, not per client.
  publishBall(matchId: string, message: { seq: number }) {
    const room = this.rooms.get(matchId);
    if (!room) return;
    const data = JSON.stringify(message);
    for (const client of room) {
      if (client.replaying) {
        client.queue.push({ seq: message.seq, data });
      } else if (message.seq > client.lastSeq) {
        this.send(client, data);
        client.lastSeq = message.seq;
      }
    }
  }

  // Messages that are not balls (commentary, chat, predictions...). No seq tracking.
  broadcast(matchId: string, message: object) {
    const room = this.rooms.get(matchId);
    if (!room) return;
    const data = JSON.stringify(message);
    for (const client of room) this.send(client, data);
  }

  private async onConnection(socket: WebSocket, req: IncomingMessage) {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const matchId = url.searchParams.get('matchId');
    const since = Number(url.searchParams.get('since') ?? 0);

    if (!matchId) return socket.close(1008, 'matchId is required');
    if (!Number.isInteger(since) || since < 0) {
      return socket.close(1008, 'since must be a non-negative integer');
    }
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
    });
    if (!match) return socket.close(1008, 'match not found');

    const client: Client = {
      socket,
      matchId,
      lastSeq: since,
      replaying: true,
      queue: [],
      alive: true,
    };
    this.join(client);
    socket.on('pong', () => (client.alive = true));
    socket.on('close', () => this.leave(client));
    socket.on('error', () => this.leave(client));

    // 1) Missed balls from the database, in pages, in seq order.
    let cursor = since;
    for (;;) {
      const page = await this.prisma.ball.findMany({
        where: { matchId, seq: { gt: cursor } },
        orderBy: { seq: 'asc' },
        take: REPLAY_PAGE,
      });
      for (const ball of page) {
        this.send(client, JSON.stringify(toBallMessage(ball)));
        client.lastSeq = ball.seq;
      }
      if (page.length < REPLAY_PAGE) break;
      cursor = page[page.length - 1].seq;
    }

    // 2) Live balls that arrived during the replay, skipping duplicates.
    for (const item of client.queue) {
      if (item.seq > client.lastSeq) {
        this.send(client, item.data);
        client.lastSeq = item.seq;
      }
    }
    client.queue = [];
    client.replaying = false;

    // 3) Tell the client it is up to date.
    this.send(
      client,
      JSON.stringify({ type: 'synced', matchId, seq: client.lastSeq }),
    );
  }

  private send(client: Client, data: string) {
    if (client.socket.readyState === WebSocket.OPEN) client.socket.send(data);
  }

  private join(client: Client) {
    const room = this.rooms.get(client.matchId) ?? new Set<Client>();
    room.add(client);
    this.rooms.set(client.matchId, room);
  }

  private leave(client: Client) {
    const room = this.rooms.get(client.matchId);
    room?.delete(client);
    if (room && room.size === 0) this.rooms.delete(client.matchId);
  }
}
