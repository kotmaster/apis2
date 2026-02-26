const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const logger = require('../utils/logger');

let io;

const initSocket = (server) => {
  io = new Server(server, {
    cors: {
      origin: process.env.CLIENT_URL || '*',
      methods: ['GET', 'POST'],
    },
  });

  // JWT Authentication middleware for Socket.io
  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) return next(new Error('Authentication error: No token provided'));

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.user = decoded;
      next();
    } catch (err) {
      next(new Error('Authentication error: Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    logger.info(`Socket connected: ${socket.id} | User: ${socket.user?.id}`);

    // Join user-specific room
    socket.join(`user:${socket.user.id}`);

    // Admins/agents join a shared room for all ticket events
    if (['admin', 'agent'].includes(socket.user.role)) {
      socket.join('staff');
    }

    socket.on('join:ticket', (ticketId) => {
      socket.join(`ticket:${ticketId}`);
      logger.info(`Socket ${socket.id} joined ticket room: ${ticketId}`);
    });

    socket.on('leave:ticket', (ticketId) => {
      socket.leave(`ticket:${ticketId}`);
    });

    socket.on('disconnect', () => {
      logger.info(`Socket disconnected: ${socket.id}`);
    });
  });

  logger.info('Socket.io initialized');
  return io;
};

const getIO = () => {
  if (!io) throw new Error('Socket.io not initialized');
  return io;
};

const emitTicketUpdate = (ticketId, event, data) => {
  if (!io) return;
  io.to(`ticket:${ticketId}`).emit(event, data);
  io.to('staff').emit(event, data);
};

const emitToUser = (userId, event, data) => {
  if (!io) return;
  io.to(`user:${userId}`).emit(event, data);
};

module.exports = { initSocket, getIO, emitTicketUpdate, emitToUser };
