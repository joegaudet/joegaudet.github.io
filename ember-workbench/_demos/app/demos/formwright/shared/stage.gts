// The stage of an add-on picture: the form on a card, and its model next to it.
import type { TOC } from '@ember/component/template-only'
import '@ember-formwright/ember/theme.css'
import Frame from '../../../shared/frame.gts'
import Json from './json.gts'
import './stage.css'

const Stage: TOC<{
  Args: { label: string; model?: unknown }
  Element: HTMLDivElement
  Blocks: { default: [] }
}> = <template>
  <Frame @a="#6366f1" @at="#a9abf7" @label={{@label}} class="fa" data-fw-scheme="dark">
    <div class="fa-card" ...attributes>{{yield}}</div>
    {{#if @model}}
      <div class="fa-model">
        <p>The model, live</p>
        <Json @value={{@model}} @max={{0}} class="fa-json" />
      </div>
    {{/if}}
  </Frame>
</template>

export default Stage
