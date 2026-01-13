import jwt from 'jsonwebtoken';

const connectedUsers = new Map();

export const setupSocket = (io) => {
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      
      if (!token) {
        return next(new Error('Authentication required'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = decoded.userId;
      next();
    } catch (error) {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`User connected: ${socket.userId}`);
    
    // Store user's socket
    connectedUsers.set(socket.userId, socket.id);
    
    // Broadcast online status to friends
    socket.broadcast.emit('user:online', { userId: socket.userId });

    // Join user's personal room for direct messages
    socket.join(`user:${socket.userId}`);

    // Handle private messages
    socket.on('message:send', async (data) => {
      const { receiverId, content } = data;
      
      // Emit to receiver if online
      const receiverSocketId = connectedUsers.get(receiverId);
      if (receiverSocketId) {
        io.to(receiverSocketId).emit('message:receive', {
          senderId: socket.userId,
          content,
          timestamp: new Date().toISOString(),
        });
      }
    });

    // Handle typing indicator
    socket.on('typing:start', ({ receiverId }) => {
      const receiverSocketId = connectedUsers.get(receiverId);
      if (receiverSocketId) {
        io.to(receiverSocketId).emit('typing:start', { userId: socket.userId });
      }
    });

    socket.on('typing:stop', ({ receiverId }) => {
      const receiverSocketId = connectedUsers.get(receiverId);
      if (receiverSocketId) {
        io.to(receiverSocketId).emit('typing:stop', { userId: socket.userId });
      }
    });

    // Handle game status updates
    socket.on('game:playing', ({ gameId, gameName }) => {
      socket.broadcast.emit('friend:playing', {
        userId: socket.userId,
        gameId,
        gameName,
      });
    });

    socket.on('game:stopped', () => {
      socket.broadcast.emit('friend:stopped', {
        userId: socket.userId,
      });
    });

    // Handle disconnect
    socket.on('disconnect', () => {
      console.log(`User disconnected: ${socket.userId}`);
      connectedUsers.delete(socket.userId);
      socket.broadcast.emit('user:offline', { userId: socket.userId });
    });
  });
};

export const getConnectedUsers = () => connectedUsers;
