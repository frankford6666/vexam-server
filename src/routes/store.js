import express from 'express';
import prisma from '../lib/prisma.js';
import { optionalAuth } from '../middleware/auth.js';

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

// Get featured games
router.get('/featured', async (req, res, next) => {
  try {
    const featured = await prisma.game.findMany({
      where: { status: 'APPROVED' },
      orderBy: { downloadsCount: 'desc' },
      take: 5,
      select: {
        id: true,
        title: true,
        shortDesc: true,
        price: true,
        currency: true,
        coverImage: true,
        bannerImage: true,
        genres: true,
        ratingAvg: true,
      },
    });

    res.json(featured.map(parseGameJsonFields));
  } catch (error) {
    next(error);
  }
});

// Get recommended games for user
router.get('/recommended', optionalAuth, async (req, res, next) => {
  try {
    let recommended;

    if (req.user) {
      // Get user's library to exclude owned games
      const library = await prisma.library.findMany({
        where: { userId: req.user.id },
        select: { gameId: true },
      });

      const ownedGameIds = library.map(l => l.gameId);

      recommended = await prisma.game.findMany({
        where: {
          status: 'APPROVED',
          id: { notIn: ownedGameIds.length > 0 ? ownedGameIds : ['none'] },
        },
        orderBy: { ratingAvg: 'desc' },
        take: 10,
        select: {
          id: true,
          title: true,
          shortDesc: true,
          price: true,
          currency: true,
          coverImage: true,
          genres: true,
          tags: true,
          ratingAvg: true,
          ratingCount: true,
        },
      });
    }

    // Fallback to top rated games
    if (!recommended || recommended.length === 0) {
      recommended = await prisma.game.findMany({
        where: { status: 'APPROVED' },
        orderBy: { ratingAvg: 'desc' },
        take: 10,
        select: {
          id: true,
          title: true,
          shortDesc: true,
          price: true,
          currency: true,
          coverImage: true,
          genres: true,
          tags: true,
          ratingAvg: true,
          ratingCount: true,
        },
      });
    }

    res.json(recommended.map(parseGameJsonFields));
  } catch (error) {
    next(error);
  }
});

// Get new releases
router.get('/new-releases', async (req, res, next) => {
  try {
    const newReleases = await prisma.game.findMany({
      where: { status: 'APPROVED' },
      orderBy: { releaseDate: 'desc' },
      take: 10,
      select: {
        id: true,
        title: true,
        shortDesc: true,
        price: true,
        currency: true,
        coverImage: true,
        genres: true,
        releaseDate: true,
        ratingAvg: true,
      },
    });

    res.json(newReleases.map(parseGameJsonFields));
  } catch (error) {
    next(error);
  }
});

// Get top rated games
router.get('/top-rated', async (req, res, next) => {
  try {
    const topRated = await prisma.game.findMany({
      where: { 
        status: 'APPROVED',
        ratingCount: { gte: 1 },
      },
      orderBy: { ratingAvg: 'desc' },
      take: 10,
      select: {
        id: true,
        title: true,
        shortDesc: true,
        price: true,
        currency: true,
        coverImage: true,
        genres: true,
        ratingAvg: true,
        ratingCount: true,
      },
    });

    res.json(topRated.map(parseGameJsonFields));
  } catch (error) {
    next(error);
  }
});

// Get free games
router.get('/free', async (req, res, next) => {
  try {
    const freeGames = await prisma.game.findMany({
      where: { 
        status: 'APPROVED',
        price: 0,
      },
      orderBy: { downloadsCount: 'desc' },
      take: 20,
      select: {
        id: true,
        title: true,
        shortDesc: true,
        price: true,
        currency: true,
        coverImage: true,
        genres: true,
        ratingAvg: true,
        downloadsCount: true,
      },
    });

    res.json(freeGames.map(parseGameJsonFields));
  } catch (error) {
    next(error);
  }
});

// Get games by category/genre
router.get('/category/:genre', async (req, res, next) => {
  try {
    const { genre } = req.params;
    const { page = 1, limit = 20 } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);

    // SQLite doesn't support array operations, so we use contains for JSON string
    const [games, total] = await Promise.all([
      prisma.game.findMany({
        where: { 
          status: 'APPROVED',
          genres: { contains: genre },
        },
        orderBy: { downloadsCount: 'desc' },
        skip,
        take: parseInt(limit),
        select: {
          id: true,
          title: true,
          shortDesc: true,
          price: true,
          currency: true,
          coverImage: true,
          genres: true,
          tags: true,
          ratingAvg: true,
        },
      }),
      prisma.game.count({
        where: { 
          status: 'APPROVED',
          genres: { contains: genre },
        },
      }),
    ]);

    res.json({
      games: games.map(parseGameJsonFields),
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    next(error);
  }
});

// Get all categories
router.get('/categories', async (req, res, next) => {
  try {
    const categories = await prisma.category.findMany({
      orderBy: { name: 'asc' },
    });

    res.json(categories);
  } catch (error) {
    next(error);
  }
});

export default router;
