// A link of the dashboard to a place that the demo does not have: a page of the app, or the host of
// the sample repository. It says where the link goes.
import type { TOC } from '@ember/component/template-only'
import { Popover } from '@ember-joinery/ember'

const is = (a: unknown, b: unknown) => a === b

const Elsewhere: TOC<{
  Args: { text: string; icon?: 'code' | 'editor' }
  Blocks: { default: [] }
}> = <template>
  <Popover as |pop|>
    <button
      type="button"
      class="bd-elsewhere"
      data-icon={{@icon}}
      aria-label={{if (is @icon "editor") @text}}
      {{pop.trigger}}
    >
      {{#if (is @icon "code")}}
        <svg class="bd-cl-icon" viewBox="0 0 24 24" aria-hidden="true"><path
            d="m8 7-5 5 5 5M16 7l5 5-5 5"
          /></svg>
        <span class="bd-cl-file">{{@text}}</span>
      {{else if (is @icon "editor")}}
        <svg class="bd-cl-icon" viewBox="0 0 24 24" aria-hidden="true"><path
            d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"
          /></svg>
      {{else}}{{@text}}{{/if}}
    </button>
    <pop.Content class="bd-where" @align="start" aria-label={{@text}}>
      <p>{{yield}}</p>
    </pop.Content>
  </Popover>
</template>

export default Elsewhere
