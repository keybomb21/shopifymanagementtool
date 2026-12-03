import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

const sources = {
  '/': 'web/index.html',
  '/styles.css': 'web/styles.css',
  '/app.js': 'web/app.js',
  '/accounts.js': 'web/accounts.js',
  '/products.js': 'web/products.js',
  '/csv.js': 'web/csv.js',
  '/notifications.js': 'web/notifications.js',
  '/changelog.js': 'web/changelog.js',
  '/profiles.js': 'web/profiles.js',
  '/marketing.js': 'web/marketing.js',
  '/dashboard.js': 'web/dashboard.js',
  '/motion.js': 'web/motion.js',
  '/shelfrelay.svg': 'web/public/shelfrelay.svg'
};

const assets = Object.fromEntries(await Promise.all(
  Object.entries(sources).map(async ([route, file]) => [route, await readFile(file, 'utf8')])
));
assets['/fonts/inter-latin.woff2'] = await readFile('web/public/fonts/inter-latin.woff2', 'base64');
assets['/fonts/OFL-Inter.txt'] = await readFile('web/public/fonts/OFL-Inter.txt', 'utf8');
const worker = await readFile('server/worker.js', 'utf8');
await mkdir('dist/server', { recursive: true });
await writeFile('dist/server/index.js', worker + '\nexport default createWorker(' + JSON.stringify(assets) + ');\n');
await copyFile('web/products.js', 'dist/server/products.js');
await copyFile('server/qa-team.js', 'dist/server/qa-team.js');
await copyFile('server/notifications.js', 'dist/server/notifications.js');
await copyFile('server/changelog.js', 'dist/server/changelog.js');
