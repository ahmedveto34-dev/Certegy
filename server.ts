import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Session signing key: uses env secret if provided, otherwise ephemeral in-memory random bytes
const SESSION_SIGNING_KEY =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

// First-run claimed passcode hash (only used when process.env.APP_PASSCODE is unset/empty)
interface StoredPasscodeHash {
  saltHex: string;
  hashHex: string;
}

let claimedPasscodeHash: StoredPasscodeHash | null = null;
const revokedTokens = new Map<string, number>();

// Simple per-IP rate limiter for login attempts
interface RateEntry {
  count: number;
  resetAt: number;
}
const loginAttempts = new Map<string, RateEntry>();
const RATE_WINDOW_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 10;

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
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

function extractBearerToken(req: Request): string | null {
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

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  // Auth status endpoint (never exposes secrets or hashes)
  app.get('/api/auth/status', (req: Request, res: Response) => {
    const envPasscode = getEnvPasscode();
    const configured = Boolean(envPasscode || claimedPasscodeHash);
    const source = envPasscode ? 'env' : claimedPasscodeHash ? 'setup' : 'none';
    const token = extractBearerToken(req);
    const authenticated = configured && verifySessionToken(token);

    res.setHeader('Cache-Control', 'no-store');
    res.json({ configured, source, authenticated });
  });

  // One-time first-run passcode setup (permanently locked once claimed or when APP_PASSCODE env is set)
  app.post('/api/auth/setup', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');

    if (getEnvPasscode() || claimedPasscodeHash) {
      res.status(409).json({
        error: 'تم تعيين الرقم السري مسبقاً. يرجى تسجيل الدخول بالرقم السري الحالي.',
      });
      return;
    }

    const body = req.body as { passcode?: unknown; confirmPasscode?: unknown } | null;
    const passcode = typeof body?.passcode === 'string' ? body.passcode.trim() : '';
    const confirmPasscode =
      typeof body?.confirmPasscode === 'string' ? body.confirmPasscode.trim() : '';

    if (passcode.length < 4 || passcode.length > 128) {
      res.status(400).json({
        error: 'يجب أن يتكون الرقم السري من 4 أحرف أو أرقام على الأقل.',
      });
      return;
    }

    if (passcode !== confirmPasscode) {
      res.status(400).json({
        error: 'الرقم السري وتأكيده غير متطابقين.',
      });
      return;
    }

    try {
      const hashed = await hashPasscodeScrypt(passcode);
      // Atomic guard against concurrent setup requests
      if (getEnvPasscode() || claimedPasscodeHash) {
        res.status(409).json({
          error: 'تم تعيين الرقم السري مسبقاً. يرجى تسجيل الدخول.',
        });
        return;
      }
      claimedPasscodeHash = hashed;
      const token = createSessionToken();
      res.status(201).json({ token, configured: true });
    } catch {
      res.status(500).json({
        error: 'تعذر حفظ الرقم السري. يرجى المحاولة مرة أخرى.',
      });
    }
  });

  // Server-side passcode verification endpoint
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');

    const ip = getClientIp(req);
    const rate = checkRateLimit(ip);
    if (!rate.allowed) {
      res.status(429).json({
        error: `تم تجاوز عدد المحاولات المسموح به. يرجى الانتظار ${rate.retryAfterSec} ثانية.`,
      });
      return;
    }

    const envPasscode = getEnvPasscode();
    if (!envPasscode && !claimedPasscodeHash) {
      res.status(400).json({
        error: 'لم يتم إعداد الرقم السري بعد. يرجى تعيين رقم سري أولاً.',
      });
      return;
    }

    const body = req.body as { passcode?: unknown } | null;
    const passcode = typeof body?.passcode === 'string' ? body.passcode.trim() : '';

    if (!passcode || passcode.length > 128) {
      res.status(400).json({
        error: 'يرجى إدخال الرقم السري.',
      });
      return;
    }

    try {
      let valid = false;
      if (envPasscode) {
        // Configured APP_PASSCODE env secret always overrides any claimed fallback hash
        valid = timingSafeCompareStrings(passcode, envPasscode);
      } else if (claimedPasscodeHash) {
        valid = await verifyPasscodeScrypt(passcode, claimedPasscodeHash);
      }

      if (!valid) {
        recordFailedAttempt(ip);
        res.status(401).json({
          error: 'الرقم السري غير صحيح، يرجى المحاولة مرة أخرى.',
        });
        return;
      }

      clearFailedAttempts(ip);
      const token = createSessionToken();
      res.json({ token });
    } catch {
      res.status(500).json({
        error: 'حدث خطأ أثناء التحقق من الرقم السري.',
      });
    }
  });

  // Server-side logout / token revocation
  app.post('/api/auth/logout', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const token = extractBearerToken(req);
    const exp = parseTokenExpiry(token);
    if (token && exp !== null) {
      const now = Date.now();
      for (const [revokedToken, revokedExp] of revokedTokens) {
        if (now > revokedExp) revokedTokens.delete(revokedToken);
      }
      revokedTokens.set(token, exp);
    }
    res.json({ ok: true });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CertCraft server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
