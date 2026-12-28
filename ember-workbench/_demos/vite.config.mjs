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

export default defineConfig({
  // The demos are served from ember-workbench.dev/demos/. scripts/pages.mjs makes a page for each.
  base: '/demos/',
  resolve: {
    alias: [
      // ember-source has these modules. A package can bring the old copy from npm with it, and with
      // two copies of the tracking code no screen updates.
      {
        find: /^@glimmer\/(tracking|validator|destroyable|env|manager|reference|runtime|owner)(\/.*)?$/,
        replacement: 'ember-source/@glimmer/$1$2/index.js',
      },
    ],
  },
  plugins: [onlyPlugin, ember(), babel({ babelHelpers: 'runtime', extensions })],
  build: { outDir: process.env.DEMOS_OUT ?? 'dist', emptyOutDir: true, chunkSizeWarningLimit: 1200 },
})
