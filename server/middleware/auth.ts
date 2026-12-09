import type { NextFunction, Request, Response } from 'express';
import { userRepository } from '../repositories/userRepository.ts';

export interface AuthenticatedRequest extends Request {
  authUserId?: string;
  authTokenJti?: string;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ ok: false, error: 'Authentication required.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const verified = userRepository.verifySessionToken(token);
  if (!verified) {
    res.status(401).json({ ok: false, error: 'Invalid or expired session token.' });
    return;
  }
  req.authUserId = verified.userId;
  req.authTokenJti = verified.jti;
  next();
}
