import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { geocodeCity, getMapEntities } from '../controllers/mapController.js';

const router = Router();

const geocodeLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: process.env.NODE_ENV === 'test' ? 1000 : 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many location searches. Please wait a moment.' }
});

router.get('/geocode', geocodeLimiter, geocodeCity);
router.get('/entities', getMapEntities);

export default router;
