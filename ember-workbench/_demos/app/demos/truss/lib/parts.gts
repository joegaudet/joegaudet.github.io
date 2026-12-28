// Small parts that the four screens share.
import type { TOC } from '@ember/component/template-only'

export const Banner: TOC<{
  Args: { title: string }
  Blocks: { default: []; actions: [] }
}> = <template>
  <div class="ts-banner">
    <strong>{{@title}}</strong>
    <p>{{yield}}</p>
    <div class="r ts-gap">{{yield to="actions"}}</div>
  </div>
</template>

export const Head: TOC<{
  Args: { crumb: string; title: string; text: string }
  Blocks: { default: [] }
}> = <template>
  <header class="ts-head">
    <div>
      <p class="ts-crumb">{{@crumb}}</p>
      <h1>{{@title}}</h1>
      <p class="ts-sub">{{@text}}</p>
    </div>
    <div class="r ts-gap">{{yield}}</div>
  </header>
</template>

export const Card: TOC<{
  Args: { title: string }
  Element: HTMLElement
  Blocks: { default: []; end: [] }
}> = <template>
  <section class="ts-card" aria-label={{@title}} ...attributes>
    <div class="r sb ts-hd"><h2>{{@title}}</h2>{{yield to="end"}}</div>
    {{yield}}
  </section>
</template>

export type Tone = 'ok' | 'bad' | 'warn'

export const Callout: TOC<{
  Args: { tone: Tone; title: string }
  Element: HTMLElement
  Blocks: { default: [] }
}> = <template>
  <div class="ts-callout" data-tone={{@tone}} role="status" ...attributes>
    <b>{{@title}}</b>
    {{yield}}
  </div>
</template>
