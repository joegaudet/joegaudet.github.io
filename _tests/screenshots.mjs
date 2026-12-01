// Saves full-page screenshots of the Workbench page and the homepage, at desktop and phone
// width, in light and dark. Start a server on port 4173 first (the test config does this).
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const base = process.env.BASE_URL ?? 'http://127.0.0.1:4173';
const out = process.argv[2] ?? 'out';
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
for (const [pageName, path] of [['workbench', '/ember-workbench/'], ['home', '/']]) {
  for (const [size, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 375, height: 812 }]]) {
    for (const scheme of ['light', 'dark']) {
      const page = await browser.newPage({ viewport, colorScheme: scheme, deviceScaleFactor: size === 'phone' ? 2 : 1 });
      await page.goto(base + path, { waitUntil: 'networkidle' });
      // Lazy images load only near the viewport; scroll through once.
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); }
        window.scrollTo(0, 0);
      });
      await page.evaluate(() => document.querySelectorAll('img[loading=lazy]').forEach((i) => (i.loading = 'eager')));
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${out}/${pageName}-${size}-${scheme}.png`, fullPage: true });
      await page.close();
    }
  }
}
await browser.close();
