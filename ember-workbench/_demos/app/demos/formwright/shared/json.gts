// The model of a form as JSON, with the colours of the drawings. It reads the tracked fields, so it
// changes with each key.
import type { TOC } from '@ember/component/template-only'

type Plain = string | number | boolean | null | Plain[] | { [key: string]: Plain }

const PART = /("(?:[^"\\]|\\.)*")|(-?\d+(?:\.\d+)?|true|false|null)|([^"\d\-tfn]+|.)/g

const parts = (value: unknown, max = 60) =>
  [...compact(value as Plain, max).matchAll(PART)].map(([text, string, number]) => ({
    text,
    kind: string ? 't' : number ? 'n' : '',
  }))

/** JSON with two spaces. An object that fits in `max` characters is on one line. */
function compact(value: Plain, max: number, indent = ''): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  const flat = JSON.stringify(value, null, 1).replace(/\n\s*/g, ' ')
  if (indent && flat.length <= max) return flat
  const inner = `${indent}  `
  const list = Array.isArray(value)
  const rows = list
    ? value.map(item => compact(item, max, inner))
    : Object.entries(value).map(
        ([key, item]) => `${JSON.stringify(key)}: ${compact(item, max, inner)}`,
      )
  const [open, close] = list ? ['[', ']'] : ['{', '}']
  return rows.length
    ? `${open}\n${inner}${rows.join(`,\n${inner}`)}\n${indent}${close}`
    : open + close
}

const eq = (a: string, b: string) => a === b

const Json: TOC<{ Args: { value: unknown; max?: number }; Element: HTMLPreElement }> = <template>
  <pre ...attributes>{{#each (parts @value @max) as |part|}}{{#if (eq part.kind "t")}}<i
          class="t"
        >{{part.text}}</i>{{else if (eq part.kind "n")}}<i
          class="n"
        >{{part.text}}</i>{{else}}{{part.text}}{{/if}}{{/each}}</pre>
</template>

export default Json
