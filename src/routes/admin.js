import express from 'express';
import prisma from '../lib/prisma.js';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import unzipper from 'unzipper';
import AdmZip from 'adm-zip';
import { authenticate, requireModerator, requireAdmin } from '../middleware/auth.js';
import { paths } from '../lib/dataDir.js';

const router = express.Router();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Get pending games
router.get('/pending-games', authenticate, requireModerator, async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const [games, total] = await Promise.all([
      prisma.game.findMany({
        where: { status: 'PENDING' },
        include: {
          developer: {
            select: {
              id: true,
              username: true,
              displayName: true,
              email: true,
            },
          },
        },
        orderBy: { createdAt: 'asc' },
        skip,
        take: parseInt(limit),
      }),
      prisma.game.count({ where: { status: 'PENDING' } }),
    ]);

    res.json({
      games,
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

// Get all games (for admin)
router.get('/games', authenticate, requireModerator, async (req, res, next) => {
  try {
    const { page = 1, limit = 20, status } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const where = {};
    if (status) {
      where.status = status;
    }

    const [games, total] = await Promise.all([
      prisma.game.findMany({
        where,
        include: {
          developer: {
            select: {
              id: true,
              username: true,
              displayName: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: parseInt(limit),
      }),
      prisma.game.count({ where }),
    ]);

    res.json({
      games,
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

// Approve game
router.put('/games/:id/approve', authenticate, requireModerator, async (req, res, next) => {
  try {
    const { id } = req.params;

    const game = await prisma.game.findUnique({
      where: { id },
    });

    if (!game) {
      return res.status(404).json({ error: 'Game not found' });
    }

    if (game.status !== 'PENDING') {
      return res.status(400).json({ error: 'Game is not pending' });
    }

    // Extract game files to approved-games folder
    if (game.filePath) {
      const uploadPath = path.join(paths.dataDir, game.filePath);
      const extractPath = path.join(paths.approvedGamesDir, id);

      // Create extraction directory
      if (!fs.existsSync(extractPath)) {
        fs.mkdirSync(extractPath, { recursive: true });
      }

      // Extract if it's a zip file
      if (game.filePath.endsWith('.zip')) {
        try {
          await fs.createReadStream(uploadPath)
            .pipe(unzipper.Extract({ path: extractPath }))
            .promise();
        } catch (err) {
          console.error('Error extracting game:', err);
        }
      }
    }

    const updated = await prisma.game.update({
      where: { id },
      data: {
        status: 'APPROVED',
        releaseDate: game.releaseDate || new Date(),
        filePath: `/games/${id}`,
      },
      include: {
        developer: {
          select: {
            id: true,
            username: true,
            displayName: true,
            email: true,
          },
        },
      },
    });

    res.json(updated);
  } catch (error) {
    next(error);
  }
});

// Reject game
router.put('/games/:id/reject', authenticate, requireModerator, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    const game = await prisma.game.findUnique({
      where: { id },
    });

    if (!game) {
      return res.status(404).json({ error: 'Game not found' });
    }

    if (game.status !== 'PENDING') {
      return res.status(400).json({ error: 'Game is not pending' });
    }

    const updated = await prisma.game.update({
      where: { id },
      data: {
        status: 'REJECTED',
        rejectionNote: reason || 'No reason provided',
      },
      include: {
        developer: {
          select: {
            id: true,
            username: true,
            displayName: true,
            email: true,
          },
        },
      },
    });

    res.json(updated);
  } catch (error) {
    next(error);
  }
});

// Get all users (admin only)
router.get('/users', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { page = 1, limit = 50, role, search } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const where = {};
    if (role) {
      where.role = role;
    }
    if (search) {
      where.OR = [
        { username: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { displayName: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          username: true,
          email: true,
          displayName: true,
          avatarUrl: true,
          role: true,
          level: true,
          status: true,
          createdAt: true,
          _count: {
            select: { library: true, games: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: parseInt(limit),
      }),
      prisma.user.count({ where }),
    ]);

    res.json({
      users,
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

// Update user role (admin only)
router.put('/users/:id/role', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { role } = req.body;

    if (!['USER', 'DEVELOPER', 'MODERATOR', 'ADMIN'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }

    const user = await prisma.user.update({
      where: { id },
      data: { role },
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

// Get admin stats
router.get('/stats', authenticate, requireModerator, async (req, res, next) => {
  try {
    const [
      totalUsers,
      totalGames,
      pendingGames,
      totalDownloads,
      transactions,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.game.count({ where: { status: 'APPROVED' } }),
      prisma.game.count({ where: { status: 'PENDING' } }),
      prisma.game.aggregate({
        _sum: { downloadsCount: true },
      }),
      prisma.transaction.aggregate({
        where: { status: 'COMPLETED' },
        _sum: { amount: true },
        _count: true,
      }),
    ]);

    res.json({
      totalUsers,
      totalGames,
      pendingGames,
      totalDownloads: totalDownloads._sum.downloadsCount || 0,
      totalRevenue: transactions._sum.amount || 0,
      totalTransactions: transactions._count,
    });
  } catch (error) {
    next(error);
  }
});

// Delete game (admin only)
router.delete('/games/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;

    await prisma.game.delete({
      where: { id },
    });

    res.json({ message: 'Game deleted' });
  } catch (error) {
    next(error);
  }
});

// Get game file structure (for moderation preview)
router.get('/games/:id/files', authenticate, requireModerator, async (req, res, next) => {
  try {
    const { id } = req.params;

    const game = await prisma.game.findUnique({
      where: { id },
    });

    if (!game) {
      return res.status(404).json({ error: 'Game not found' });
    }

    if (!game.filePath) {
      return res.status(404).json({ error: 'Game has no files' });
    }

    const uploadPath = path.join(paths.dataDir, game.filePath);

    if (!fs.existsSync(uploadPath)) {
      return res.status(404).json({ error: 'Game file not found on disk' });
    }

    // Check if file is a valid ZIP
    let zip;
    try {
      zip = new AdmZip(uploadPath);
    } catch (err) {
      return res.status(400).json({ error: 'Invalid or corrupted ZIP file', details: err.message });
    }
    const entries = zip.getEntries();
    
    const fileTree = [];
    const codeExtensions = ['.js', '.ts', '.jsx', '.tsx', '.html', '.css', '.json', '.py', '.lua', '.cs', '.cpp', '.c', '.h', '.java', '.xml', '.yaml', '.yml', '.md', '.txt', '.sh', '.bat', '.ps1'];
    
    entries.forEach(entry => {
      const ext = path.extname(entry.entryName).toLowerCase();
      const isCode = codeExtensions.includes(ext);
      const isDirectory = entry.isDirectory;
      
      // Get just the file/folder name from the path
      const pathParts = entry.entryName.replace(/\/$/, '').split('/');
      const name = pathParts[pathParts.length - 1];
      
      // Skip empty entries
      if (!name) return;
      
      fileTree.push({
        name: name,
        path: entry.entryName.replace(/\/$/, ''), // Normalize path - remove trailing slash
        size: entry.header.size,
        compressedSize: entry.header.compressedSize,
        isDirectory,
        isCode,
        extension: ext,
      });
    });

    // Sort: directories first, then files alphabetically
    fileTree.sort((a, b) => {
      if (a.isDirectory && !b.isDirectory) return -1;
      if (!a.isDirectory && b.isDirectory) return 1;
      return a.name.localeCompare(b.name);
    });

    res.json({
      totalFiles: entries.length,
      totalSize: game.fileSize,
      files: fileTree,
    });
  } catch (error) {
    next(error);
  }
});

// Get file content from game archive
router.get('/games/:id/files/content', authenticate, requireModerator, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { filePath: requestedFile } = req.query;

    if (!requestedFile) {
      return res.status(400).json({ error: 'filePath query parameter required' });
    }

    const game = await prisma.game.findUnique({
      where: { id },
    });

    if (!game) {
      return res.status(404).json({ error: 'Game not found' });
    }

    if (!game.filePath) {
      return res.status(404).json({ error: 'Game has no files' });
    }

    const uploadPath = path.join(paths.dataDir, game.filePath);

    if (!fs.existsSync(uploadPath)) {
      return res.status(404).json({ error: 'Game file not found on disk' });
    }

    let zip;
    try {
      zip = new AdmZip(uploadPath);
    } catch (err) {
      return res.status(400).json({ error: 'Invalid or corrupted ZIP file', details: err.message });
    }
    
    const entry = zip.getEntry(requestedFile);

    if (!entry) {
      return res.status(404).json({ error: 'File not found in archive' });
    }

    if (entry.isDirectory) {
      return res.status(400).json({ error: 'Cannot read directory content' });
    }

    // Limit file size for preview (max 1MB)
    if (entry.header.size > 1024 * 1024) {
      return res.status(400).json({ error: 'File too large to preview (max 1MB)' });
    }

    const content = zip.readAsText(entry);
    const ext = path.extname(requestedFile).toLowerCase();

    // Detect language for syntax highlighting
    const languageMap = {
      '.js': 'javascript',
      '.ts': 'typescript',
      '.jsx': 'javascript',
      '.tsx': 'typescript',
      '.html': 'html',
      '.css': 'css',
      '.json': 'json',
      '.py': 'python',
      '.lua': 'lua',
      '.cs': 'csharp',
      '.cpp': 'cpp',
      '.c': 'c',
      '.h': 'c',
      '.java': 'java',
      '.xml': 'xml',
      '.yaml': 'yaml',
      '.yml': 'yaml',
      '.md': 'markdown',
      '.txt': 'plaintext',
      '.sh': 'bash',
      '.bat': 'batch',
      '.ps1': 'powershell',
    };

    res.json({
      fileName: path.basename(requestedFile),
      filePath: requestedFile,
      size: entry.header.size,
      language: languageMap[ext] || 'plaintext',
      content,
    });
  } catch (error) {
    next(error);
  }
});

// Test/preview game as admin (extract to temp folder)
router.post('/games/:id/preview', authenticate, requireModerator, async (req, res, next) => {
  try {
    const { id } = req.params;

    const game = await prisma.game.findUnique({
      where: { id },
    });

    if (!game) {
      return res.status(404).json({ error: 'Game not found' });
    }

    if (!game.filePath) {
      return res.status(404).json({ error: 'Game has no files' });
    }

    const uploadPath = path.join(paths.dataDir, game.filePath);
    const previewPath = path.join(paths.previewGamesDir, id);

    if (!fs.existsSync(uploadPath)) {
      return res.status(404).json({ error: 'Game file not found on disk' });
    }

    // Create preview directory
    if (!fs.existsSync(previewPath)) {
      fs.mkdirSync(previewPath, { recursive: true });
    }

    // Extract game files
    const zip = new AdmZip(uploadPath);
    zip.extractAllTo(previewPath, true);

    res.json({
      message: 'Game extracted for preview',
      previewPath: `/preview-games/${id}`,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
