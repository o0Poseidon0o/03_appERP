import { Request, Response, NextFunction } from 'express';

interface RateEntry {
  count: number;
  resetAt: number;
}

const getClientIp = (req: Request): string => {
  const xff = (req.headers['x-forwarded-for'] as string) || '';
  if (xff) {
    return xff.split(',')[0].trim();
  }
  return (req.headers['x-real-ip'] as string) || req.ip || req.socket?.remoteAddress || 'unknown';
};

/**
 * Bộ giới hạn tần suất request theo IP (chống dò mật khẩu brute-force khi triển khai VPS Internet).
 */
export const createRateLimiter = (options: {
  windowMs: number;
  maxRequests: number;
  message: string;
}) => {
  const store = new Map<string, RateEntry>();

  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [ip, entry] of store.entries()) {
      if (entry.resetAt <= now) store.delete(ip);
    }
  }, Math.max(60_000, options.windowMs));
  cleanup.unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const ip = getClientIp(req);
    const now = Date.now();
    const existing = store.get(ip);

    if (!existing || existing.resetAt <= now) {
      store.set(ip, { count: 1, resetAt: now + options.windowMs });
      return next();
    }

    if (existing.count >= options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        status: 'fail',
        message: options.message,
      });
    }

    existing.count += 1;
    return next();
  };
};

// Tối đa 20 lần đăng nhập / 15 phút mỗi IP
export const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
  message: 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng đợi 15 phút rồi thử lại!',
});

// Tối đa 5 lần yêu cầu quên mật khẩu / 15 phút mỗi IP
export const forgotPasswordRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 5,
  message: 'Quá nhiều yêu cầu khôi phục mật khẩu từ IP này. Vui lòng thử lại sau 15 phút!',
});
