import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb } from './db/client.js';

const config = loadConfig();
const { checkDb } = createDb(config.DATABASE_URL);

createApp({ checkDb }).listen(config.PORT, () => {
  console.log(`API prête sur http://localhost:${config.PORT}/api`);
});
