import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { ember, extensions } from '@embroider/vite'
import { babel } from '@rollup/plugin-babel'

// DEMOS_ONLY=truss builds the demos of one folder, for quick work on one tool.
const only = process.env.DEMOS_ONLY
const onlyPlugin = {
  name: 'demos-only',
  enforce: 'pre',
  transform: (code, id) =>
    only && id.endsWith('/app/main.ts') ? code.replace('./demos/**/', `./demos/${only}/**/`) : null,
}

/**
 * The packages that a demo uses for one or two components. Their index files bring in each component,
 * so the build must know that a module with no used export can go. CSS files stay.
 */
const OURS =
  /^@(ember-joinery|ember-lattice|dovetail-ts|scribe-ts|foreman-ts|ember-marquetry|ember-formwright|spline-ts)\//
const INSIDE = /node_modules\/\.pnpm\/@(ember-joinery|foreman-ts|ember-marquetry)/
const noSideEffects = {
  name: 'no-side-effects',
  enforce: 'pre',
  async resolveId(id, from, options) {
    if (!OURS.test(id) && !(id.startsWith('.') && INSIDE.test(from ?? ''))) return null
    const found = await this.resolve(id, from, { ...options, skipSelf: true })
    return found && !found.id.includes('.css') ? { ...found, moduleSideEffects: false } : found
  },
}

export default defineConfig({
  // The demos are served from ember-workbench.dev/demos/. scripts/pages.mjs makes a page for each.
  base: '/demos/',
  resolve: {
    // Some packages ask for an older Joinery. All of them work with the one of this app.
    dedupe: [
      '@ember-joinery/ember',
      '@ember-joinery/primitives',
      '@ember-joinery/formwright',
      '@ember-formwright/ember',
      '@ember-marquetry/core',
      '@ember-marquetry/ember',
      '@ember-marquetry/joinery',
      '@dovetail-ts/core',
      '@switchyard-ts/core',
      '@switchyard-ts/ember',
    ],
    alias: [
      // Biscuit's server package runs in the page of a demo.
      {
        find: /^(node:)?crypto$/,
        replacement: fileURLToPath(new URL('app/shared/node-crypto.ts', import.meta.url)),
      },
      // ember-source has these modules. A package can bring the old copy from npm with it, and with
      // two copies of the tracking code no screen updates.
      {
        find: /^@glimmer\/(tracking|validator|destroyable|env|manager|reference|runtime|owner)(\/.*)?$/,
        replacement: 'ember-source/@glimmer/$1$2/index.js',
      },
    ],
  },
  plugins: [noSideEffects, onlyPlugin, ember(), babel({ babelHelpers: 'runtime', extensions })],
  build: {
    outDir: process.env.DEMOS_OUT ?? 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1200,
  },
})
