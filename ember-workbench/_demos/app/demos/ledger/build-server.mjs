// Makes server.js: the Node demo server of the Ledger repository (examples/rewards/node, on
// @ledger-ts/server), with the shims of its demo app, so it runs in a browser. The Vite build of the
// demos has no shims for node:crypto and node:async_hooks, so the server comes as one ready file.
//
//   node app/demos/ledger/build-server.mjs <the ledger repository> <a folder with esbuild in it>
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'

const [repository, tools] = process.argv.slice(2).map(path => resolve(path))
const { build } = createRequire(join(tools, 'package.json'))('esbuild')
const app = join(repository, 'examples/rewards/app')
const shim = name => join(app, 'src/shims', name)

await build({
  stdin: {
    resolveDir: app,
    contents: `import '${shim('globals.ts')}'
      export { DemoServer } from 'rewards-demo-node/server'
      export { dovetailPublisher } from '@ledger-ts/server'`,
  },
  outfile: join(import.meta.dirname, 'server.js'),
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  legalComments: 'none',
  banner: {
    js: '// Made by build-server.mjs from the MIT packages of Ledger and Scribe. Do not edit.',
  },
  alias: {
    'node:crypto': shim('node-crypto.ts'),
    crypto: shim('node-crypto.ts'),
    'node:async_hooks': shim('async-hooks.ts'),
    async_hooks: shim('async-hooks.ts'),
    buffer: join(app, 'node_modules/buffer/index.js'),
  },
})
