import express from 'express';
import cors from 'cors';
import morgan from 'morgan';

import { env } from './config/env.js';
import { defaultLimiter } from './middleware/rateLimiter.js';
import { errorHandler } from './middleware/errorHandler.js';

import usersRouter from './routes/users.js';
import achievementsRouter from './routes/achievements.js';
import medalsRouter from './routes/medals.js';
import mediaRouter from './routes/media.js';

const app = express();

// CORS — allow frontend dev server
app.use(cors({ origin: 'http://localhost:5173', credentials: true }));

// Request logging in development
if (env.isDev) {
  app.use(morgan('dev'));
}

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Global rate limiter
app.use(defaultLimiter);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API routes
app.use('/api/users', usersRouter);
app.use('/api/achievements', achievementsRouter);
app.use('/api/medals', medalsRouter);
app.use('/api/media', mediaRouter);

// 404 fallback
app.use((req, res) => {
  res.status(404).json({ error: true, message: 'Route not found', status: 404 });
});

// Global error handler
app.use(errorHandler);

export default app;
