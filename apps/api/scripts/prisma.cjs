const { spawnSync } = require('node:child_process');
const { dirname, resolve } = require('node:path');

const manifest = require.resolve('prisma/package.json');
const cli = resolve(dirname(manifest), require(manifest).bin.prisma);
const env = { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? 'file:./dev.db' };
const args = process.argv.slice(2);

function run(args, input) {
  const result = spawnSync(process.execPath, [cli, ...args], {
    env, input, stdio: [input === undefined ? 'inherit' : 'pipe', 'inherit', 'inherit'],
  });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

// Sous Windows, Prisma 6.12 peut échouer à migrer un fichier SQLite pas encore créé.
// L’ouvrir avec un PRAGMA en lecture seule crée le fichier sans modifier les lignes existantes.
if (process.platform === 'win32' && args[0] === 'migrate' && args[1] === 'deploy') {
  const flags = args.slice(2);
  const schema = flags.some((arg) => arg === '--schema' || arg.startsWith('--schema='))
    ? flags : ['--schema', 'prisma/schema.prisma', ...flags];
  const initialized = run(['db', 'execute', '--stdin', ...schema], 'PRAGMA user_version;');
  if (initialized) process.exit(initialized);
}
process.exitCode = run(args);
