import { Router } from 'express';
import { updateResponse } from '../controllers/responseController.js';
import { authenticateToken } from '../middleware/auth.js';

const router = Router();

router.patch('/:id', authenticateToken, updateResponse);

export default router;
