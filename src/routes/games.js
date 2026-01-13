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

// Get all games (with filters and pagination)
router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 20,
      sort = 'releaseDate',
      order = 'desc',
      genre,
      tag,
      minPrice,
      maxPrice,
      search,
      free,
    } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Build where clause
    const where = {
      status: 'APPROVED',
    };

    if (search) {
      const searchLower = search.toLowerCase();
      where.OR = [
        { title: { contains: searchLower } },
        { description: { contains: searchLower } },
        { tags: { contains: searchLower } },
      ];
    }

    if (genre) {
      where.genres = { contains: genre };
    }

    if (tag) {
      where.tags = { contains: tag.toLowerCase() };
    }

    if (free === 'true') {
      where.price = 0;
    } else {
      if (minPrice) {
        where.price = { ...where.price, gte: parseFloat(minPrice) };
      }
      if (maxPrice) {
        where.price = { ...where.price, lte: parseFloat(maxPrice) };
      }
    }

    // Build order by
    const orderBy = {};
    const validSortFields = ['releaseDate', 'price', 'title', 'ratingAvg', 'downloadsCount'];
    if (validSortFields.includes(sort)) {
      orderBy[sort] = order === 'asc' ? 'asc' : 'desc';
    } else {
      orderBy.releaseDate = 'desc';
    }

    const [games, total] = await Promise.all([
      prisma.game.findMany({
        where,
        select: {
          id: true,
          title: true,
          shortDesc: true,
          price: true,
          currency: true,
          coverImage: true,
          genres: true,
          tags: true,
          releaseDate: true,
          ratingAvg: true,
          ratingCount: true,
          downloadsCount: true,
          developer: {
            select: {
              id: true,
              displayName: true,
              username: true,
            },
          },
        },
        orderBy,
        skip,
        take: parseInt(limit),
      }),
      prisma.game.count({ where }),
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

// Get game by ID
router.get('/:id', optionalAuth, async (req, res, next) => {
  try {
    const { id } = req.params;

    const game = await prisma.game.findUnique({
      where: { id },
      include: {
        developer: {
          select: {
            id: true,
            displayName: true,
            username: true,
            avatarUrl: true,
          },
        },
        reviews: {
          take: 10,
          orderBy: { createdAt: 'desc' },
          include: {
            user: {
              select: {
                id: true,
                displayName: true,
                username: true,
                avatarUrl: true,
                level: true,
              },
            },
          },
        },
        achievements: true,
        _count: {
          select: {
            reviews: true,
            library: true,
          },
        },
      },
    });

    if (!game) {
      return res.status(404).json({ error: 'Game not found' });
    }

    // Check if user owns the game
    let owned = false;
    if (req.user) {
      const library = await prisma.library.findUnique({
        where: {
          userId_gameId: {
            userId: req.user.id,
            gameId: id,
          },
        },
      });
      owned = !!library;
    }

    res.json({ ...parseGameJsonFields(game), owned });
  } catch (error) {
    next(error);
  }
});

// Get genres list
router.get('/meta/genres', async (req, res, next) => {
  try {
    const games = await prisma.game.findMany({
      where: { status: 'APPROVED' },
      select: { genres: true },
    });

    const genreSet = new Set();
    games.forEach(game => {
      try {
        const genres = typeof game.genres === 'string' ? JSON.parse(game.genres) : game.genres;
        if (Array.isArray(genres)) {
          genres.forEach(genre => genreSet.add(genre));
        }
      } catch (e) {
        // Ignore parse errors
      }
    });

    res.json(Array.from(genreSet).sort());
  } catch (error) {
    next(error);
  }
});

// Get tags list
router.get('/meta/tags', async (req, res, next) => {
  try {
    const games = await prisma.game.findMany({
      where: { status: 'APPROVED' },
      select: { tags: true },
    });

    const tagSet = new Set();
    games.forEach(game => {
      try {
        const tags = typeof game.tags === 'string' ? JSON.parse(game.tags) : game.tags;
        if (Array.isArray(tags)) {
          tags.forEach(tag => tagSet.add(tag));
        }
      } catch (e) {
        // Ignore parse errors
      }
    });

    res.json(Array.from(tagSet).sort());
  } catch (error) {
    next(error);
  }
});

export default router;
