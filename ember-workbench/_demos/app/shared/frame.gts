import { htmlSafe } from '@ember/template'
import type { TOC } from '@ember/component/template-only'

const colours = (a: string, at: string) => htmlSafe(`--a:${a};--at:${at};container-type:normal`)

/**
 * The box of each demo. It has the classes of the drawings of the landing pages (`.wb-page .fg`), so
 * a demo can use the same class names as the drawing that it replaces, and its colours.
 */
const Frame: TOC<{
  Args: { a: string; at: string; label: string }
  Element: HTMLElement
  Blocks: { default: [] }
}> = <template>
  <div class="wb-page demo-page" style={{colours @a @at}}>
    <main class="fg demo-frame" aria-label={{@label}} ...attributes>{{yield}}</main>
  </div>
</template>

export default Frame
