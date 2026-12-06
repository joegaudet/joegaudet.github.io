// joinery.mjs: the Joinery parts of the Workbench app (joinery-parts.css).
//
// The app's own controls (Install app, Open in Claude Code, App settings, the comment tools) are
// Joinery parts: the same markup and classes as the components of @ember-joinery/ember render
// (`jn-button jn-button-variant-outline jn-button-size-sm`, `jn-dropdown-menu-item`,
// `jn-dialog-content`, …). The bundle is a static page with no Ember build, so it takes the
// compiled CSS of those parts, not their Glimmer code: `workbench-tree joinery --from DIR` reads
// dist/joinery.css and dist/tokens.css of a Joinery checkout (run `node build-css.mjs` in
// packages/ember first) and writes the rules of the parts below.
//
// Joinery's tokens share names with the skillsaw runtime (--accent, --muted, --border), so the
// file sets them on `.wb-jn`, the class of each root of the app's controls, never on :root. The
// primary colour and the focus ring are the ember accent of the Workbench livery. Joinery's dark
// rules match `.dark *`: app.js puts `dark` on each `.wb-jn` root in the dark theme.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** The parts the app uses. A top-level rule of the joinery layer is kept when its selector names one. */
export const PARTS = ['jn-button', 'jn-dropdown-menu', 'jn-dialog', 'jn-badge', 'jn-kbd', 'jn-separator']
/** Rules of other parts whose selector also names a kept part. */
const SKIP = /jn-(button-group|sidebar|command-dialog|rtl-flip)/

/** The ember accent of ember-workbench/site.css, as the primary colour and the ring. */
const LIVERY = {
  light: { primary: '#c2410c', 'primary-foreground': '#ffffff', ring: '#c2410c' },
  dark: { primary: '#fb923c', 'primary-foreground': '#1c1917', ring: '#fb923c' },
}

/** The top-level blocks of a CSS text: [prelude, body] for a block, [statement, null] for `@x;`. */
export function blocks(css) {
  const out = []
  let i = 0
  const n = css.length
  while (i < n) {
    while (i < n && /\s/.test(css[i])) i++
    if (i >= n) break
    if (css.startsWith('/*', i)) {
      const end = css.indexOf('*/', i + 2)
      i = end === -1 ? n : end + 2
      continue
    }
    let j = i
    let quote = ''
    while (j < n) {
      const c = css[j]
      if (quote) {
        if (c === '\\') j++
        else if (c === quote) quote = ''
      } else if (c === '"' || c === "'") quote = c
      else if (c === '{' || c === ';') break
      j++
    }
    if (j >= n) break
    if (css[j] === ';') {
      out.push([css.slice(i, j).trim(), null])
      i = j + 1
      continue
    }
    let depth = 1
    let k = j + 1
    quote = ''
    while (k < n && depth) {
      const c = css[k]
      if (quote) {
        if (c === '\\') k++
        else if (c === quote) quote = ''
      } else if (c === '"' || c === "'") quote = c
      else if (c === '/' && css[k + 1] === '*') {
        const end = css.indexOf('*/', k + 2)
        k = end === -1 ? n : end + 1
      } else if (c === '{') depth++
      else if (c === '}') depth--
      k++
    }
    out.push([css.slice(i, j).trim(), css.slice(j + 1, k - 1)])
    i = k
  }
  return out
}

const wanted = (prelude) => PARTS.some((p) => prelude.includes(`.${p}`)) && !SKIP.test(prelude)

/** The token block of tokens.css (`:root` and `.dark`), moved onto `.wb-jn`. */
function tokens(text) {
  const out = []
  for (const [prelude, body] of blocks(text)) {
    if (body === null) continue
    if (prelude === ':root') out.push(`.wb-jn {${body}}`)
    else if (prelude === '.dark') out.push(`.wb-jn.dark, .dark .wb-jn {${body}}`)
  }
  if (out.length !== 2) throw new Error('tokens.css has no :root and .dark blocks')
  const set = (sel, vars) => `${sel} {\n${Object.entries(vars).map(([k, v]) => `  --${k}: ${v};`).join('\n')}\n}`
  out.push(set('.wb-jn', LIVERY.light), set('.wb-jn.dark, .dark .wb-jn', LIVERY.dark))
  return out.join('\n')
}

/**
 * The CSS of the parts, from the dist folder of a Joinery checkout's @ember-joinery/ember package:
 * the tokens on `.wb-jn`, the `@property` rules and keyframes the parts use, and their rules in
 * `@layer joinery`. The layer is below the page's own unlayered styles, as in a Joinery app.
 */
export function joineryParts(dist, source = '') {
  const css = readFileSync(join(dist, 'joinery.css'), 'utf8')
  const kept = []
  let layer = null
  const head = []
  for (const [prelude, body] of blocks(css)) {
    if (prelude === '@layer joinery') layer = body
    else if (body === null) continue
    else if (prelude.startsWith('@property --tw-')) head.push(`${prelude} {${body}}`)
    else if (prelude.startsWith('@keyframes ')) head.push(`${prelude} {${body}}`)
    else if (prelude === '@layer properties') head.push(`${prelude} {${body}}`)
  }
  if (layer === null) throw new Error(`${dist}/joinery.css has no @layer joinery`)
  for (const [prelude, body] of blocks(layer)) if (body !== null && wanted(prelude)) kept.push(`  ${prelude} {${body}}`)
  if (!kept.length) throw new Error('no rule of the parts in joinery.css')
  const used = new Set(kept.join('\n').match(/--tw-[\w-]+/g) ?? [])
  const anim = new Set(kept.join('\n').match(/animation(?:-name)?:\s*([\w-]+)/g)?.map((m) => m.split(/:\s*/)[1]) ?? [])
  const headKept = head.filter((h) => {
    const prop = /^@property (--tw-[\w-]+)/.exec(h)?.[1]
    if (prop) return used.has(prop)
    const kf = /^@keyframes ([\w-]+)/.exec(h)?.[1]
    if (kf) return anim.has(kf) || kept.join('\n').includes(kf)
    return true
  })
  const body = [
    `/* The Joinery parts of the Workbench app: ${PARTS.join(', ')}.`,
    `   Generated by \`node workbench-tree.mjs joinery\` from @ember-joinery/ember${source ? ` (${source})` : ''}. Do not edit it.`,
    '   Joinery: MIT License, Copyright (c) 2026 Joe Gaudet. Tailwind CSS: MIT License. */',
    tokens(readFileSync(join(dist, 'tokens.css'), 'utf8')),
    ...headKept,
    '@layer joinery {',
    ...kept,
    '}',
    '',
  ].join('\n')
  if (/@import|url\(\s*["']?(?!data:)/i.test(body)) throw new Error('the parts load a file: they must not')
  return body
}

/** The commit of a git checkout, for the header of the file. */
export function headOf(dir) {
  const head = join(dir, '.git', 'HEAD')
  if (!existsSync(head)) return ''
  const ref = readFileSync(head, 'utf8').trim()
  if (!ref.startsWith('ref: ')) return ref.slice(0, 12)
  const file = join(dir, '.git', ref.slice(5))
  return existsSync(file) ? readFileSync(file, 'utf8').trim().slice(0, 12) : ''
}

export const hashOf = (text) => createHash('sha256').update(text).digest('hex').slice(0, 12)
