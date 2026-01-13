import { PrismaClient } from '@prisma/client';
import { paths } from './dataDir.js';

// Set DATABASE_URL to use persistent data directory
process.env.DATABASE_URL = `file:${paths.databasePath}`;

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: `file:${paths.databasePath}`
    }
  }
});

// Parse JSON string fields for Game model
function parseGameJsonFields(game) {
  if (!game) return game;
  
  const result = { ...game };
  
  if (typeof result.genres === 'string') {
    try { result.genres = JSON.parse(result.genres); } catch { result.genres = []; }
  }
  if (typeof result.tags === 'string') {
    try { result.tags = JSON.parse(result.tags); } catch { result.tags = []; }
  }
  if (typeof result.screenshots === 'string') {
    try { result.screenshots = JSON.parse(result.screenshots); } catch { result.screenshots = []; }
  }
  
  return result;
}

// Add middleware to parse JSON fields on read
prisma.$use(async (params, next) => {
  const result = await next(params);
  
  if (params.model === 'Game') {
    if (Array.isArray(result)) {
      return result.map(parseGameJsonFields);
    } else if (result && typeof result === 'object') {
      return parseGameJsonFields(result);
    }
  }
  
  // Handle nested game in Library
  if (params.model === 'Library' && result) {
    if (Array.isArray(result)) {
      return result.map(item => {
        if (item.game) {
          item.game = parseGameJsonFields(item.game);
        }
        return item;
      });
    } else if (result.game) {
      result.game = parseGameJsonFields(result.game);
    }
  }
  
  return result;
});

export default prisma;
