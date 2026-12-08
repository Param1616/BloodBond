import { Router } from 'express';
import {
    getStats,
    listUsers,
    toggleUserSuspension,
    deleteUser,
    listAllRequests,
    adminUpdateRequest,
    verifyHospital
} from '../controllers/adminController.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(authenticateToken, requireRole('admin'));

router.get('/stats', getStats);
router.get('/users', listUsers);
router.patch('/users/:id/suspend', toggleUserSuspension);
router.delete('/users/:id', deleteUser);
router.get('/requests', listAllRequests);
router.patch('/requests/:id', adminUpdateRequest);
router.patch('/hospitals/:id/verify', verifyHospital);

export default router;
