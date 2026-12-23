const { appendFileSync } = require('node:fs');

const mailLog = process.env.BROWSER_MAIL_LOG;
if (!mailLog) throw new Error('Start the test API through npm run test:browser.');

// The app's no-SMTP mode logs verification links. Capture only that message
// in the temporary sandbox and avoid printing the link to the test reporter.
const write = process.stdout.write.bind(process.stdout);
process.stdout.write = (chunk, ...args) => {
  const mail = String(chunk).match(/\[EMAIL LOG\] To: ([^\r\n]+)\r?\nSubject: [^\r\n]+\r?\n(Verification URL): (https?:\/\/[^\s\x1b]+)/);
  if (!mail) return write(chunk, ...args);
  appendFileSync(mailLog, `${JSON.stringify({ email: mail[1], label: mail[2], url: mail[3] })}\n`);
  const callback = args.at(-1);
  if (typeof callback === 'function') queueMicrotask(callback);
  return true;
};

require('../apps/api/dist/main.js');
