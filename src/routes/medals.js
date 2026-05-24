import { Router } from 'express';
import { authGuard } from '../middleware/authGuard.js';
import { listMyMedals, getMedal } from '../controllers/medalsController.js';

const router = Router();

router.get('/', authGuard, listMyMedals);
router.get('/:id', getMedal);

export default router;
