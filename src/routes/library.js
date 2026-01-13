import express from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

// Helper function to parse JSON fields from SQLite
const parseGameJsonFields = (game) => {
  if (!game) return game;
  return {
    ...game,
    genres: typeof game.genres === 'string' ? JSON.parse(game.genres || '[]') : (game.genres || []),
    tags: typeof game.tags === 'string' ? JSON.parse(game.tags || '[]') : (game.tags || []),
    screenshots: typeof game.screenshots === 'string' ? JSON.parse(game.screenshots || '[]') : (game.screenshots || []),
  };
};

// Get user's library
router.get('/', authenticate, async (req, res, next) => {
  try {
    const { sort = 'lastPlayed', order = 'desc', installed } = req.query;

    const where = { userId: req.user.id };
    
    if (installed === 'true') {
      where.installed = true;
    } else if (installed === 'false') {
      where.installed = false;
    }

    const orderBy = {};
    const validSortFields = ['lastPlayed', 'playTimeMinutes', 'purchasedAt'];
    if (validSortFields.includes(sort)) {
      orderBy[sort] = order === 'asc' ? 'asc' : 'desc';
    } else {
      orderBy.lastPlayed = 'desc';
    }

    const library = await prisma.library.findMany({
      where,
      include: {
        game: {
          select: {
            id: true,
            title: true,
            coverImage: true,
            bannerImage: true,
            genres: true,
            tags: true,
            fileSize: true,
            version: true,
          },
        },
      },
      orderBy,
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

// Add game to library (purchase/get free game)
router.post('/add', authenticate, async (req, res, next) => {
  try {
    const { gameId } = req.body;

    // Check if game exists and is approved
    const game = await prisma.game.findUnique({
      where: { id: gameId },
    });

    if (!game) {
      return res.status(404).json({ error: 'Game not found' });
    }

    if (game.status !== 'APPROVED') {
      return res.status(400).json({ error: 'Game is not available' });
    }

    // Check if already owned
    const existing = await prisma.library.findUnique({
      where: {
        userId_gameId: {
          userId: req.user.id,
          gameId,
        },
      },
    });

    if (existing) {
      return res.status(409).json({ error: 'Game already in library' });
    }

    // For paid games, create transaction (simplified - in production would integrate payment)
    if (game.price > 0) {
      await prisma.transaction.create({
        data: {
          userId: req.user.id,
          gameId,
          amount: game.price,
          currency: game.currency,
          status: 'COMPLETED',
          paymentMethod: 'demo',
        },
      });
    }

    // Add to library
    const libraryEntry = await prisma.library.create({
      data: {
        userId: req.user.id,
        gameId,
      },
      include: {
        game: {
          select: {
            id: true,
            title: true,
            coverImage: true,
          },
        },
      },
    });

    // Update game download count
    await prisma.game.update({
      where: { id: gameId },
      data: { downloadsCount: { increment: 1 } },
    });

    // Add XP to user
    await prisma.user.update({
      where: { id: req.user.id },
      data: { xp: { increment: game.price > 0 ? 100 : 25 } },
    });

    res.status(201).json(libraryEntry);
  } catch (error) {
    next(error);
  }
});

// Update library entry (installed status, play time)
router.put('/:gameId', authenticate, async (req, res, next) => {
  try {
    const { gameId } = req.params;
    const { installed, playTimeMinutes, lastPlayed, favorite } = req.body;

    const libraryEntry = await prisma.library.findUnique({
      where: {
        userId_gameId: {
          userId: req.user.id,
          gameId,
        },
      },
    });

    if (!libraryEntry) {
      return res.status(404).json({ error: 'Game not in library' });
    }

    const updateData = {};
    if (typeof installed === 'boolean') updateData.installed = installed;
    if (typeof playTimeMinutes === 'number') updateData.playTimeMinutes = playTimeMinutes;
    if (lastPlayed) updateData.lastPlayed = new Date(lastPlayed);
    if (typeof favorite === 'boolean') updateData.favorite = favorite;

    const updated = await prisma.library.update({
      where: {
        userId_gameId: {
          userId: req.user.id,
          gameId,
        },
      },
      data: updateData,
      include: {
        game: {
          select: {
            id: true,
            title: true,
            coverImage: true,
          },
        },
      },
    });

    res.json(updated);
  } catch (error) {
    next(error);
  }
});

// Update play time (increment)
router.post('/:gameId/playtime', authenticate, async (req, res, next) => {
  try {
    const { gameId } = req.params;
    const { minutes } = req.body;

    if (!minutes || minutes < 0) {
      return res.status(400).json({ error: 'Invalid minutes' });
    }

    const updated = await prisma.library.update({
      where: {
        userId_gameId: {
          userId: req.user.id,
          gameId,
        },
      },
      data: {
        playTimeMinutes: { increment: minutes },
        lastPlayed: new Date(),
      },
    });

    // Add XP for playing (1 XP per 5 minutes)
    if (minutes >= 5) {
      await prisma.user.update({
        where: { id: req.user.id },
        data: { xp: { increment: Math.floor(minutes / 5) } },
      });
    }

    res.json(updated);
  } catch (error) {
    next(error);
  }
});

// Remove game from library (for free games only)
router.delete('/:gameId', authenticate, async (req, res, next) => {
  try {
    const { gameId } = req.params;

    const libraryEntry = await prisma.library.findUnique({
      where: {
        userId_gameId: {
          userId: req.user.id,
          gameId,
        },
      },
      include: {
        game: true,
      },
    });

    if (!libraryEntry) {
      return res.status(404).json({ error: 'Game not in library' });
    }

    // Only allow removing free games
    if (libraryEntry.game.price > 0) {
      return res.status(400).json({ error: 'Cannot remove purchased games' });
    }

    await prisma.library.delete({
      where: {
        userId_gameId: {
          userId: req.user.id,
          gameId,
        },
      },
    });

    res.json({ message: 'Game removed from library' });
  } catch (error) {
    next(error);
  }
});

// Get library stats
router.get('/stats', authenticate, async (req, res, next) => {
  try {
    const library = await prisma.library.findMany({
      where: { userId: req.user.id },
      include: {
        game: {
          select: {
            price: true,
            fileSize: true,
          },
        },
      },
    });

    const stats = {
      totalGames: library.length,
      installedGames: library.filter(l => l.installed).length,
      totalPlayTime: library.reduce((sum, l) => sum + l.playTimeMinutes, 0),
      totalValue: library.reduce((sum, l) => sum + l.game.price, 0),
      totalSize: library.filter(l => l.installed).reduce((sum, l) => sum + (l.game.fileSize || 0), 0),
    };

    res.json(stats);
  } catch (error) {
    next(error);
  }
});

export default router;
