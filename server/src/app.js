import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import authRoutes from './routes/authRoutes.js';
import orgRoutes from './routes/orgRoutes.js';
import itemRoutes from './routes/itemRoutes.js';
import matchRoutes from './routes/matchRoutes.js';
import claimRoutes from './routes/claimRoutes.js';
import demoRoutes from './routes/demoRoutes.js';
import recoveryRoutes from './routes/recoveryRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import { UPLOADS_DIR } from './middleware/uploadMiddleware.js';
import { notFoundHandler, errorHandler } from './middleware/errorMiddleware.js';

const app = express();

app.use(
  cors({
    origin: env.clientUrl,
    credentials: true,
  })
);
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/api/v1/health', (_req, res) => {
  res.json({
    success: true,
    data: {
      service: 'findly-ai-server',
      status: 'ok',
      timestamp: new Date().toISOString(),
    },
  });
});

app.use('/uploads', express.static(UPLOADS_DIR));

app.use('/api/v1/orgs', orgRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/items', itemRoutes);
app.use('/api/items', itemRoutes);
app.use('/api/v1/matches', matchRoutes);
app.use('/api/matches', matchRoutes);
app.use('/api/v1/claims', claimRoutes);
app.use('/api/claims', claimRoutes);
app.use('/api/v1/demo', demoRoutes);
app.use('/api/demo', demoRoutes);
app.use('/api/v1/recovery', recoveryRoutes);
app.use('/api/recovery', recoveryRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/notifications', notificationRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
