export const webOrigin = 'http://127.0.0.1:4173';
export const apiOrigin = 'http://127.0.0.1:3301';
export const apiBase = `${apiOrigin}/api/v1`;

const password = 'BrowserFixturePassword123!';
export const nurse = { email: 'e2e.nurse@brokenshire.edu.ph', password };
export const student = { email: 'e2e.student@brokenshire.edu.ph', password };

export function browserDatabaseUrl() {
  const url = new URL(process.env.BROWSER_DATABASE_URL ?? 'about:blank');
  if (url.protocol !== 'mysql:' || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    || !/^\/clinicka_browser_[a-f0-9]{12}_test$/.test(url.pathname)) {
    throw new Error('Browser tests require a disposable local database. Use npm run test:browser.');
  }
  return url.href;
}
