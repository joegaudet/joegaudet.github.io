// The frames of the live demos and the large view of a picture (ember-workbench/live-demos/), with a
// small page and a small demo in place of the real ones.
import { expect, test, type Page } from '@playwright/test';

const PAGE = `<!doctype html><meta name="viewport" content="width=device-width">
<link rel="stylesheet" href="/ember-workbench/footer/landing.css"><link rel="stylesheet" href="/ember-workbench/live-demos/embed.css">
<body><div class="wb-page"><div class="stage" role="img" aria-label="A drawing"><div class="in14">
<div class="fg" style="height:600px"><p id="drawing">The drawing</p></div><span class="tg" style="left:20px;top:20px">a tag</span></div></div>
<div class="pics"><figure class="pic"><div><img src="/ember-workbench/one.svg" alt="A picture" width="500" height="300"></div></figure>
<figure class="pic"><div><a href="/ember-workbench/spline/made.html"><img src="/ember-workbench/one.svg" alt="A page" width="500" height="300"></a></div></figure>
<figure class="pic"><a href="/ember-workbench/spline/made.html"><div><img src="/ember-workbench/one.svg" alt="Linked" width="500" height="300"></div><figcaption>The guide</figcaption></a></figure></div>
<a href="/ember-workbench/one.svg"><img src="/ember-workbench/one.svg" alt="A recording" width="300" height="200"></a></div>
<script type="module" src="/ember-workbench/live-demos/embed.js"></script>`;
const DEMO = `<!doctype html><button onclick="n.textContent=+n.textContent+1">Add</button><b id="n">0</b><script>
const say=wb=>parent.postMessage({wb},'*');addEventListener('pointerdown',()=>say('used'));
addEventListener('message',e=>{if(e.data.wb==='reset')n.textContent=0;if(e.data.wb==='full')document.documentElement.toggleAttribute('data-full',e.data.on)});say('ready')</script>`;

async function open(page: Page, { demo = DEMO, manifest = true } = {}) {
  const html = (body: string) => ({ contentType: 'text/html', body });
  await page.route('**/ember-workbench/spline/', (route) => route.fulfill(html(PAGE)));
  await page.route('**/made.html', (route) => route.fulfill(html('<h1>The page</h1><button>Go</button>')));
  await page.route('**/one.svg', (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="840"><rect width="1400" height="840" fill="teal"/></svg>' }));
  await page.route('**/demos/manifest.json', (route) =>
    manifest ? route.fulfill({ json: [{ name: 'spline', title: 'Spline demo', page: 'spline', replaces: '.stage .fg' }, { name: 'spline/linked', title: 'Linked demo', page: 'spline', width: 3000, replaces: "img[alt='Linked']" }] }) : route.fulfill({ status: 404 }));
  await page.route('**/demos/spline/linked/', (route) => route.fulfill(html(demo)));
  await page.route('**/demos/spline/', (route) => route.fulfill(html(demo)));
  await page.goto('/ember-workbench/spline/');
}
/** Clicks "Add", at the top left of the demo. Playwright's own click misses in a frame with a CSS zoom. */
async function add(page: Page) {
  const box = (await page.locator('.wbd[data-demo=spline] iframe').boundingBox())!;
  await page.mouse.click(box.x + 20, box.y + 16);
}
const demo = (page: Page) => page.frameLocator('.wbd[data-demo=spline] iframe');

test('a demo takes the place of its drawing, in the same box', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await expect(page.locator('.wbd-live[data-demo=spline]')).toBeVisible();
  const [a, b] = [await page.locator('.fg').boundingBox(), await page.locator('.wbd[data-demo=spline] iframe').boundingBox()];
  for (const side of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(a![side] - b![side])).toBeLessThan(1.5);
  await expect(page.locator('.stage')).toHaveAttribute('role', 'group');
});

test('the full size keeps the state of the demo, and Escape goes back to the page', async ({ page }) => {
  for (const width of [1440, 1250, 1000]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    await expect(page.locator('.wbd-live[data-demo=spline]')).toBeVisible();
    await add(page);
    await expect(page.locator('.stage')).toHaveClass(/wbd-used/);
    const open_ = page.getByRole('button', { name: /Open at the full size: Spline/ });
    await open_.click();
    await expect(page.locator('dialog:modal')).toHaveCount(1);
    await expect(demo(page).locator('#n')).toHaveText('1');
    const box = await page.locator('.wbd[data-demo=spline] iframe').boundingBox();
    expect(Math.round(box!.width)).toBe(Math.min(1440, width - 48));
    await page.getByRole('button', { name: 'Close' }).focus();
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog:modal')).toHaveCount(0);
    await expect(open_).toBeFocused();
    await expect(demo(page).locator('#n')).toHaveText('1');
  }
});

test('Reset starts the demo again, and the tags come back', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await demo(page).getByRole('button', { name: 'Add' }).click();
  await page.getByRole('button', { name: 'Start the demo again' }).click();
  await expect(demo(page).locator('#n')).toHaveText('0');
  await expect(page.locator('.stage')).not.toHaveClass(/wbd-used/);
});

test('the drawing stays when a demo does not start, or when there are no demos', async ({ page }) => {
  await open(page, { demo: '<script>throw new Error("no")</script>' });
  await page.waitForTimeout(500);
  await expect(page.locator('#drawing')).toBeVisible();
  await expect(page.locator('.wbd-live[data-demo=spline]')).toHaveCount(0);
  await open(page, { manifest: false });
  await expect(page.locator('#drawing')).toBeVisible();
  await expect(page.locator('.wbd')).toHaveCount(0);
});

test('on a phone a demo loads when a person opens it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await open(page);
  await expect(page.locator('.wbd-docked .wbd-text')).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page.locator('.wbd[data-demo=spline] iframe')).toHaveCount(0);
  await page.locator('.wbd-docked .wbd-text').click();
  await expect(page.locator('.wbd-live[data-demo=spline]')).toBeVisible();
  expect((await page.locator('.wbd[data-demo=spline] iframe').boundingBox())!.width).toBe(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('a picture with no demo opens at its full size', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await open(page);
  const button = page.getByRole('button', { name: /Open at the full size: A picture/ });
  await button.click();
  const large = page.locator('.wbd-picture img');
  await expect(large).toBeVisible();
  expect((await large.boundingBox())!.width).toBeGreaterThan(1300);
  await page.keyboard.press('Escape');
  await expect(page.locator('.wbd-picture')).toHaveCount(0);
  await expect(button).toBeFocused();
  await page.getByRole('img', { name: 'A picture' }).click();
  await expect(large).toBeVisible();
  await page.keyboard.press('Escape');
  // A link to the file of a picture opens the picture in the page.
  await page.getByRole('img', { name: 'A recording' }).click();
  await expect(large).toBeVisible();
  await expect(page).toHaveURL(/spline\/$/);
});

test('a picture of a page opens the page itself', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await open(page);
  await page.getByRole('img', { name: 'A page' }).click();
  const made = page.frameLocator('dialog:modal iframe');
  await expect(made.getByText('The page')).toBeVisible();
  await made.getByRole('button').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog:modal')).toHaveCount(0);
  await expect(page).toHaveURL(/spline\/$/);
});

test('a demo in a link opens, and does not follow the link', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1600 });
  await open(page);
  await expect(page.locator('.wbd-live[data-demo="spline/linked"]')).toBeVisible();
  await page.getByRole('button', { name: /Open at the full size: Linked/ }).click();
  await expect(page.locator('dialog:modal')).toHaveCount(1);
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('dialog:modal')).toHaveCount(0);
  await expect(page).toHaveURL(/spline\/$/);
  // The picture is less than the width of the demo, so a click on it opens it.
  const box = (await page.locator('.wbd[data-demo="spline/linked"]').boundingBox())!;
  await page.mouse.click(box.x + 100, box.y + 100);
  await expect(page.locator('dialog:modal')).toHaveCount(1);
  await page.mouse.click(4, 800);
  await expect(page.locator('dialog:modal')).toHaveCount(0);
  await page.getByText('The guide').click();
  await expect(page).toHaveURL(/made\.html$/);
});
