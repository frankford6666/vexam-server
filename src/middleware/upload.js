import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import { paths } from '../lib/dataDir.js';

// Use persistent upload directory
const uploadDir = paths.uploadsDir;

// Storage configuration for game files
const gameStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, `${uploadDir}/games`);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  },
});

// Storage configuration for images
const imageStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, `${uploadDir}/images`);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  },
});

// Storage configuration for avatars
const avatarStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, `${uploadDir}/avatars`);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  },
});

// File filter for game archives
const gameFileFilter = (req, file, cb) => {
  const allowedTypes = ['.zip'];
  const ext = path.extname(file.originalname).toLowerCase();
  
  if (allowedTypes.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Only ZIP archives are allowed. RAR and 7z are not supported for security review.'), false);
  }
};

// File filter for images
const imageFileFilter = (req, file, cb) => {
  const allowedTypes = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
  const ext = path.extname(file.originalname).toLowerCase();
  
  if (allowedTypes.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Only JPG, PNG, GIF, and WebP images are allowed'), false);
  }
};

// Game upload middleware (max 50MB)
export const uploadGame = multer({
  storage: gameStorage,
  fileFilter: gameFileFilter,
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 52428800, // 50MB
  },
});

// Image upload middleware (max 10MB)
export const uploadImage = multer({
  storage: imageStorage,
  fileFilter: imageFileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
  },
});

// Avatar upload middleware (max 5MB)
export const uploadAvatar = multer({
  storage: avatarStorage,
  fileFilter: imageFileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
  },
});

// Combined upload for game submission
export const uploadGameFiles = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      if (file.fieldname === 'gameFile') {
        cb(null, `${uploadDir}/games`);
      } else {
        cb(null, `${uploadDir}/images`);
      }
    },
    filename: (req, file, cb) => {
      const uniqueName = `${uuidv4()}${path.extname(file.originalname)}`;
      cb(null, uniqueName);
    },
  }),
  fileFilter: (req, file, cb) => {
    if (file.fieldname === 'gameFile') {
      gameFileFilter(req, file, cb);
    } else {
      imageFileFilter(req, file, cb);
    }
  },
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 52428800, // 50MB
  },
}).fields([
  { name: 'gameFile', maxCount: 1 },
  { name: 'coverImage', maxCount: 1 },
  { name: 'bannerImage', maxCount: 1 },
  { name: 'screenshots', maxCount: 5 },
]);
