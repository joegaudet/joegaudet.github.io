// The chat of the order: a Foreman session. The thread is small, so the desk draws it itself.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { on } from '@ember/modifier'
import { modifier } from 'ember-modifier'
import type Owner from '@ember/owner'
import { registerDestructor } from '@ember/destroyable'
import { Button } from '@ember-joinery/ember'
import type { ChatTurn } from '@foreman-ts/ember'
import { hasCuts, talkAbout, type Talk } from './script-agent.ts'
import type { Desk } from './store.ts'

const isUser = (turn: ChatTurn) => turn.author === 'user'

export default class Assistant extends Component<{ Args: { desk: Desk } }> {
  @tracked talk: Talk | null = null
  @tracked draft = ''
  /** The orders whose offer a person answered. */
  @tracked answered: number[] = []
  #talks = new Map<number, Talk>()

  constructor(owner: Owner, args: { desk: Desk }) {
    super(owner, args)
    registerDestructor(this, () => {
      for (const { session } of this.#talks.values()) session.stop()
    })
  }

  /** Shows the chat of the selected order. The first answer is there before the chat shows. */
  open = modifier((_: HTMLElement, [id]: [number]) => {
    let talk = this.#talks.get(id)
    if (!talk) {
      talk = talkAbout(this.args.desk, this.args.desk.selected)
      this.#talks.set(id, talk)
    }
    const next = talk
    void next.ready.then(() => {
      if (this.args.desk.selectedId === id && !this.isDestroying) this.talk = next
    })
  })

  toEnd = modifier((element: HTMLElement, [turns, text]: [number, string]) => {
    if (turns > 2 || text) element.scrollTop = element.scrollHeight
  })

  get turns(): readonly ChatTurn[] {
    return this.talk?.session.path ?? []
  }

  get lastText(): string {
    return this.turns.length > 2 ? (this.turns.at(-1)?.text ?? '') : ''
  }

  get busy(): boolean {
    return this.talk?.session.agentsHoldTurn ?? false
  }

  get offers(): boolean {
    const { selected } = this.args.desk
    return !this.busy && hasCuts(selected) && !this.answered.includes(selected.id)
  }

  type = (event: Event): void => {
    this.draft = (event.target as HTMLInputElement).value
  }

  send = (event: Event): void => {
    event.preventDefault()
    const text = this.draft.trim()
    if (!text || this.busy || !this.talk) return
    this.draft = ''
    this.skip()
    void this.talk.session.send(text)
  }

  skip = (): void => {
    this.answered = [...this.answered, this.args.desk.selectedId]
  }

  <template>
    <div class="od-chat" {{this.open @desk.selectedId}}>
      {{#if this.talk}}
        <div
          class="od-thread"
          aria-live="polite"
          aria-label="Conversation"
          role="log"
          {{this.toEnd this.turns.length this.lastText}}
        >
          {{#each this.turns key="id" as |turn|}}
            <p class={{if (isUser turn) "od-ask" "od-answer"}}>{{turn.text}}</p>
          {{/each}}
          {{#if this.offers}}
            <div class="r od-offer">
              <Button @size="sm" {{on "click" @desk.openCutList}}>Print the cut list</Button>
              <Button @size="sm" @variant="ghost" {{on "click" this.skip}}>Not now</Button>
            </div>
          {{/if}}
        </div>
        <form class="od-write" {{on "submit" this.send}}>
          <input
            type="text"
            autocomplete="off"
            aria-label="Ask about this order. The answers come from a script."
            placeholder="Ask about this order"
            value={{this.draft}}
            {{on "input" this.type}}
          />
          <span class="m od-script">Scripted model</span>
        </form>
      {{/if}}
    </div>
  </template>
}
