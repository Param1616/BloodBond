import { Router } from 'express';
import {
    searchDonors,
    getDonorById,
    getMyDonorProfile,
    upsertMyDonorProfile,
    updateMyAvailability,
    getMyResponseHistory
} from '../controllers/donorController.js';
import { authenticateToken, optionalAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/', optionalAuth, searchDonors);
router.get('/me', authenticateToken, requireRole('donor'), getMyDonorProfile);
router.put('/me', authenticateToken, requireRole('donor'), upsertMyDonorProfile);
router.patch('/me/availability', authenticateToken, requireRole('donor'), updateMyAvailability);
router.get('/me/responses', authenticateToken, requireRole('donor'), getMyResponseHistory);
router.get('/:id', optionalAuth, getDonorById);

export default router;
