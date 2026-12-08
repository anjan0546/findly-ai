import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import app from './app.js';
import { orchestrator } from './orchestrator/orchestrator.js';

async function startServer() {
  try {
    await connectDB();
    app.listen(env.port, () => {
      console.log(`FINDLY AI server running on port ${env.port} (${env.nodeEnv})`);
      orchestrator.recoverPendingJobs();
    });
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
}

startServer();
