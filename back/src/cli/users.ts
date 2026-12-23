import { stdin, stdout } from 'node:process';
import { createUser, setPassword } from '../auth/users.js';
import { loadConfig } from '../config.js';
import { createDb } from '../db/client.js';

// Gestion des comptes par Maël (création hors inscription, changement de mot de passe). Le mot de passe est lu au clavier, masqué :
// jamais en argument (visible dans l'historique et `ps`) ni dans les logs.
const USAGE = 'Usage : users <create|password> <email>';

const ENTER = new Set(['\r', '\n']);
const CTRL_C = '\u0003';
const BACKSPACE = new Set(['\u007f', '\b']);

/** Lit une saisie en mode brut, sans aucun écho dans le terminal. */
function askHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    let value = '';
    const cleanup = () => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');
    };
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (ENTER.has(char)) {
          cleanup();
          return resolve(value);
        }
        if (char === CTRL_C) {
          cleanup();
          return reject(new Error('Annulé.'));
        }
        value = BACKSPACE.has(char) ? value.slice(0, -1) : value + char;
      }
    };
    stdout.write(question);
    stdin.setRawMode(true);
    stdin.setEncoding('utf8');
    stdin.on('data', onData);
    stdin.resume();
  });
}

async function askNewPassword() {
  const password = await askHidden('Mot de passe : ');
  if ((await askHidden('Confirmer : ')) !== password) throw new Error('Les deux saisies diffèrent.');
  return password;
}

async function main() {
  const [command, email] = process.argv.slice(2);
  if (!email || (command !== 'create' && command !== 'password')) throw new Error(USAGE);
  if (!stdin.isTTY) throw new Error('À lancer dans un terminal : le mot de passe est demandé au clavier.');

  const password = await askNewPassword();
  const { db, pool } = createDb(loadConfig().DATABASE_URL);
  try {
    if (command === 'create') {
      const user = await createUser(db, email, password);
      console.log(`Compte créé : ${user.email}`);
    } else if (await setPassword(db, email, password)) {
      console.log('Mot de passe changé, sessions ouvertes fermées.');
    } else {
      throw new Error('Aucun compte avec cet email.');
    }
  } finally {
    await pool.end();
  }
}

main().catch((err: unknown) => {
  // Message court : ZodError → liste des problèmes, sinon le message seul (jamais le mot de passe).
  const issues = (err as { issues?: { message: string }[] }).issues;
  console.error(issues ? issues.map((i) => i.message).join(', ') : (err as Error).message);
  process.exitCode = 1;
});
