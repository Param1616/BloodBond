import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { register, login, logout, me, updateMe, requestWalletNonce, verifyWalletSignature } from '../controllers/authController.js';
import { authenticateToken, optionalAuth } from '../middleware/auth.js';

const router = Router();

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: process.env.NODE_ENV === 'test' ? 1000 : 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please try again later.' }
});

router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.post('/logout', logout);
router.get('/me', authenticateToken, me);
router.put('/me', authenticateToken, updateMe);
router.post('/wallet/nonce', authLimiter, requestWalletNonce);
router.post('/wallet/verify', authLimiter, optionalAuth, verifyWalletSignature);

export default router;
