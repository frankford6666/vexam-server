import express from 'express';
import prisma from '../lib/prisma.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { uploadAvatar } from '../middleware/upload.js';
import { updateUserSchema, validate } from '../middleware/validation.js';

const router = express.Router();

// Helper function to parse JSON fields from SQLite
const parseGameJsonFields = (game) => {
  if (!game) return game;
  return {
    ...game,
    genres: typeof game.genres === 'string' ? JSON.parse(game.genres || '[]') : (game.genres || []),
    tags: typeof game.tags === 'string' ? JSON.parse(game.tags || '[]') : (game.tags || []),
  };
};

// Update current user profile (PATCH /users/profile)
router.patch('/profile', authenticate, uploadAvatar.single('avatar'), async (req, res, next) => {
  try {
    const { displayName, bio } = req.body;
    
    const updateData = {};
    if (displayName) updateData.displayName = displayName;
    if (bio !== undefined) updateData.bio = bio;
    
    if (req.file) {
      updateData.avatarUrl = `/uploads/avatars/${req.file.filename}`;
    }

    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: updateData,
      select: {
        id: true,
        username: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        bannerUrl: true,
        bio: true,
        level: true,
        xp: true,
        role: true,
        profileVisibility: true,
        status: true,
        createdAt: true,
      },
    });

    res.json({ user });
  } catch (error) {
    next(error);
  }
});

// Get user by ID
router.get('/:id', optionalAuth, async (req, res, next) => {
  try {
    const { id } = req.params;

    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        username: true,
        displayName: true,
        avatarUrl: true,
        bannerUrl: true,
        bio: true,
        level: true,
        xp: true,
        role: true,
        profileVisibility: true,
        status: true,
        lastOnline: true,
        createdAt: true,
        _count: {
          select: {
            library: true,
            reviews: true,
          },
        },
      },
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Check visibility
    if (user.profileVisibility === 'PRIVATE' && req.user?.id !== id) {
      return res.json({
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        profileVisibility: user.profileVisibility,
      });
    }

    if (user.profileVisibility === 'FRIENDS' && req.user?.id !== id) {
      // Check if they're friends
      const friendship = await prisma.friend.findFirst({
        where: {
          OR: [
            { userId: req.user?.id, friendId: id, status: 'ACCEPTED' },
            { userId: id, friendId: req.user?.id, status: 'ACCEPTED' },
          ],
        },
      });

      if (!friendship) {
        return res.json({
          id: user.id,
          username: user.username,
          displayName: user.displayName,
          avatarUrl: user.avatarUrl,
          profileVisibility: user.profileVisibility,
        });
      }
    }

    res.json(user);
  } catch (error) {
    next(error);
  }
});

// Update user
router.put('/:id', authenticate, validate(updateUserSchema), async (req, res, next) => {
  try {
    const { id } = req.params;

    if (req.user.id !== id && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Not authorized' });
    }

    const user = await prisma.user.update({
      where: { id },
      data: req.body,
      select: {
        id: true,
        username: true,
        displayName: true,
        avatarUrl: true,
        bannerUrl: true,
        bio: true,
        level: true,
        xp: true,
        role: true,
        profileVisibility: true,
        status: true,
        createdAt: true,
      },
    });

    res.json(user);
  } catch (error) {
    next(error);
  }
});

// Upload avatar
router.post('/:id/avatar', authenticate, uploadAvatar.single('avatar'), async (req, res, next) => {
  try {
    const { id } = req.params;

    if (req.user.id !== id && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Not authorized' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const avatarUrl = `/uploads/avatars/${req.file.filename}`;

    const user = await prisma.user.update({
      where: { id },
      data: { avatarUrl },
      select: {
        id: true,
        username: true,
        avatarUrl: true,
      },
    });

    res.json(user);
  } catch (error) {
    next(error);
  }
});

// Upload banner
router.post('/:id/banner', authenticate, uploadAvatar.single('banner'), async (req, res, next) => {
  try {
    const { id } = req.params;

    if (req.user.id !== id && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Not authorized' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const bannerUrl = `/uploads/avatars/${req.file.filename}`;

    const user = await prisma.user.update({
      where: { id },
      data: { bannerUrl },
      select: {
        id: true,
        username: true,
        bannerUrl: true,
      },
    });

    res.json(user);
  } catch (error) {
    next(error);
  }
});

// Get user's library
router.get('/:id/library', optionalAuth, async (req, res, next) => {
  try {
    const { id } = req.params;

    // Check if user can view library
    const targetUser = await prisma.user.findUnique({
      where: { id },
      select: { profileVisibility: true },
    });

    if (!targetUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (targetUser.profileVisibility !== 'PUBLIC' && req.user?.id !== id) {
      return res.status(403).json({ error: 'Library is private' });
    }

    const library = await prisma.library.findMany({
      where: { userId: id },
      include: {
        game: {
          select: {
            id: true,
            title: true,
            coverImage: true,
            genres: true,
          },
        },
      },
      orderBy: { lastPlayed: 'desc' },
    });

    // Parse JSON fields in game objects
    const result = library.map(entry => ({
      ...entry,
      game: parseGameJsonFields(entry.game),
    }));

    res.json(result);
  } catch (error) {
    next(error);
  }
});

// Get user's achievements
router.get('/:id/achievements', optionalAuth, async (req, res, next) => {
  try {
    const { id } = req.params;

    const achievements = await prisma.userAchievement.findMany({
      where: { userId: id },
      include: {
        achievement: {
          include: {
            game: {
              select: {
                id: true,
                title: true,
                coverImage: true,
              },
            },
          },
        },
      },
      orderBy: { unlockedAt: 'desc' },
    });

    res.json(achievements);
  } catch (error) {
    next(error);
  }
});

// Get user's reviews
router.get('/:id/reviews', async (req, res, next) => {
  try {
    const { id } = req.params;

    const reviews = await prisma.review.findMany({
      where: { userId: id },
      include: {
        game: {
          select: {
            id: true,
            title: true,
            coverImage: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json(reviews);
  } catch (error) {
    next(error);
  }
});

// Search users
router.get('/', async (req, res, next) => {
  try {
    const { q, limit = 20 } = req.query;

    if (!q) {
      return res.status(400).json({ error: 'Search query required' });
    }

    const users = await prisma.user.findMany({
      where: {
        OR: [
          { username: { contains: q, mode: 'insensitive' } },
          { displayName: { contains: q, mode: 'insensitive' } },
        ],
      },
      select: {
        id: true,
        username: true,
        displayName: true,
        avatarUrl: true,
        level: true,
        status: true,
      },
      take: parseInt(limit),
    });

    res.json(users);
  } catch (error) {
    next(error);
  }
});

export default router;
