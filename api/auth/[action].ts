import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

type VercelRequest = IncomingMessage & {
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
};

// Session signing key: uses env secret if provided, otherwise ephemeral in-memory random bytes
const SESSION_SIGNING_KEY =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const RATE_WINDOW_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 10;
const MAX_BODY_BYTES = 16 * 1024;

interface StoredPasscodeHash {
  saltHex: string;
  hashHex: string;
}

interface RateEntry {
  count: number;
  resetAt: number;
}

let claimedPasscodeHash: StoredPasscodeHash | null = null;
const revokedTokens = new Map<string, number>();
const loginAttempts = new Map<string, RateEntry>();

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function getClientIp(req: VercelRequest): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= MAX_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearFailedAttempts(ip: string): void {
  loginAttempts.delete(ip);
}

function getEnvPasscode(): string | null {
  const raw = process.env.APP_PASSCODE;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function hashPasscodeScrypt(passcode: string): Promise<StoredPasscodeHash> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16);
    crypto.scrypt(passcode, salt, 64, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve({
        saltHex: salt.toString('hex'),
        hashHex: derivedKey.toString('hex'),
      });
    });
  });
}

function verifyPasscodeScrypt(
  passcode: string,
  stored: StoredPasscodeHash
): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const salt = Buffer.from(stored.saltHex, 'hex');
    const expected = Buffer.from(stored.hashHex, 'hex');
    crypto.scrypt(passcode, salt, 64, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      if (derivedKey.length !== expected.length) {
        resolve(false);
        return;
      }
      resolve(crypto.timingSafeEqual(derivedKey, expected));
    });
  });
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function createSessionToken(): string {
  const payload = {
    jti: crypto.randomBytes(16).toString('hex'),
    iat: Date.now(),
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

function extractBearerToken(req: VercelRequest): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

function parseTokenExpiry(token: string | null): number | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(encodedPayload)
    .digest('base64url');

  if (!timingSafeCompareStrings(providedSig, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as { exp?: unknown };
    if (typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return null;
    }
    return parsed.exp;
  } catch {
    return null;
  }
}

function verifySessionToken(token: string | null): boolean {
  if (!token || revokedTokens.has(token)) return false;
  return parseTokenExpiry(token) !== null;
}

async function readJsonBody(req: VercelRequest): Promise<Record<string, unknown> | null> {
  if (Buffer.isBuffer(req.body)) {
    try {
      const parsed = JSON.parse(req.body.toString('utf8'));
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  return new Promise((resolve) => {
    let raw = '';
    let size = 0;
    req.on('data', (chunk: Buffer | string) => {
      size += typeof chunk === 'string' ? Buffer.byteLength(chunk) : chunk.length;
      if (size > MAX_BODY_BYTES) {
        resolve(null);
        return;
      }
      raw += chunk.toString();
    });
    req.on('end', () => {
      if (!raw.trim()) {
        resolve(null);
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        resolve(parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null);
      } catch {
        resolve(null);
      }
    });
    req.on('error', () => resolve(null));
  });
}

function resolveAction(req: VercelRequest): string {
  const queryAction = req.query?.action;
  if (typeof queryAction === 'string' && queryAction.length > 0) {
    return queryAction;
  }
  if (Array.isArray(queryAction) && queryAction[0]) {
    return queryAction[0];
  }
  const urlPath = (req.url || '').split('?')[0];
  const segments = urlPath.split('/').filter(Boolean);
  return segments[segments.length - 1] || '';
}

export default async function handler(
  req: VercelRequest,
  res: ServerResponse
): Promise<void> {
  const action = resolveAction(req);
  const method = (req.method || 'GET').toUpperCase();

  if (action === 'status' && method === 'GET') {
    const envPasscode = getEnvPasscode();
    const configured = Boolean(envPasscode || claimedPasscodeHash);
    const source = envPasscode ? 'env' : claimedPasscodeHash ? 'setup' : 'none';
    const token = extractBearerToken(req);
    const authenticated = configured && verifySessionToken(token);
    sendJson(res, 200, { configured, source, authenticated });
    return;
  }

  if (action === 'setup' && method === 'POST') {
    if (getEnvPasscode() || claimedPasscodeHash) {
      sendJson(res, 409, {
        error: 'تم تعيين الرقم السري مسبقاً. يرجى تسجيل الدخول بالرقم السري الحالي.',
      });
      return;
    }

    const body = await readJsonBody(req);
    const passcode = typeof body?.passcode === 'string' ? body.passcode.trim() : '';
    const confirmPasscode =
      typeof body?.confirmPasscode === 'string' ? body.confirmPasscode.trim() : '';

    if (passcode.length < 4 || passcode.length > 128) {
      sendJson(res, 400, {
        error: 'يجب أن يتكون الرقم السري من 4 أحرف أو أرقام على الأقل.',
      });
      return;
    }

    if (passcode !== confirmPasscode) {
      sendJson(res, 400, {
        error: 'الرقم السري وتأكيده غير متطابقين.',
      });
      return;
    }

    try {
      const hashed = await hashPasscodeScrypt(passcode);
      if (getEnvPasscode() || claimedPasscodeHash) {
        sendJson(res, 409, {
          error: 'تم تعيين الرقم السري مسبقاً. يرجى تسجيل الدخول.',
        });
        return;
      }
      claimedPasscodeHash = hashed;
      const token = createSessionToken();
      sendJson(res, 201, { token, configured: true });
    } catch {
      sendJson(res, 500, {
        error: 'تعذر حفظ الرقم السري. يرجى المحاولة مرة أخرى.',
      });
    }
    return;
  }

  if (action === 'login' && method === 'POST') {
    const ip = getClientIp(req);
    const rate = checkRateLimit(ip);
    if (!rate.allowed) {
      sendJson(res, 429, {
        error: `تم تجاوز عدد المحاولات المسموح به. يرجى الانتظار ${rate.retryAfterSec} ثانية.`,
      });
      return;
    }

    const envPasscode = getEnvPasscode();
    if (!envPasscode && !claimedPasscodeHash) {
      sendJson(res, 400, {
        error: 'لم يتم إعداد الرقم السري بعد. يرجى تعيين رقم سري أولاً.',
      });
      return;
    }

    const body = await readJsonBody(req);
    const passcode = typeof body?.passcode === 'string' ? body.passcode.trim() : '';

    if (!passcode || passcode.length > 128) {
      sendJson(res, 400, { error: 'يرجى إدخال الرقم السري.' });
      return;
    }

    try {
      let valid = false;
      if (envPasscode) {
        valid = timingSafeCompareStrings(passcode, envPasscode);
      } else if (claimedPasscodeHash) {
        valid = await verifyPasscodeScrypt(passcode, claimedPasscodeHash);
      }

      if (!valid) {
        recordFailedAttempt(ip);
        sendJson(res, 401, {
          error: 'الرقم السري غير صحيح، يرجى المحاولة مرة أخرى.',
        });
        return;
      }

      clearFailedAttempts(ip);
      const token = createSessionToken();
      sendJson(res, 200, { token });
    } catch {
      sendJson(res, 500, {
        error: 'حدث خطأ أثناء التحقق من الرقم السري.',
      });
    }
    return;
  }

  if (action === 'logout' && method === 'POST') {
    const token = extractBearerToken(req);
    const exp = parseTokenExpiry(token);
    if (token && exp !== null) {
      const now = Date.now();
      for (const [revokedToken, revokedExp] of revokedTokens) {
        if (now > revokedExp) revokedTokens.delete(revokedToken);
      }
      revokedTokens.set(token, exp);
    }
    sendJson(res, 200, { ok: true });
    return;
  }

  sendJson(res, 405, { error: 'Method not allowed' });
}
