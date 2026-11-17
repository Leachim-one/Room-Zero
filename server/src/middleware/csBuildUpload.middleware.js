import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { ApiError } from '../utils/ApiError.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const CS_BUILDS_DIR = path.resolve(__dirname, '../../uploads/cs_builds');

if (!fs.existsSync(CS_BUILDS_DIR)) {
  fs.mkdirSync(CS_BUILDS_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const userFolder = req.user ? path.join(CS_BUILDS_DIR, String(req.user._id)) : CS_BUILDS_DIR;
    if (!fs.existsSync(userFolder)) {
      fs.mkdirSync(userFolder, { recursive: true });
    }
    cb(null, userFolder);
  },
  filename: (req, file, cb) => {
    const prefix = file.fieldname === 'video' ? 'demo' : 'shot';
    const ext = path.extname(file.originalname || '').toLowerCase() || (file.fieldname === 'video' ? '.mp4' : '.png');
    cb(null, `${prefix}-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  if (file.fieldname === 'screenshots') {
    const allowedImages = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (allowedImages.includes(file.mimetype)) return cb(null, true);
    return cb(ApiError.badRequest(`Unsupported screenshot format: ${file.mimetype}. Use PNG, JPEG, or WebP.`), false);
  }
  if (file.fieldname === 'video') {
    const allowedVideos = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-matroska'];
    if (allowedVideos.includes(file.mimetype) || file.mimetype.startsWith('video/')) {
      return cb(null, true);
    }
    return cb(ApiError.badRequest(`Unsupported demo video format: ${file.mimetype}. Use MP4, WebM, or MOV.`), false);
  }
  return cb(ApiError.badRequest(`Unexpected upload field: ${file.fieldname}`), false);
};

const multerBuildFields = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 35 * 1024 * 1024, // 35MB max (covers demo video & screenshots cleanly)
    files: 6,
  },
}).fields([
  { name: 'screenshots', maxCount: 5 },
  { name: 'video', maxCount: 1 },
]);

/**
 * Supports both JSON build verification payloads (repo/live URL only) and multipart media uploads cleanly.
 */
export const optionalBuildMediaUpload = (req, res, next) => {
  if (!req.is('multipart/form-data')) {
    return next();
  }
  return multerBuildFields(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(ApiError.badRequest('Uploaded media exceeds the 35MB limit.'));
      }
      return next(err);
    }
    return next();
  });
};
