import crypto from 'node:crypto';
import type { AuthUser, UserRole } from '@propertysphere/shared';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { withTransaction, type DbPool } from '../db/pool.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { conflict, unauthorized } from '../utils/errors.js';

const SELF_SIGNUP_ROLES = ['PROSPECTIVE_TENANT', 'OWNER', 'BROKER'] as const;

const signupSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
  fullName: z.string().min(2).max(120),
  phone: z.string().min(6).max(30).optional(),
  role: z.enum(SELF_SIGNUP_ROLES).default('PROSPECTIVE_TENANT'),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1).optional(),
});

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  phone: string | null;
  role: UserRole;
  is_active: boolean;
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function signAccessToken(user: AuthUser): string {
  return jwt.sign(
    { ...user, type: 'access' },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'] },
  );
}

function signRefreshToken(userId: string): string {
  return jwt.sign(
    { sub: userId, type: 'refresh', jti: crypto.randomUUID() },
    env.JWT_REFRESH_SECRET,
    { expiresIn: `${env.JWT_REFRESH_EXPIRES_DAYS}d` },
  );
}

function setAuthCookies(res: import('express').Response, accessToken: string, refreshToken: string): void {
  res.cookie('access_token', accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    maxAge: 15 * 60 * 1000,
  });
  res.cookie('refresh_token', refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    maxAge: env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
  });
}

export function createAuthRouter(db: DbPool): Router {
  const router = Router();

  router.post('/signup', validate({ body: signupSchema }), async (req, res, next) => {
    try {
      const { email, password, fullName, phone, role } = req.body as z.infer<typeof signupSchema>;
      const normalizedEmail = email.trim().toLowerCase();

      const existing = await db.query<{ id: string }>(
        'SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1',
        [normalizedEmail],
      );
      if (existing.rows.length > 0) {
        throw conflict('An account with this email already exists');
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const inserted = await db.query<Omit<UserRow, 'password_hash'>>(
        `INSERT INTO users (email, password_hash, full_name, phone, role)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, email, full_name, phone, role, is_active`,
        [normalizedEmail, passwordHash, fullName.trim(), phone ?? null, role],
      );

      const user = inserted.rows[0]!;
      res.status(201).json({
        user: {
          id: user.id,
          email: user.email,
          fullName: user.full_name,
          phone: user.phone,
          role: user.role,
        },
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/login', validate({ body: loginSchema }), async (req, res, next) => {
    try {
      const { email, password } = req.body as z.infer<typeof loginSchema>;
      const normalizedEmail = email.trim().toLowerCase();

      const result = await db.query<UserRow>(
        `SELECT id, email, password_hash, full_name, phone, role, is_active
         FROM users
         WHERE LOWER(email) = $1
         LIMIT 1`,
        [normalizedEmail],
      );

      const user = result.rows[0];
      if (!user || !user.is_active) {
        throw unauthorized('Invalid email or password');
      }

      const validPassword = await bcrypt.compare(password, user.password_hash);
      if (!validPassword) {
        throw unauthorized('Invalid email or password');
      }

      const authUser: AuthUser = {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
      };

      const accessToken = signAccessToken(authUser);
      const refreshToken = signRefreshToken(user.id);
      const expiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000);

      await db.query(
        `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
         VALUES ($1, $2, $3)`,
        [user.id, hashToken(refreshToken), expiresAt.toISOString()],
      );

      setAuthCookies(res, accessToken, refreshToken);
      res.status(200).json({
        user: authUser,
        accessToken,
        refreshToken,
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/refresh', validate({ body: refreshSchema }), async (req, res, next) => {
    try {
      const rawToken =
        (req.cookies?.refresh_token as string | undefined) ||
        (req.body as z.infer<typeof refreshSchema>).refreshToken;

      if (!rawToken) {
        throw unauthorized('Refresh token is required');
      }

      let decoded: { sub?: string; type?: string };
      try {
        decoded = jwt.verify(rawToken, env.JWT_REFRESH_SECRET) as { sub?: string; type?: string };
      } catch {
        throw unauthorized('Invalid or expired refresh token');
      }

      if (decoded.type !== 'refresh' || !decoded.sub) {
        throw unauthorized('Invalid refresh token');
      }

      const tokenHash = hashToken(rawToken);
      const rotated = await withTransaction(async (client) => {
        const tokenRow = await client.query<{ id: string; user_id: string }>(
          `SELECT id, user_id
           FROM refresh_tokens
           WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > NOW()
           LIMIT 1`,
          [tokenHash],
        );

        const existing = tokenRow.rows[0];
        if (!existing) {
          throw unauthorized('Refresh token has been revoked or expired');
        }

        await client.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1', [
          existing.id,
        ]);

        const userRes = await client.query<UserRow>(
          `SELECT id, email, full_name, role, is_active
           FROM users
           WHERE id = $1 AND is_active = TRUE
           LIMIT 1`,
          [existing.user_id],
        );

        const user = userRes.rows[0];
        if (!user) {
          throw unauthorized('User account is inactive');
        }

        const authUser: AuthUser = {
          id: user.id,
          email: user.email,
          fullName: user.full_name,
          role: user.role,
        };
        const newAccessToken = signAccessToken(authUser);
        const newRefreshToken = signRefreshToken(user.id);
        const expiresAt = new Date(
          Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
        );

        await client.query(
          `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
           VALUES ($1, $2, $3)`,
          [user.id, hashToken(newRefreshToken), expiresAt.toISOString()],
        );

        return { user: authUser, accessToken: newAccessToken, refreshToken: newRefreshToken };
      }, db);

      setAuthCookies(res, rotated.accessToken, rotated.refreshToken);
      res.status(200).json(rotated);
    } catch (error) {
      next(error);
    }
  });

  router.post('/logout', async (req, res, next) => {
    try {
      const rawToken =
        (req.cookies?.refresh_token as string | undefined) ||
        (typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : undefined);

      if (rawToken) {
        await db.query(
          'UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL',
          [hashToken(rawToken)],
        );
      }

      res.clearCookie('access_token');
      res.clearCookie('refresh_token');
      res.status(200).json({ message: 'Logged out' });
    } catch (error) {
      next(error);
    }
  });

  router.get('/me', authenticate, async (req, res, next) => {
    try {
      const result = await db.query<Omit<UserRow, 'password_hash'>>(
        `SELECT id, email, full_name, phone, role, is_active
         FROM users
         WHERE id = $1
         LIMIT 1`,
        [req.user!.id],
      );

      const user = result.rows[0];
      if (!user) {
        throw unauthorized('User not found');
      }

      res.status(200).json({
        user: {
          id: user.id,
          email: user.email,
          fullName: user.full_name,
          phone: user.phone,
          role: user.role,
        },
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
