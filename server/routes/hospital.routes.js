import { Router } from 'express';
import {
    listHospitals,
    getHospitalById,
    createHospital,
    updateHospital
} from '../controllers/hospitalController.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/', listHospitals);
router.get('/:id', getHospitalById);
router.post('/', authenticateToken, requireRole('hospital', 'admin'), createHospital);
router.put('/:id', authenticateToken, requireRole('hospital', 'admin'), updateHospital);

export default router;
