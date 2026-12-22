import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// ../.env fournit TEST_DATABASE_URL en local ; une variable déjà définie n'est pas écrasée.
const envFile = new URL('../.env', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: ['./src/test/global-setup.ts'],
    // Les tests sur base partagent sport_suivi_test : un fichier à la fois.
    fileParallelism: false,
  },
});
