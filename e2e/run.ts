import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { apiBase, apiOrigin, browserDatabaseUrl, webOrigin } from './settings';
import { seedBrowserFixtures } from './seed';

function run(bin: string, args: string[], cwd = process.cwd()) {
  const executable = createRequire(resolve(cwd, 'package.json')).resolve(bin);
  const result = spawnSync(process.execPath, [executable, ...args], { cwd, stdio: 'inherit' });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

async function main() {
  const mysqlUrl = process.env.TEST_DATABASE_URL;
  if (!mysqlUrl) throw new Error('Set TEST_DATABASE_URL to your local MySQL test server before running browser tests.');
  const url = new URL(mysqlUrl);
  const database = `clinicka_browser_${randomBytes(6).toString('hex')}_test`;
  url.pathname = `/${database}`;
  process.env.BROWSER_DATABASE_URL = url.href;
  const datasourceUrl = browserDatabaseUrl();
  const sandbox = mkdtempSync(resolve(tmpdir(), 'clinicka-browser-'));
  Object.assign(process.env, {
    DATABASE_URL: datasourceUrl,
    BROWSER_MAIL_LOG: resolve(sandbox, 'mail.jsonl'),
    PORT: new URL(apiOrigin).port,
    API_PREFIX: 'api/v1',
    CORS_ORIGIN: webOrigin,
    FRONTEND_URL: webOrigin,
    PUBLIC_API_URL: apiOrigin,
    VITE_API_URL: apiBase,
    JWT_SECRET: randomBytes(32).toString('hex'),
    JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
    JWT_EXPIRES_IN: '15m',
    JWT_REFRESH_EXPIRES_IN: '1h',
    PRIVATE_STORAGE_DRIVER: 'local',
    PRIVATE_STORAGE_ROOT: resolve(sandbox, 'files'),
    PRIVATE_STORAGE_RETENTION_DAYS: '0',
    SMTP_HOST: '',
    SMTP_USER: '',
    SMTP_PASS: '',
    SMTP_FROM: '',
    THROTTLE_LIMIT: '300',
  });

  const prisma = new PrismaClient({ datasourceUrl });
  try {
    process.exitCode = run('prisma/build/index.js', ['migrate', 'deploy', '--schema', 'prisma/schema.prisma']);
    if (process.exitCode) return;
    await seedBrowserFixtures();
    process.exitCode = run('@nestjs/cli/bin/nest.js', ['build'], resolve('apps/api'));
    if (process.exitCode) return;
    process.exitCode = run('@playwright/test/cli', ['test', ...process.argv.slice(2)]);
  } finally {
    try {
      // The identifier is generated above, never taken from the supplied URL.
      await prisma.$executeRawUnsafe(`DROP DATABASE IF EXISTS \`${database}\``);
    } finally {
      await prisma.$disconnect();
      rmSync(sandbox, { recursive: true, force: true });
    }
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Browser test runner failed');
  process.exitCode = 1;
});
