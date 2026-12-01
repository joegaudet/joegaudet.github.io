// Runs Lighthouse (mobile defaults) on the Workbench page. Fails below 95 for performance
// or accessibility. Start serve.mjs on port 4173 first.
import * as chromeLauncher from 'chrome-launcher';
import lighthouse from 'lighthouse';

const url = process.argv[2] ?? 'http://127.0.0.1:4173/ember-workbench/';
const chrome = await chromeLauncher.launch({ chromeFlags: ['--headless=new'] });
try {
  const { lhr } = await lighthouse(url, { port: chrome.port, output: 'json', logLevel: 'error' });
  let failed = false;
  for (const [id, cat] of Object.entries(lhr.categories)) {
    const score = Math.round(cat.score * 100);
    console.log(`${id}: ${score}`);
    if (['performance', 'accessibility'].includes(id) && score < 95) failed = true;
  }
  for (const audit of Object.values(lhr.audits)) {
    if (audit.score !== null && audit.score < 0.9 && audit.scoreDisplayMode !== 'informative') console.log(`  - ${audit.id}: ${audit.title}`);
  }
  process.exitCode = failed ? 1 : 0;
} finally {
  await chrome.kill();
}
