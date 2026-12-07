import { Request, Response, NextFunction } from 'express';
import { getSystemConfig } from '../services/systemConfig.service';

const DEFAULT_AGENT_SECRET = '@Towa2026!#Secure_Agent_998811_AbCdEf';

/**
 * Middleware bảo mật cho Windows/Ubuntu Agent đồng bộ cấu hình phần cứng/phần mềm.
 * Tự động đọc AGENT_SECRET_KEY mới nhất từ cấu hình động (Web UI SuperAdmin) hoặc .env.
 */
export const verifyAgentSecret = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const clientSecret =
      (req.headers['x-agent-secret-key'] as string) ||
      (req.headers['x-api-key'] as string);

    const cfg = await getSystemConfig();
    const expectedSecret =
      cfg.agentSecretKey ||
      process.env.AGENT_SECRET_KEY ||
      process.env.AGENT_API_KEY ||
      DEFAULT_AGENT_SECRET;

    if (!clientSecret || clientSecret !== expectedSecret) {
      console.warn(
        `[SECURITY] Từ chối request đồng bộ Agent trái phép từ IP: ${req.ip} (${req.originalUrl})`
      );
      return res.status(403).json({
        status: 'fail',
        message: 'Forbidden: Invalid or missing X-Agent-Secret-Key!',
      });
    }

    next();
  } catch (error) {
    next(error);
  }
};
