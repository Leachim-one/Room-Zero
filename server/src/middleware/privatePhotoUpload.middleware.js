import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import { ApiError } from '../utils/ApiError.js';
import { stripExif } from '../utils/stripExif.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Base directory for private photos (Auth-gated, strictly NOT served by express.static)
export const PRIVATE_PHOTOS_DIR = path.resolve(__dirname, '../../private_storage/photos');

// Ensure base private storage directory exists
if (!fs.existsSync(PRIVATE_PHOTOS_DIR)) {
  fs.mkdirSync(PRIVATE_PHOTOS_DIR, { recursive: true });
}

// Multer memory storage engine so raw EXIF metadata never touches persistent disk
const memoryStorage = multer.memoryStorage();

const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

// Strict mime type allowlist (JPEG, PNG, WebP only)
const photoFileFilter = (req, file, cb) => {
  const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new ApiError(
        400,
        `Unsupported image format: ${file.mimetype}. Only JPEG, PNG, and WebP are supported.`
      ),
      false
    );
  }
};

const multerUpload = multer({
  storage: memoryStorage,
  fileFilter: photoFileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
    files: 1,
  },
}).single('photo');

/**
 * Express middleware for private photo uploads:
 * 1. Validates size & mime type
 * 2. Strips EXIF metadata completely from buffer in memory
 * 3. Writes sanitized buffer into user-scoped auth-gated folder
 */
export const uploadPrivatePhoto = (req, res, next) => {
  multerUpload(req, res, async (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(ApiError.badRequest('File size exceeds the 5MB maximum limit.'));
      }
      return next(err);
    }

    if (!req.file) {
      return next(ApiError.badRequest('No photo file provided.'));
    }

    try {
      const userId = req.user ? String(req.user._id) : 'anonymous';
      const userFolder = path.join(PRIVATE_PHOTOS_DIR, userId);

      // Ensure user directory exists
      if (!fs.existsSync(userFolder)) {
        await fs.promises.mkdir(userFolder, { recursive: true });
      }

      // Strip EXIF metadata deterministically
      const sanitizedBuffer = stripExif(req.file.buffer, req.file.mimetype);

      // Generate random secure filename using validated MIME extension rather than untrusted originalname
      const fileExt = MIME_TO_EXT[req.file.mimetype] || '.jpg';
      const randomHex = crypto.randomBytes(16).toString('hex');
      const filename = `photo_${Date.now()}_${randomHex}${fileExt}`;
      const targetPath = path.join(userFolder, filename);

      // Persist only the sanitized buffer to disk
      await fs.promises.writeFile(targetPath, sanitizedBuffer);

      // Attach file details to req.file for controller
      req.file.sanitizedFilename = filename;
      req.file.sanitizedPath = targetPath;
      req.file.sanitizedSize = sanitizedBuffer.length;

      next();
    } catch (saveError) {
      next(saveError);
    }
  });
};
