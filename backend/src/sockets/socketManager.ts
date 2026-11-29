import { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { logger } from '../utils/logger';

let ioInstance: SocketIOServer | null = null;

export const initSocketIO = (server: HttpServer): SocketIOServer => {
  ioInstance = new SocketIOServer(server, {
    cors: {
      origin: env.corsOrigin.split(',').map((s) => s.trim()),
      credentials: true
    }
  });

  ioInstance.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token as string | undefined;
      if (token) {
        const decoded = jwt.verify(token, env.jwtSecret) as {
          sub: string;
          role?: string;
          organizationId?: string;
        };
        socket.data.userId = decoded.sub;
        socket.data.role = decoded.role;
        socket.data.organizationId = decoded.organizationId;
      }
      next();
    } catch {
      next();
    }
  });

  ioInstance.on('connection', (socket) => {
    if (socket.data.userId) {
      socket.join(`user:${socket.data.userId}`);
    }
    if (socket.data.role) {
      socket.join(`role:${socket.data.role}`);
    }
    if (socket.data.organizationId) {
      socket.join(`org:${socket.data.organizationId}`);
    }
    logger.info('Socket client connected', { socketId: socket.id, role: socket.data.role });
  });

  return ioInstance;
};

export const emitRealtimeEvent = (
  event: string,
  payload: unknown,
  rooms?: string[]
): void => {
  if (!ioInstance) return;
  if (rooms && rooms.length > 0) {
    rooms.forEach((room) => ioInstance!.to(room).emit(event, payload));
  } else {
    ioInstance.emit(event, payload);
  }
};
