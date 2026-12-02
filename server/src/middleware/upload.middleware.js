import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { ApiError } from '../utils/ApiError.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Base directory for audio uploads
export const UPLOADS_AUDIO_DIR = path.resolve(__dirname, '../../uploads/audio');

// Ensure directory exists synchronously
if (!fs.existsSync(UPLOADS_AUDIO_DIR)) {
  fs.mkdirSync(UPLOADS_AUDIO_DIR, { recursive: true });
}

// Multer disk storage engine
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // If authenticated user is present, organize in user subfolder
    const userFolder = req.user ? path.join(UPLOADS_AUDIO_DIR, String(req.user._id)) : UPLOADS_AUDIO_DIR;
    if (!fs.existsSync(userFolder)) {
      fs.mkdirSync(userFolder, { recursive: true });
    }
    cb(null, userFolder);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = path.extname(file.originalname) || '.webm';
    cb(null, `audio-${uniqueSuffix}${ext}`);
  },
});

// File filter restricting to audio formats
const fileFilter = (req, file, cb) => {
  const allowedMimes = [
    'audio/webm',
    'audio/ogg',
    'audio/wav',
    'audio/wave',
    'audio/x-wav',
    'audio/mp3',
    'audio/mpeg',
    'audio/m4a',
    'audio/mp4',
    'audio/aac',
    'audio/x-m4a',
  ];

  if (allowedMimes.includes(file.mimetype) || file.mimetype.startsWith('audio/')) {
    cb(null, true);
  } else {
    cb(new ApiError(400, `Unsupported audio format: ${file.mimetype}. Use webm, wav, mp3, or ogg.`), false);
  }
};

export const uploadAudio = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
});

export const memoryUploadAudio = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
});
