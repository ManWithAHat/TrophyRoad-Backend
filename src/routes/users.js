import { Router } from 'express';
import { authGuard } from '../middleware/authGuard.js';
import { getMe, updateMe, getUserByUsername } from '../controllers/usersController.js';
import { getUserMedals } from '../controllers/medalsController.js';

const router = Router();

router.get('/me', authGuard, getMe);
router.put('/me', authGuard, updateMe);
router.get('/:username', getUserByUsername);
router.get('/:username/medals', getUserMedals);

export default router;
