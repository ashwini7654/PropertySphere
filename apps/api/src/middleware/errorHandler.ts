import { ERROR_CODES, type ApiErrorResponse } from '@propertysphere/shared';
import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors.js';

interface PgErrorLike {
  code?: string;
  constraint?: string;
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const requestId = req.requestId;

  if (err instanceof AppError) {
    const body: ApiErrorResponse = {
      error: {
        code: err.code,
        message: err.message,
        requestId,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    };
    res.status(err.statusCode).json(body);
    return;
  }

  if (err instanceof ZodError) {
    const body: ApiErrorResponse = {
      error: {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Validation failed',
        requestId,
        details: err.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
    };
    res.status(400).json(body);
    return;
  }

  const pgErr = err as PgErrorLike | null;
  if (pgErr && typeof pgErr.code === 'string') {
    if (pgErr.code === '23P01') {
      res.status(409).json({
        error: {
          code: ERROR_CODES.CONFLICT,
          message: 'Operation conflicts with an existing active lease or schedule',
          requestId,
        },
      } satisfies ApiErrorResponse);
      return;
    }

    if (pgErr.code === '23505') {
      res.status(409).json({
        error: {
          code: ERROR_CODES.CONFLICT,
          message: 'A conflicting unique or active record already exists',
          requestId,
        },
      } satisfies ApiErrorResponse);
      return;
    }

    if (pgErr.code === '23503' || pgErr.code === '22P02') {
      res.status(400).json({
        error: {
          code: ERROR_CODES.BAD_REQUEST,
          message: 'Invalid reference or identifier format',
          requestId,
        },
      } satisfies ApiErrorResponse);
      return;
    }
  }

  if (process.env.NODE_ENV !== 'test') {
    console.error(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'error',
        requestId,
        message: err instanceof Error ? err.message : 'Unknown error',
      }),
    );
  }

  res.status(500).json({
    error: {
      code: ERROR_CODES.INTERNAL_ERROR,
      message: 'An unexpected error occurred',
      requestId,
    },
  } satisfies ApiErrorResponse);
}
