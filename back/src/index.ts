import { createApp } from './app.js';
import { listenHost, loadConfig } from './config.js';
import { createDb } from './db/client.js';

const config = loadConfig();
const { db, checkDb } = createDb(config.DATABASE_URL);

createApp({ db, checkDb, config }).listen(config.PORT, listenHost(config), () => {
  console.log(`API prête sur http://localhost:${config.PORT}/api`);
});
