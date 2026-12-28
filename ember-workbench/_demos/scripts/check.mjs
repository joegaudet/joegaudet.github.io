// Checks the build: each demo starts with no error, says that it is ready, asks no other host for a
// file, has no sideways scroll on a phone, starts again on Reset, and is in the size budget.
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { chromium } from 'playwright'

const BUDGET = 650 * 1024
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', process.env.DEMOS_OUT ?? 'dist')
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
}

const server = createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://x').pathname)
  if (path === '/') return response.writeHead(200, { 'content-type': 'text/html' }).end('<body>')
  let file = join(root, path.replace(/^\/demos\//, '/'))
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
  if (!existsSync(file)) return response.writeHead(404).end()
  response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' })
  createReadStream(file).pipe(response)
})
await new Promise(done => server.listen(0, '127.0.0.1', done))
const origin = `http://127.0.0.1:${server.address().port}`
const browser = await chromium.launch(
  process.env.CHROME ? { executablePath: process.env.CHROME } : {},
)
// node scripts/check.mjs truss checks the demos of one folder.
const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8')).filter(
  ({ name }, index, all) =>
    all.findIndex(other => other.name === name) === index &&
    (!process.argv[2] || name.split('/')[0] === process.argv[2]),
)
const failures = []

for (const { name } of manifest) {
  const problems = []
  let size = 0
  const files = []
  for (const width of [1040, 390]) {
    const page = await browser.newPage({ viewport: { width, height: width === 390 ? 780 : 600 } })
    page.on('pageerror', error => problems.push(`${width}: ${error}`))
    page.on('console', message => {
      if (message.type() === 'error' && !/ERR_|Failed to load/.test(message.text()))
        problems.push(`${width}: ${message.text()}`)
    })
    page.on('request', request => {
      const { host, protocol } = new URL(request.url())
      if (!protocol.startsWith('http') || request.url().startsWith(origin)) return
      if (!/^fonts\.(googleapis|gstatic)\.com$/.test(host)) problems.push(`${width}: asks ${host}`)
    })
    let counting = width === 1040
    page.on('response', response => {
      if (counting && /\.(js|css|wasm)$/.test(response.url())) files.push(response.body())
    })
    await page.goto(origin)
    // The page of the test does what live-demos/embed.js does.
    const ready = await page.evaluate(
      src =>
        new Promise(done => {
          const frame = document.createElement('iframe')
          frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0'
          let times = 0
          addEventListener('message', event => {
            if (event.data?.wb === 'ready' && times++ === 0) done(true)
          })
          setTimeout(() => done(false), 20000)
          frame.src = src
          document.body.append(frame)
        }),
      `${origin}/demos/${name}/`,
    )
    if (!ready) problems.push(`${width}: not ready in 20 seconds`)
    counting = false
    for (const body of await Promise.all(files.splice(0))) size += gzipSync(body).length
    await page.waitForTimeout(300)
    const frame = page.frames()[1]
    await page.evaluate(() => {
      const send = message =>
        document.querySelector('iframe').contentWindow.postMessage(message, '*')
      send({ wb: 'full', on: true })
      send({ wb: 'reset' })
    })
    await page.waitForTimeout(300)
    const found = await frame.evaluate(() => ({
      wide: document.scrollingElement.scrollWidth - innerWidth,
      empty: !document.querySelector('#demo')?.innerText.trim(),
    }))
    if (found.wide > 0) problems.push(`${width}: ${found.wide}px too wide`)
    if (found.empty) problems.push(`${width}: empty after Reset`)
    await page.close()
  }
  if (size > BUDGET) problems.push(`${Math.round(size / 1024)} kB is more than the budget`)
  console.log(`${problems.length ? 'FAIL' : 'ok  '} ${name} ${Math.round(size / 1024)} kB`)
  for (const problem of problems) console.log(`     ${problem.slice(0, 300)}`)
  if (problems.length) failures.push(name)
}
await browser.close()
server.close()
if (failures.length) {
  console.error(`${failures.length} of ${manifest.length} demos fail.`)
  process.exitCode = 1
}
