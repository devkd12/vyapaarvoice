import { createDatabase } from './db/database.js';
import { ensureInitialData } from './db/seed.js';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

const db = createDatabase();
ensureInitialData(db);

const app = createApp(db);

const server = app.listen(PORT, HOST, () => {
  console.log(`VyapaarVoice server listening on http://${HOST}:${PORT}`);
});

function shutdown() {
  console.log('Shutting down VyapaarVoice server...');
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
