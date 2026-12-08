import { Router } from 'express';
import {
    createRequest,
    listRequests,
    getMyRequests,
    getRequestById,
    updateRequest,
    updateRequestStatus,
    deleteRequest
} from '../controllers/requestController.js';
import {
    respondToRequest,
    getRequestResponses
} from '../controllers/responseController.js';
import { authenticateToken, optionalAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/', optionalAuth, listRequests);
router.get('/my', authenticateToken, getMyRequests);
router.post('/', authenticateToken, requireRole('recipient', 'hospital', 'admin'), createRequest);
router.get('/:id', optionalAuth, getRequestById);
router.put('/:id', authenticateToken, updateRequest);
router.patch('/:id/status', authenticateToken, updateRequestStatus);
router.delete('/:id', authenticateToken, deleteRequest);

// Donor responses nested under request
router.post('/:id/respond', authenticateToken, requireRole('donor', 'hospital'), respondToRequest);
router.get('/:id/responses', authenticateToken, getRequestResponses);

export default router;
