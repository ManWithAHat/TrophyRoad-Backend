import { Router } from 'express';
import { authGuard } from '../middleware/authGuard.js';
import { uploadHandler } from '../middleware/uploadHandler.js';
import { uploadLimiter } from '../middleware/rateLimiter.js';
import { uploadMedia, deleteMedia } from '../controllers/mediaController.js';

const router = Router();

router.post('/upload', authGuard, uploadLimiter, uploadHandler, uploadMedia);
router.delete('/:id', authGuard, deleteMedia);

export default router;
