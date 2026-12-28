// The two windows of Ana and Ben on one document. Both people are in this page.
import Component from '@glimmer/component'
import { registerDestructor } from '@ember/destroyable'
import { on } from '@ember/modifier'
import type Owner from '@ember/owner'
import type { DocHandle } from '@dovetail-ts/crdt'
import Frame from '../../../shared/frame.gts'
import { ANA, BEN, documentOf, link } from './pair.ts'
import './pair.css'

interface PairSignature {
  Args: {
    /** The accessible name of the demo. */
    label: string
    /** Writes the sample to the empty document. */
    seed: (handle: DocHandle) => void
    /** Puts the people in their places, before the windows show. */
    start?: (ana: DocHandle, ben: DocHandle) => void
  }
  Blocks: { default: [handle: DocHandle, name: string] }
}

export default class Pair extends Component<PairSignature> {
  readonly ana = documentOf(ANA)
  readonly ben = documentOf(BEN)
  readonly #caret: unknown
  #taken = false

  constructor(owner: Owner, args: PairSignature['Args']) {
    super(owner, args)
    args.seed(this.ana)
    const stop = link(this.ana, this.ben)
    args.start?.(this.ana, this.ben)
    this.#caret = this.ana.awareness.getLocalState()?.['cursor']
    registerDestructor(this, () => {
      stop()
      // The windows read their document while they go away.
      setTimeout(() => {
        this.ana.destroy()
        this.ben.destroy()
      })
    })
  }

  /** Ana takes her window: her caret of the start goes, and the editor shows the real one. */
  take = () => {
    if (this.#taken) return
    this.#taken = true
    const { awareness } = this.ana
    if (awareness.getLocalState()?.['cursor'] === this.#caret)
      awareness.setLocalStateField('cursor', null)
  }

  <template>
    <Frame @a="#12a877" @at="#7dcfb4" @label={{@label}} class="of">
      <div class="demo-room">
        <div class="demo-room-panes">
          <div role="group" aria-label="Window of Ana" {{on "focusin" this.take}}>
            <p class="demo-pane-name">Ana</p>
            {{yield this.ana "Ana"}}
          </div>
          <div role="group" aria-label="Window of Ben">
            <p class="demo-pane-name">Ben <span>A second person, simulated in this page</span></p>
            {{yield this.ben "Ben"}}
          </div>
        </div>
      </div>
    </Frame>
  </template>
}
