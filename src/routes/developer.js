import express from 'express';
import prisma from '../lib/prisma.js';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { authenticate, requireDeveloper } from '../middleware/auth.js';
import { uploadGameFiles } from '../middleware/upload.js';
import { gameSchema } from '../middleware/validation.js';
import unzipper from 'unzipper';

const router = express.Router();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Safe JSON parse helper - handles strings that might already be parsed or invalid
const safeJsonParse = (str, defaultVal = []) => {
  if (!str) return defaultVal;
  if (Array.isArray(str)) return str;
  try {
    const parsed = JSON.parse(str);
    return Array.isArray(parsed) ? parsed : defaultVal;
  } catch {
    // If it's not valid JSON, return default
    return defaultVal;
  }
};

// Get developer's games
router.get('/games', authenticate, requireDeveloper, async (req, res, next) => {
  try {
    const { status } = req.query;

    const where = { developerId: req.user.id };
    if (status) {
      where.status = status;
    }

    const games = await prisma.game.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        shortDesc: true,
        coverImage: true,
        price: true,
        status: true,
        rejectionNote: true,
        downloadsCount: true,
        ratingAvg: true,
        ratingCount: true,
        createdAt: true,
        releaseDate: true,
        version: true,
      },
    });

    res.json(games);
  } catch (error) {
    next(error);
  }
});

// Get single game details for editing
router.get('/games/:id', authenticate, requireDeveloper, async (req, res, next) => {
  try {
    const { id } = req.params;

    const game = await prisma.game.findUnique({
      where: { id },
    });

    if (!game) {
      return res.status(404).json({ error: 'Game not found' });
    }

    if (game.developerId !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    // Parse JSON fields safely
    res.json({
      ...game,
      screenshots: safeJsonParse(game.screenshots),
      genres: safeJsonParse(game.genres),
      tags: safeJsonParse(game.tags),
    });
  } catch (error) {
    next(error);
  }
});

// Upload new game
router.post('/games', authenticate, requireDeveloper, uploadGameFiles, async (req, res, next) => {
  try {
    // Parse and validate game data
    const gameData = JSON.parse(req.body.gameData);
    gameSchema.parse(gameData);

    const files = req.files;
    
    // Extract genres and tags before spread
    const { genres, tags, ...restGameData } = gameData;

    // Process uploaded files
    let coverImage = null;
    let bannerImage = null;
    let screenshots = [];
    let gameFilePath = null;
    let gameFileSize = 0;

    if (files.coverImage && files.coverImage[0]) {
      coverImage = `/uploads/images/${files.coverImage[0].filename}`;
    }

    if (files.bannerImage && files.bannerImage[0]) {
      bannerImage = `/uploads/images/${files.bannerImage[0].filename}`;
    }

    if (files.screenshots) {
      screenshots = files.screenshots.map(f => `/uploads/images/${f.filename}`);
    }

    if (files.gameFile && files.gameFile[0]) {
      gameFilePath = `/uploads/games/${files.gameFile[0].filename}`;
      gameFileSize = files.gameFile[0].size;
    }

    // Create game record
    const game = await prisma.game.create({
      data: {
        ...restGameData,
        developerId: req.user.id,
        coverImage,
        bannerImage,
        screenshots: JSON.stringify(screenshots),
        genres: JSON.stringify(genres || []),
        tags: JSON.stringify(tags || []),
        filePath: gameFilePath,
        fileSize: gameFileSize,
        status: 'PENDING',
      },
    });

    res.status(201).json(game);
  } catch (error) {
    // Clean up uploaded files on error
    if (req.files) {
      Object.values(req.files).flat().forEach(file => {
        fs.unlink(file.path, () => {});
      });
    }
    next(error);
  }
});

// Update game card info (without game file - doesn't require re-moderation for approved games)
router.put('/games/:id', authenticate, requireDeveloper, uploadGameFiles, async (req, res, next) => {
  try {
    const { id } = req.params;

    // Check ownership
    const existing = await prisma.game.findUnique({
      where: { id },
    });

    if (!existing) {
      return res.status(404).json({ error: 'Game not found' });
    }

    if (existing.developerId !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    // Parse game data
    const gameData = req.body.gameData ? JSON.parse(req.body.gameData) : {};
    const files = req.files || {};

    // Extract and handle arrays properly
    const { genres, tags, screenshots: existingScreenshots, ...restData } = gameData;
    
    const updateData = { ...restData };

    // Stringify arrays if present
    if (genres !== undefined) {
      updateData.genres = JSON.stringify(genres);
    }
    if (tags !== undefined) {
      updateData.tags = JSON.stringify(tags);
    }

    // Process uploaded files
    if (files.coverImage && files.coverImage[0]) {
      updateData.coverImage = `/uploads/images/${files.coverImage[0].filename}`;
    }

    if (files.bannerImage && files.bannerImage[0]) {
      updateData.bannerImage = `/uploads/images/${files.bannerImage[0].filename}`;
    }

    if (files.screenshots && files.screenshots.length > 0) {
      // New screenshots uploaded - combine with existing if provided
      const newScreenshots = files.screenshots.map(f => `/uploads/images/${f.filename}`);
      const keepScreenshots = existingScreenshots || [];
      updateData.screenshots = JSON.stringify([...keepScreenshots, ...newScreenshots]);
    } else if (existingScreenshots !== undefined) {
      // Just update existing screenshots array (e.g., after deletion)
      updateData.screenshots = JSON.stringify(existingScreenshots);
    }

    // For card editing, we don't allow changing game file here
    // Game file updates go through the separate /update endpoint

    const game = await prisma.game.update({
      where: { id },
      data: updateData,
    });

    res.json({
      ...game,
      screenshots: safeJsonParse(game.screenshots),
      genres: safeJsonParse(game.genres),
      tags: safeJsonParse(game.tags),
    });
  } catch (error) {
    next(error);
  }
});

// Upload game update (new version) - requires re-moderation
router.post('/games/:id/update', authenticate, requireDeveloper, uploadGameFiles, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { version, changelog } = req.body;

    // Check ownership
    const existing = await prisma.game.findUnique({
      where: { id },
    });

    if (!existing) {
      return res.status(404).json({ error: 'Game not found' });
    }

    if (existing.developerId !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    if (existing.status !== 'APPROVED') {
      return res.status(400).json({ error: 'Can only update approved games' });
    }

    const files = req.files || {};

    if (!files.gameFile || !files.gameFile[0]) {
      return res.status(400).json({ error: 'Game file is required for update' });
    }

    if (!version) {
      return res.status(400).json({ error: 'Version is required' });
    }

    const paths = (await import('../lib/dataDir.js')).paths;
    const newFilePath = `/uploads/games/${files.gameFile[0].filename}`;
    const newFileSize = files.gameFile[0].size;

    // Store previous version file path for backup
    const previousFilePath = existing.filePath;
    const previousVersion = existing.version;

    // If there was a previous backup, delete it (keep only one previous version)
    if (existing.previousFilePath) {
      const oldBackupPath = path.join(paths.dataDir, existing.previousFilePath);
      if (fs.existsSync(oldBackupPath)) {
        fs.unlinkSync(oldBackupPath);
        console.log(`Deleted old backup: ${oldBackupPath}`);
      }
    }

    // Update game with new file, save previous as backup
    const game = await prisma.game.update({
      where: { id },
      data: {
        filePath: newFilePath,
        fileSize: newFileSize,
        version: version,
        previousVersion: previousVersion,
        previousFilePath: previousFilePath,
        changelog: changelog || null,
        status: 'PENDING', // Requires re-moderation
        rejectionNote: null,
      },
    });

    res.json({
      ...game,
      screenshots: safeJsonParse(game.screenshots),
      genres: safeJsonParse(game.genres),
      tags: safeJsonParse(game.tags),
      message: 'Update uploaded successfully. Awaiting moderation.',
    });
  } catch (error) {
    // Clean up uploaded files on error
    if (req.files) {
      Object.values(req.files).flat().forEach(file => {
        fs.unlink(file.path, () => {});
      });
    }
    next(error);
  }
});

// Rollback to previous version (if moderation rejected)
router.post('/games/:id/rollback', authenticate, requireDeveloper, async (req, res, next) => {
  try {
    const { id } = req.params;

    const existing = await prisma.game.findUnique({
      where: { id },
    });

    if (!existing) {
      return res.status(404).json({ error: 'Game not found' });
    }

    if (existing.developerId !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    if (!existing.previousFilePath || !existing.previousVersion) {
      return res.status(400).json({ error: 'No previous version available' });
    }

    const paths = (await import('../lib/dataDir.js')).paths;

    // Delete the rejected new version file
    if (existing.filePath) {
      const rejectedFilePath = path.join(paths.dataDir, existing.filePath);
      if (fs.existsSync(rejectedFilePath)) {
        fs.unlinkSync(rejectedFilePath);
      }
    }

    // Restore previous version
    const game = await prisma.game.update({
      where: { id },
      data: {
        filePath: existing.previousFilePath,
        version: existing.previousVersion,
        previousFilePath: null,
        previousVersion: null,
        changelog: null,
        status: 'APPROVED', // Restore approved status
        rejectionNote: null,
      },
    });

    res.json({
      ...game,
      screenshots: safeJsonParse(game.screenshots),
      genres: safeJsonParse(game.genres),
      tags: safeJsonParse(game.tags),
      message: 'Rolled back to previous version successfully.',
    });
  } catch (error) {
    next(error);
  }
});

// Delete game
router.delete('/games/:id', authenticate, requireDeveloper, async (req, res, next) => {
  try {
    const { id } = req.params;

    const game = await prisma.game.findUnique({
      where: { id },
    });

    if (!game) {
      return res.status(404).json({ error: 'Game not found' });
    }

    if (game.developerId !== req.user.id && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Not authorized' });
    }

    // Only allow deletion of pending or rejected games
    if (game.status === 'APPROVED') {
      return res.status(400).json({ error: 'Cannot delete approved games' });
    }

    await prisma.game.delete({
      where: { id },
    });

    res.json({ message: 'Game deleted' });
  } catch (error) {
    next(error);
  }
});

// Get developer stats
router.get('/stats', authenticate, requireDeveloper, async (req, res, next) => {
  try {
    const games = await prisma.game.findMany({
      where: { developerId: req.user.id },
      include: {
        _count: {
          select: { library: true, reviews: true },
        },
      },
    });

    const transactions = await prisma.transaction.findMany({
      where: {
        game: { developerId: req.user.id },
        status: 'COMPLETED',
      },
    });

    const stats = {
      totalGames: games.length,
      approvedGames: games.filter(g => g.status === 'APPROVED').length,
      pendingGames: games.filter(g => g.status === 'PENDING').length,
      rejectedGames: games.filter(g => g.status === 'REJECTED').length,
      totalDownloads: games.reduce((sum, g) => sum + g.downloadsCount, 0),
      totalRevenue: transactions.reduce((sum, t) => sum + t.amount, 0),
      totalReviews: games.reduce((sum, g) => sum + g._count.reviews, 0),
      averageRating: games.filter(g => g.ratingCount > 0).length > 0
        ? games.filter(g => g.ratingCount > 0).reduce((sum, g) => sum + g.ratingAvg, 0) / games.filter(g => g.ratingCount > 0).length
        : 0,
    };

    res.json(stats);
  } catch (error) {
    next(error);
  }
});

// Become a developer
router.post('/register', authenticate, async (req, res, next) => {
  try {
    if (req.user.role === 'DEVELOPER' || req.user.role === 'ADMIN') {
      return res.status(400).json({ error: 'Already a developer' });
    }

    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: { role: 'DEVELOPER' },
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
      },
    });

    res.json(user);
  } catch (error) {
    next(error);
  }
});

export default router;
