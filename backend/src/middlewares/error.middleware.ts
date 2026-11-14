//emapanel/backend/src/middlewares/error.middleware.ts
import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';

export const errorHandler = (err: any, req: Request, res: Response, next: NextFunction) => {
  console.error('[Error Occurred]:', err);

  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      message: 'خطای اعتبارسنجی ورودی‌ها',
      errors: err.errors.map((e) => ({ field: e.path.join('.'), message: e.message })),
    });
  }

  const statusCode = err.statusCode || 400;
  return res.status(statusCode).json({
    success: false,
    message: err.message || 'خطای داخلی سرور رخ داده است.',
  });
};