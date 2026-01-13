import express from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { messageSchema, validate } from '../middleware/validation.js';

const router = express.Router();

// Get friends list
router.get('/', authenticate, async (req, res, next) => {
  try {
    const friends = await prisma.friend.findMany({
      where: {
        OR: [
          { userId: req.user.id, status: 'ACCEPTED' },
          { friendId: req.user.id, status: 'ACCEPTED' },
        ],
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
            level: true,
            status: true,
            lastOnline: true,
          },
        },
        friend: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
            level: true,
            status: true,
            lastOnline: true,
          },
        },
      },
    });

    // Format response to show friend's info
    const formattedFriends = friends.map(f => {
      const friendData = f.userId === req.user.id ? f.friend : f.user;
      return {
        friendshipId: f.id,
        ...friendData,
        friendsSince: f.acceptedAt,
      };
    });

    res.json(formattedFriends);
  } catch (error) {
    next(error);
  }
});

// Get pending friend requests
router.get('/requests', authenticate, async (req, res, next) => {
  try {
    const incoming = await prisma.friend.findMany({
      where: {
        friendId: req.user.id,
        status: 'PENDING',
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
            level: true,
          },
        },
      },
    });

    const outgoing = await prisma.friend.findMany({
      where: {
        userId: req.user.id,
        status: 'PENDING',
      },
      include: {
        friend: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
            level: true,
          },
        },
      },
    });

    res.json({
      incoming: incoming.map(r => ({
        requestId: r.id,
        ...r.user,
        sentAt: r.createdAt,
      })),
      outgoing: outgoing.map(r => ({
        requestId: r.id,
        ...r.friend,
        sentAt: r.createdAt,
      })),
    });
  } catch (error) {
    next(error);
  }
});

// Send friend request
router.post('/request', authenticate, async (req, res, next) => {
  try {
    const { userId, username } = req.body;

    let targetId = userId;

    // Find by username if no userId provided
    if (!targetId && username) {
      const user = await prisma.user.findUnique({
        where: { username },
        select: { id: true },
      });
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }
      targetId = user.id;
    }

    if (!targetId) {
      return res.status(400).json({ error: 'User ID or username required' });
    }

    if (targetId === req.user.id) {
      return res.status(400).json({ error: 'Cannot add yourself as friend' });
    }

    // Check if request already exists
    const existing = await prisma.friend.findFirst({
      where: {
        OR: [
          { userId: req.user.id, friendId: targetId },
          { userId: targetId, friendId: req.user.id },
        ],
      },
    });

    if (existing) {
      if (existing.status === 'ACCEPTED') {
        return res.status(409).json({ error: 'Already friends' });
      }
      if (existing.status === 'PENDING') {
        return res.status(409).json({ error: 'Friend request already pending' });
      }
      if (existing.status === 'BLOCKED') {
        return res.status(403).json({ error: 'Cannot send request' });
      }
    }

    const request = await prisma.friend.create({
      data: {
        userId: req.user.id,
        friendId: targetId,
        status: 'PENDING',
      },
      include: {
        friend: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
          },
        },
      },
    });

    res.status(201).json({
      requestId: request.id,
      ...request.friend,
      sentAt: request.createdAt,
    });
  } catch (error) {
    next(error);
  }
});

// Accept friend request
router.put('/accept/:requestId', authenticate, async (req, res, next) => {
  try {
    const { requestId } = req.params;

    const request = await prisma.friend.findUnique({
      where: { id: requestId },
    });

    if (!request) {
      return res.status(404).json({ error: 'Friend request not found' });
    }

    if (request.friendId !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    if (request.status !== 'PENDING') {
      return res.status(400).json({ error: 'Request already processed' });
    }

    const updated = await prisma.friend.update({
      where: { id: requestId },
      data: {
        status: 'ACCEPTED',
        acceptedAt: new Date(),
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
          },
        },
      },
    });

    res.json({
      friendshipId: updated.id,
      ...updated.user,
      friendsSince: updated.acceptedAt,
    });
  } catch (error) {
    next(error);
  }
});

// Reject/cancel friend request
router.delete('/request/:requestId', authenticate, async (req, res, next) => {
  try {
    const { requestId } = req.params;

    const request = await prisma.friend.findUnique({
      where: { id: requestId },
    });

    if (!request) {
      return res.status(404).json({ error: 'Friend request not found' });
    }

    // Can only delete if you're the sender or receiver
    if (request.userId !== req.user.id && request.friendId !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    await prisma.friend.delete({
      where: { id: requestId },
    });

    res.json({ message: 'Friend request removed' });
  } catch (error) {
    next(error);
  }
});

// Remove friend
router.delete('/:friendId', authenticate, async (req, res, next) => {
  try {
    const { friendId } = req.params;

    const friendship = await prisma.friend.findFirst({
      where: {
        OR: [
          { userId: req.user.id, friendId: friendId },
          { userId: friendId, friendId: req.user.id },
        ],
        status: 'ACCEPTED',
      },
    });

    if (!friendship) {
      return res.status(404).json({ error: 'Friend not found' });
    }

    await prisma.friend.delete({
      where: { id: friendship.id },
    });

    res.json({ message: 'Friend removed' });
  } catch (error) {
    next(error);
  }
});

// Block user
router.post('/block/:userId', authenticate, async (req, res, next) => {
  try {
    const { userId } = req.params;

    if (userId === req.user.id) {
      return res.status(400).json({ error: 'Cannot block yourself' });
    }

    // Remove existing friendship if any
    await prisma.friend.deleteMany({
      where: {
        OR: [
          { userId: req.user.id, friendId: userId },
          { userId: userId, friendId: req.user.id },
        ],
      },
    });

    // Create block entry
    await prisma.friend.create({
      data: {
        userId: req.user.id,
        friendId: userId,
        status: 'BLOCKED',
      },
    });

    res.json({ message: 'User blocked' });
  } catch (error) {
    next(error);
  }
});

// Unblock user
router.delete('/block/:userId', authenticate, async (req, res, next) => {
  try {
    const { userId } = req.params;

    await prisma.friend.deleteMany({
      where: {
        userId: req.user.id,
        friendId: userId,
        status: 'BLOCKED',
      },
    });

    res.json({ message: 'User unblocked' });
  } catch (error) {
    next(error);
  }
});

// Get messages with a friend
router.get('/messages/:friendId', authenticate, async (req, res, next) => {
  try {
    const { friendId } = req.params;
    const { limit = 50, before } = req.query;

    const where = {
      OR: [
        { senderId: req.user.id, receiverId: friendId },
        { senderId: friendId, receiverId: req.user.id },
      ],
    };

    if (before) {
      where.createdAt = { lt: new Date(before) };
    }

    const messages = await prisma.message.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: parseInt(limit),
      include: {
        sender: {
          select: {
            id: true,
            displayName: true,
            avatarUrl: true,
          },
        },
      },
    });

    // Mark messages as read
    await prisma.message.updateMany({
      where: {
        senderId: friendId,
        receiverId: req.user.id,
        read: false,
      },
      data: { read: true },
    });

    res.json(messages.reverse());
  } catch (error) {
    next(error);
  }
});

// Send message
router.post('/messages/:friendId', authenticate, validate(messageSchema), async (req, res, next) => {
  try {
    const { friendId } = req.params;
    const { content } = req.body;

    // Check if they're friends
    const friendship = await prisma.friend.findFirst({
      where: {
        OR: [
          { userId: req.user.id, friendId: friendId, status: 'ACCEPTED' },
          { userId: friendId, friendId: req.user.id, status: 'ACCEPTED' },
        ],
      },
    });

    if (!friendship) {
      return res.status(403).json({ error: 'Can only message friends' });
    }

    const message = await prisma.message.create({
      data: {
        senderId: req.user.id,
        receiverId: friendId,
        content,
      },
      include: {
        sender: {
          select: {
            id: true,
            displayName: true,
            avatarUrl: true,
          },
        },
      },
    });

    res.status(201).json(message);
  } catch (error) {
    next(error);
  }
});

// Get unread message count
router.get('/messages/unread/count', authenticate, async (req, res, next) => {
  try {
    const count = await prisma.message.count({
      where: {
        receiverId: req.user.id,
        read: false,
      },
    });

    res.json({ count });
  } catch (error) {
    next(error);
  }
});

export default router;
