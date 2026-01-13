import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Determine data directory based on environment
function getDataDir() {
  // In production (packaged app), use AppData
  if (process.env.NODE_ENV === 'production' || process.pkg) {
    const appData = process.env.APPDATA || process.env.HOME;
    return path.join(appData, 'deveam-client', 'server-data');
  }
  // In development, use project root (parent of src)
  return path.join(__dirname, '..', '..');
}

const DATA_DIR = getDataDir();

// Ensure directories exist
export function initDataDirectories() {
  const dirs = [
    DATA_DIR,
    path.join(DATA_DIR, 'uploads'),
    path.join(DATA_DIR, 'uploads', 'games'),
    path.join(DATA_DIR, 'uploads', 'images'),
    path.join(DATA_DIR, 'uploads', 'avatars'),
    path.join(DATA_DIR, 'approved-games'),
    path.join(DATA_DIR, 'preview-games'),
    path.join(DATA_DIR, 'prisma'),
  ];

  dirs.forEach(dir => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
      console.log(`Created directory: ${dir}`);
    }
  });

  // Copy initial database if not exists
  const targetDb = path.join(DATA_DIR, 'prisma', 'dev.db');
  const sourceDb = path.join(__dirname, '..', '..', 'prisma', 'dev.db');
  
  if (!fs.existsSync(targetDb) && fs.existsSync(sourceDb)) {
    fs.copyFileSync(sourceDb, targetDb);
    console.log(`Copied initial database to: ${targetDb}`);
  }

  return {
    dataDir: DATA_DIR,
    uploadsDir: path.join(DATA_DIR, 'uploads'),
    gamesUploadDir: path.join(DATA_DIR, 'uploads', 'games'),
    imagesUploadDir: path.join(DATA_DIR, 'uploads', 'images'),
    avatarsUploadDir: path.join(DATA_DIR, 'uploads', 'avatars'),
    approvedGamesDir: path.join(DATA_DIR, 'approved-games'),
    previewGamesDir: path.join(DATA_DIR, 'preview-games'),
    databasePath: targetDb,
  };
}

export const paths = initDataDirectories();

console.log(`Server data directory: ${DATA_DIR}`);
