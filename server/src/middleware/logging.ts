import pino from 'pino';
import type { Request, Response, NextFunction } from 'express';

export const logger = pino({
  name: 'api-abuse-simulator',
  level: process.env.LOG_LEVEL ?? 'info',
  transport: process.env.NODE_ENV !== 'production'
    ? { target: 'pino-pretty', options: { colorize: true, ignore: 'pid,hostname' } }
    : undefined,
});

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();

  res.on('finish', () => {
    const ms = Date.now() - start;
    if (req.path.startsWith('/api/')) {
      logger.info({
        method: req.method,
        path: req.path,
        status: res.statusCode,
        ms,
        ip: req.ip,
      }, `${req.method} ${req.path} ${res.statusCode} ${ms}ms`);
    }
  });

  next();
}

export function errorHandler(err: Error, req: Request, res: Response, _next: NextFunction): void {
  logger.error({ err, method: req.method, path: req.path }, 'Unhandled error');
  res.status(500).json({ success: false, error: err.message ?? 'Internal server error' });
}
