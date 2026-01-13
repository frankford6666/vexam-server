import express from 'express';
import prisma from '../lib/prisma.js';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import archiver from 'archiver';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Get download info for a game
router.get('/:gameId/info', authenticate, async (req, res, next) => {
  try {
    const { gameId } = req.params;

    // Check if user owns the game
    const library = await prisma.library.findUnique({
      where: {
        userId_gameId: {
          userId: req.user.id,
          gameId,
        },
      },
      include: {
        game: {
          select: {
            id: true,
            title: true,
            filePath: true,
            fileSize: true,
            version: true,
          },
        },
      },
    });

    if (!library) {
      return res.status(403).json({ error: 'You do not own this game' });
    }

    res.json({
      gameId: library.game.id,
      title: library.game.title,
      filePath: library.game.filePath,
      fileSize: library.game.fileSize,
      version: library.game.version,
    });
  } catch (error) {
    next(error);
  }
});

// Download game files
router.get('/:gameId', authenticate, async (req, res, next) => {
  try {
    const { gameId } = req.params;

    // Check if user owns the game
    const library = await prisma.library.findUnique({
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

    if (!library) {
      return res.status(403).json({ error: 'You do not own this game' });
    }

    const game = library.game;
    const gamePath = path.join(__dirname, '../../approved-games', gameId);

    // Check if game folder exists
    if (!fs.existsSync(gamePath)) {
      return res.status(404).json({ error: 'Game files not found' });
    }

    // Create a zip archive of the game
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${game.title.replace(/[^a-z0-9]/gi, '_')}.zip"`);

    const archive = archiver('zip', { zlib: { level: 5 } });
    
    archive.on('error', (err) => {
      throw err;
    });

    archive.pipe(res);
    archive.directory(gamePath, false);
    archive.finalize();

  } catch (error) {
    next(error);
  }
});

// Stream game files (for direct play without full download)
router.get('/:gameId/stream/*', authenticate, async (req, res, next) => {
  try {
    const { gameId } = req.params;
    const filePath = req.params[0]; // Get the file path after /stream/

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
      return res.status(403).json({ error: 'You do not own this game' });
    }

    const fullPath = path.join(__dirname, '../../approved-games', gameId, filePath);

    // Security check - prevent directory traversal
    const normalizedPath = path.normalize(fullPath);
    const gamesDir = path.join(__dirname, '../../approved-games', gameId);
    
    if (!normalizedPath.startsWith(gamesDir)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Check if file exists
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'File not found' });
    }

    // Determine content type
    const ext = path.extname(filePath).toLowerCase();
    const contentTypes = {
      '.html': 'text/html',
      '.css': 'text/css',
      '.js': 'application/javascript',
      '.json': 'application/json',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml',
      '.ico': 'image/x-icon',
      '.mp3': 'audio/mpeg',
      '.wav': 'audio/wav',
      '.ogg': 'audio/ogg',
      '.mp4': 'video/mp4',
      '.webm': 'video/webm',
      '.woff': 'font/woff',
      '.woff2': 'font/woff2',
      '.ttf': 'font/ttf',
    };

    const contentType = contentTypes[ext] || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);

    // Stream the file
    const stream = fs.createReadStream(fullPath);
    stream.pipe(res);

  } catch (error) {
    next(error);
  }
});

// Get game file list (for installation)
router.get('/:gameId/files', authenticate, async (req, res, next) => {
  try {
    const { gameId } = req.params;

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
      return res.status(403).json({ error: 'You do not own this game' });
    }

    const gamePath = path.join(__dirname, '../../approved-games', gameId);

    if (!fs.existsSync(gamePath)) {
      return res.status(404).json({ error: 'Game files not found' });
    }

    // Get file list recursively
    const getFiles = (dir, basePath = '') => {
      const files = [];
      const items = fs.readdirSync(dir);

      for (const item of items) {
        const fullPath = path.join(dir, item);
        const relativePath = path.join(basePath, item);
        const stats = fs.statSync(fullPath);

        if (stats.isDirectory()) {
          files.push(...getFiles(fullPath, relativePath));
        } else {
          files.push({
            path: relativePath.replace(/\\/g, '/'),
            size: stats.size,
          });
        }
      }

      return files;
    };

    const files = getFiles(gamePath);
    const totalSize = files.reduce((sum, f) => sum + f.size, 0);

    res.json({
      gameId,
      files,
      totalFiles: files.length,
      totalSize,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
