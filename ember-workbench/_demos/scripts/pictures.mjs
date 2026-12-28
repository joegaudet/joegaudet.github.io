// Makes the still picture of a demo, for the page that shows it: a picture in a repo must look the same
// as the first view of its demo. It needs a build of the demos. The file is a
// PNG, or a JPEG when the name ends with .jpg.
//   node scripts/pictures.mjs truss/models 1440x900 ../../../truss/docs/site/screens/models.jpg [scale]
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const [name, size, out, scale = '1'] = process.argv.slice(2)
const [width, height] = size.split('x').map(Number)
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', process.env.DEMOS_OUT ?? 'dist')
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://x').pathname)
  if (path === '/') return response.writeHead(200, { 'content-type': 'text/html' }).end('<body>')
  let file = join(root, path.replace(/^\/demos\//, '/'))
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
  if (!existsSync(file)) return response.writeHead(404).end()
  response.writeHead(200, {
    'content-type': types[extname(file)] ?? 'application/octet-stream',
  })
  createReadStream(file).pipe(response)
})
await new Promise(done => server.listen(0, '127.0.0.1', done))
const origin = `http://127.0.0.1:${server.address().port}`
const browser = await chromium.launch(
  process.env.CHROME ? { executablePath: process.env.CHROME } : {},
)
const page = await browser.newPage({
  viewport: { width, height },
  deviceScaleFactor: Number(scale),
})
// With no way to Google Fonts, FONT_CSS is a file with the @font-face rules.
if (process.env.FONT_CSS)
  await page.route('https://fonts.googleapis.com/**', route =>
    route.fulfill({ path: process.env.FONT_CSS, contentType: 'text/css' }),
  )
await page.goto(origin)
await page.evaluate(
  src =>
    new Promise(done => {
      addEventListener('message', event => event.data?.wb === 'ready' && done())
      const frame = document.createElement('iframe')
      frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0'
      frame.src = src
      document.body.append(frame)
    }),
  `${origin}/demos/${name}/`,
)
await page.waitForTimeout(1500)
await page.screenshot({
  path: out,
  ...(out.endsWith('.jpg') && { type: 'jpeg', quality: 86 }),
})
await browser.close()
server.close()
