import { env } from '../config/env.js';

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  const status = err.status ?? err.statusCode ?? 500;
  const message = err.message ?? 'Internal Server Error';

  if (env.isDev) {
    console.error(err);
  }

  res.status(status).json({
    error: true,
    message,
    status,
    ...(env.isDev && { stack: err.stack }),
  });
}
