// The picture of an issue: the stack of a browser error, the backend error of the same trace, and the
// code links of the release.
import Component from '@glimmer/component'
import { on } from '@ember/modifier'
import { Input, NativeSelect } from '@ember-joinery/ember'
import Frame from '../../../shared/frame.gts'
import { EDITORS, isEditor } from '../bd/editor-links.ts'
import Elsewhere from '../bd/elsewhere.gts'
import { CARD_ERROR_FRAMES, DECLINED_FRAMES, releaseOf } from '../bd/failed-order.ts'
import { settings } from '../bd/settings.ts'
import StackView, { type StackCause } from '../bd/stack-view.gts'
import '../bd/bd.css'
import './style.css'

const MESSAGE = 'Your card was declined.'
const RAW = `CardError: ${MESSAGE}\n    at placeOrder (app/checkout/checkout.ts:88:11)`
const CAUSES: StackCause[] = [
  {
    service: 'shop-api',
    release: '1.2',
    releaseCode: releaseOf('shop-api'),
    type: 'Stripe::CardError',
    message: MESSAGE,
    frames: DECLINED_FRAMES,
  },
]
const COMMIT = 'https://github.com/alder/shop/commit/3f9a2c1d8e7b6a5c4d3e2f1a0b9c8d7e6f5a4b3c'

export default class IssueDemo extends Component {
  readonly release = releaseOf('shop-web')

  constructor(owner: ConstructorParameters<typeof Component>[0], args: object) {
    super(owner, args)
    settings.reset()
  }

  setEditor = (id: string) => {
    if (isEditor(id)) settings.editor = id
  }

  setRoot = (event: Event) => (settings.root = (event.target as HTMLInputElement).value)

  <template>
    <Frame @a="#23994c" @at="#86c79d" @label="The stack of an issue" class="bd bd-16 is">
      <StackView
        @type="CardError"
        @message={{MESSAGE}}
        @frames={{CARD_ERROR_FRAMES}}
        @raw={{RAW}}
        @service="shop-web"
        @release="1.2"
        @releaseCode={{this.release}}
        @causes={{CAUSES}}
      />
      <aside class="bd-code-links" aria-labelledby="is-links">
        <h2 id="is-links">Code links</h2>
        <dl class="bd-kv">
          <dt>Repository</dt><dd>github.com/alder/shop</dd>
          <dt>Commit</dt><dd><Elsewhere @text="3f9a2c1">The link opens the commit of the release on
              GitHub. The shop is a sample, so there is no page at
              <code>{{COMMIT}}</code></Elsewhere></dd>
          <dt>Path map</dt><dd>app/ → web/src/</dd>
        </dl>
        <p class="bd-muted">The repository and the commit come from the release 1.2. The editor and
          its folder are your choice in this browser.</p>
        <label class="bd-code-setting">Editor
          <NativeSelect @value={{settings.editor}} @onValueChange={{this.setEditor}} as |s|>
            {{#each EDITORS as |editor|}}
              <s.Option @value={{editor.id}}>{{editor.name}}</s.Option>
            {{/each}}
          </NativeSelect>
        </label>
        <label class="bd-code-setting">Editor folder
          <Input
            placeholder="/Users/you/alder/shop"
            autocomplete="off"
            spellcheck="false"
            value={{settings.root}}
            {{on "input" this.setRoot}}
          />
        </label>
        <p class="bd-muted is-hint">{{if
            settings.choice
            "Each file now has a link that opens it in your editor."
            "Type a folder, and each file gets a link to your editor."
          }}</p>
      </aside>
    </Frame>
  </template>
}
