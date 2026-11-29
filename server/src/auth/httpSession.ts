import type { Request, Response } from 'express';
import {
  extractBearerToken,
  formatClearedSessionCookie,
  formatSessionCookie,
  parseCookieHeader,
  resolveSessionCookieName,
  type PersistedSessionRecord,
} from './sessionManager.js';
import { lobbyManager } from '../lobby/lobbyManager.js';

export function isSecureRequest(req: Request): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string' && forwardedProto.split(',')[0].trim() === 'https') {
    return true;
  }
  return Boolean(req.secure);
}

export function isCrossOriginRequest(req: Request): boolean {
  if (process.env.CROSS_SITE_COOKIES === 'true') {
    return true;
  }
  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  if (!originHeader) {
    return req.headers['x-client-transport'] === 'cross-origin';
  }
  try {
    const originHost = new URL(originHeader).host.toLowerCase();
    const requestHost = (req.get('host') || '').toLowerCase();
    return Boolean(requestHost && originHost && originHost !== requestHost);
  } catch {
    return false;
  }
}

export function resolveClientRole(req: Request): string | undefined {
  const headerRole = req.headers['x-client-role'];
  if (typeof headerRole === 'string' && (headerRole === 'tv' || headerRole === 'smartphone')) {
    return headerRole;
  }
  const bodyRole = req.body?.clientRole;
  if (bodyRole === 'tv' || bodyRole === 'smartphone') {
    return bodyRole;
  }
  return undefined;
}

export function extractSessionToken(req: Request, cookieName: string): string | undefined {
  const bearer = extractBearerToken(req.headers.authorization);
  if (bearer) return bearer;
  const cookies = parseCookieHeader(req.headers.cookie);
  return cookies[cookieName];
}

export function resolveRequestSession(req: Request): {
  cookieName: string;
  clientRole?: string;
  rawToken?: string;
  valid: boolean;
  session?: PersistedSessionRecord;
  reason?: 'missing' | 'not_found' | 'expired' | 'revoked';
} {
  const clientRole = resolveClientRole(req);
  const cookieName = resolveSessionCookieName(clientRole);
  const rawToken = extractSessionToken(req, cookieName);
  const verified = lobbyManager.sessionManager.verifySessionToken(rawToken);
  return {
    cookieName,
    clientRole,
    rawToken,
    valid: verified.valid,
    session: verified.session,
    reason: verified.reason,
  };
}

export function attachSessionCredentials(
  req: Request,
  res: Response,
  rawSessionToken: string,
  options: { clientRole?: string; alwaysIncludeHeader?: boolean } = {}
): void {
  const cookieName = resolveSessionCookieName(options.clientRole ?? resolveClientRole(req));
  const secure = isSecureRequest(req);
  const crossSite = isCrossOriginRequest(req);

  res.setHeader(
    'Set-Cookie',
    formatSessionCookie(rawSessionToken, {
      maxAgeSeconds: lobbyManager.sessionManager.getTtlSeconds(),
      secure,
      crossSite,
      cookieName,
    })
  );

  if (
    options.alwaysIncludeHeader ||
    crossSite ||
    req.headers['x-client-transport'] === 'cross-origin'
  ) {
    res.setHeader('X-Session-Token', rawSessionToken);
  }
}

export function clearSessionCookie(
  req: Request,
  res: Response,
  clientRole?: string
): void {
  const cookieName = resolveSessionCookieName(clientRole ?? resolveClientRole(req));
  res.setHeader(
    'Set-Cookie',
    formatClearedSessionCookie(isSecureRequest(req), isCrossOriginRequest(req), cookieName)
  );
}
