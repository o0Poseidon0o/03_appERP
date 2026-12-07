import { Router } from 'express';
import { login, forgotPassword, changePassword } from '../controllers/auth.controller';
import { protect } from '../middlewares/authMiddleware';
import { loginRateLimiter, forgotPasswordRateLimiter } from '../middlewares/rateLimitMiddleware';

const router = Router();

router.post('/login', loginRateLimiter, login);
router.post('/forgot-password', forgotPasswordRateLimiter, forgotPassword);

// Cần đăng nhập mới đổi pass được -> Thêm protect vào giữa
router.post('/change-password', protect, changePassword);

export default router;