import express from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { reviewSchema, validate } from '../middleware/validation.js';

const router = express.Router();

// Get recent reviews for community page
router.get('/recent', async (req, res, next) => {
  try {
    const { limit = 10 } = req.query;

    const reviews = await prisma.review.findMany({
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
        game: {
          select: {
            id: true,
            title: true,
            coverImage: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: parseInt(limit),
    });

    res.json({ reviews });
  } catch (error) {
    next(error);
  }
});

// Get reviews by user ID
router.get('/user/:userId', async (req, res, next) => {
  try {
    const { userId } = req.params;

    const reviews = await prisma.review.findMany({
      where: { userId },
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

    res.json({ reviews });
  } catch (error) {
    next(error);
  }
});

// Get reviews for a game
router.get('/game/:gameId', async (req, res, next) => {
  try {
    const { gameId } = req.params;
    const { page = 1, limit = 10, sort = 'createdAt' } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const orderBy = {};
    if (sort === 'helpful') {
      orderBy.helpfulCount = 'desc';
    } else if (sort === 'rating') {
      orderBy.rating = 'desc';
    } else {
      orderBy.createdAt = 'desc';
    }

    const [reviews, total] = await Promise.all([
      prisma.review.findMany({
        where: { gameId },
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
        orderBy,
        skip,
        take: parseInt(limit),
      }),
      prisma.review.count({ where: { gameId } }),
    ]);

    // Calculate summary
    const allRatings = await prisma.review.findMany({
      where: { gameId },
      select: { rating: true, recommended: true },
    });

    const summary = {
      total: allRatings.length,
      average: allRatings.length > 0 
        ? allRatings.reduce((sum, r) => sum + r.rating, 0) / allRatings.length 
        : 0,
      recommended: allRatings.filter(r => r.recommended).length,
      distribution: {
        5: allRatings.filter(r => r.rating === 5).length,
        4: allRatings.filter(r => r.rating === 4).length,
        3: allRatings.filter(r => r.rating === 3).length,
        2: allRatings.filter(r => r.rating === 2).length,
        1: allRatings.filter(r => r.rating === 1).length,
      },
    };

    res.json({
      reviews,
      summary,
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

// Create review
router.post('/game/:gameId', authenticate, validate(reviewSchema), async (req, res, next) => {
  try {
    const { gameId } = req.params;
    const { rating, title, content, recommended } = req.body;

    // Check if user owns the game
    const library = await prisma.library.findUnique({
      where: {
        userId_gameId: {
          userId: req.user.id,
          gameId,
        },
      },
    });

    if (!library) {
      return res.status(403).json({ error: 'You must own the game to review it' });
    }

    // Check if already reviewed
    const existing = await prisma.review.findUnique({
      where: {
        userId_gameId: {
          userId: req.user.id,
          gameId,
        },
      },
    });

    if (existing) {
      return res.status(409).json({ error: 'You have already reviewed this game' });
    }

    const review = await prisma.review.create({
      data: {
        userId: req.user.id,
        gameId,
        rating,
        title,
        content,
        recommended,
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

    // Update game rating
    const ratings = await prisma.review.aggregate({
      where: { gameId },
      _avg: { rating: true },
      _count: true,
    });

    await prisma.game.update({
      where: { id: gameId },
      data: {
        ratingAvg: ratings._avg.rating || 0,
        ratingCount: ratings._count,
      },
    });

    // Add XP for reviewing
    await prisma.user.update({
      where: { id: req.user.id },
      data: { xp: { increment: 50 } },
    });

    res.status(201).json(review);
  } catch (error) {
    next(error);
  }
});

// Update review
router.put('/:reviewId', authenticate, async (req, res, next) => {
  try {
    const { reviewId } = req.params;
    const { rating, title, content, recommended } = req.body;

    const review = await prisma.review.findUnique({
      where: { id: reviewId },
    });

    if (!review) {
      return res.status(404).json({ error: 'Review not found' });
    }

    if (review.userId !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    const updated = await prisma.review.update({
      where: { id: reviewId },
      data: { rating, title, content, recommended },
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

    // Update game rating
    const ratings = await prisma.review.aggregate({
      where: { gameId: review.gameId },
      _avg: { rating: true },
      _count: true,
    });

    await prisma.game.update({
      where: { id: review.gameId },
      data: {
        ratingAvg: ratings._avg.rating || 0,
        ratingCount: ratings._count,
      },
    });

    res.json(updated);
  } catch (error) {
    next(error);
  }
});

// Delete review
router.delete('/:reviewId', authenticate, async (req, res, next) => {
  try {
    const { reviewId } = req.params;

    const review = await prisma.review.findUnique({
      where: { id: reviewId },
    });

    if (!review) {
      return res.status(404).json({ error: 'Review not found' });
    }

    if (review.userId !== req.user.id && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Not authorized' });
    }

    await prisma.review.delete({
      where: { id: reviewId },
    });

    // Update game rating
    const ratings = await prisma.review.aggregate({
      where: { gameId: review.gameId },
      _avg: { rating: true },
      _count: true,
    });

    await prisma.game.update({
      where: { id: review.gameId },
      data: {
        ratingAvg: ratings._avg.rating || 0,
        ratingCount: ratings._count,
      },
    });

    res.json({ message: 'Review deleted' });
  } catch (error) {
    next(error);
  }
});

// Mark review as helpful
router.post('/:reviewId/helpful', authenticate, async (req, res, next) => {
  try {
    const { reviewId } = req.params;

    await prisma.review.update({
      where: { id: reviewId },
      data: { helpfulCount: { increment: 1 } },
    });

    res.json({ message: 'Marked as helpful' });
  } catch (error) {
    next(error);
  }
});

export default router;
