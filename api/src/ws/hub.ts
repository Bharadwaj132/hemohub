import type { Server as HttpServer } from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';

const connections = new Map<string, Set<WebSocket>>();
const publicSockets = new Set<WebSocket>();

export function attachWebSocketHub(server: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (socket, req) => {
    try {
      const url = new URL(req.url ?? '', 'http://localhost');
      const token = url.searchParams.get('token');
      let userId: string | null = null;
      if (token) {
        const decoded = jwt.verify(token, env.JWT_SECRET) as { sub: string };
        userId = decoded.sub;
      }

      publicSockets.add(socket);

      if (userId) {
        let set = connections.get(userId);
        if (!set) {
          set = new Set();
          connections.set(userId, set);
        }
        set.add(socket);
        socket.send(JSON.stringify({ type: 'connected', userId }));
      } else {
        socket.send(JSON.stringify({ type: 'connected', public: true }));
      }

      socket.on('close', () => {
        publicSockets.delete(socket);
        if (!userId) return;
        const current = connections.get(userId);
        if (!current) return;
        current.delete(socket);
        if (current.size === 0) connections.delete(userId);
      });
    } catch {
      socket.close(4002, 'Invalid auth token');
    }
  });

  return wss;
}

export function pushToUser(userId: string, event: { type: string; payload: unknown }): void {
  const sockets = connections.get(userId);
  if (!sockets) return;
  const serialized = JSON.stringify(event);
  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(serialized);
    }
  }
}

/** Broadcasts non-PII public events (such as active request ticker invalidations) to all connected clients. */
export function broadcastPublicEvent(event: { type: string; payload: unknown }): void {
  if (publicSockets.size === 0) return;
  const serialized = JSON.stringify(event);
  for (const ws of publicSockets) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(serialized);
    }
  }
}
