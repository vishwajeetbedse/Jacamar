import type { RequestHandler } from 'express';

export function rejectPublicStateAccess(publicMode: boolean): RequestHandler {
  return (_req, res, next) => {
    if (publicMode) {
      res.status(403).json({
        error: 'Saved data is disabled in public mode.',
        code: 'PUBLIC_MODE_READ_ONLY',
      });
      return;
    }
    next();
  };
}
