import type { Server as HttpServer } from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';

const connections = new Map<string, Set<WebSocket>>();

export function attachWebSocketHub(server: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (socket, req) => {
    try {
      const url = new URL(req.url ?? '', 'http://localhost');
      const token = url.searchParams.get('token');
      if (!token) {
        socket.close(4001, 'Missing auth token');
        return;
      }
      const decoded = jwt.verify(token, env.JWT_SECRET) as { sub: string };
      const userId = decoded.sub;

      let set = connections.get(userId);
      if (!set) {
        set = new Set();
        connections.set(userId, set);
      }
      set.add(socket);

      socket.send(JSON.stringify({ type: 'connected', userId }));

      socket.on('close', () => {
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
