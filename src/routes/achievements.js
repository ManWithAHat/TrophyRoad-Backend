import { Router } from 'express';
import { authGuard } from '../middleware/authGuard.js';
import {
  listAchievements,
  createAchievement,
  getAchievement,
  updateAchievement,
  deleteAchievement,
  completeAchievement,
  addStravaLink,
} from '../controllers/achievementsController.js';

const router = Router();

router.use(authGuard);

router.get('/', listAchievements);
router.post('/', createAchievement);
router.get('/:id', getAchievement);
router.put('/:id', updateAchievement);
router.delete('/:id', deleteAchievement);
router.patch('/:id/complete', completeAchievement);
router.post('/:id/strava', addStravaLink);

export default router;
