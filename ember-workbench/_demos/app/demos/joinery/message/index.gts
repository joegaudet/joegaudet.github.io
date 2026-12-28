// The message-demo example of the guide, as in the picture. A person can write a message and react to
// one. The answers are a script, not a live chat.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { registerDestructor } from '@ember/destroyable'
import type Owner from '@ember/owner'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import { Avatar, Bubble, BubbleGroup, Button, Input, Marker, Message } from '@ember-joinery/ember'
import Stage from '../_kit/stage.gts'
import './style.css'

interface Group {
  id: number
  mine: boolean
  texts: string[]
  footer?: string
}

const FIRST: Group[] = [
  { id: 1, mine: true, texts: ['Deploying to prod real quick.'] },
  { id: 2, mine: false, texts: ["It's 4:55 PM. On a Friday."] },
  { id: 3, mine: true, texts: ["It's a one-line change."], footer: 'Delivered' },
  {
    id: 4,
    mine: false,
    texts: ["It's always a one-line change 😭.", 'Alright, let me take a look.'],
  },
]
const ANSWERS = [
  'The tests pass. I still do not like it.',
  'Fine. Ship it, and stay near your phone.',
  'See you on Monday.',
]

const keyOf = (group: Group, index: number) => `${group.id}-${index}`

export default class MessageDemo extends Component {
  @tracked groups = FIRST
  @tracked liked: ReadonlySet<string> = new Set(['4-1'])
  @tracked text = ''
  @tracked typing = true
  /** The text of the marker moves only after a person sends a message. */
  @tracked active = false
  #timer: ReturnType<typeof setTimeout> | undefined
  #answers = 0

  constructor(owner: Owner, args: object) {
    super(owner, args)
    registerDestructor(this, () => clearTimeout(this.#timer))
  }

  isLiked = (group: Group, index: number) => this.liked.has(keyOf(group, index))
  setText = (text: string) => (this.text = text)

  like = (group: Group, index: number) => {
    const liked = new Set(this.liked)
    const key = keyOf(group, index)
    if (!liked.delete(key)) liked.add(key)
    this.liked = liked
  }

  #add(mine: boolean, text: string) {
    const id = this.groups.length + 1
    this.groups = [
      ...this.groups,
      { id, mine, texts: [text], ...(mine && { footer: 'Delivered' }) },
    ]
    requestAnimationFrame(() => {
      const list = document.querySelector('.jp-chat')
      list?.scrollTo({ top: list.scrollHeight })
    })
  }

  send = (event: Event) => {
    event.preventDefault()
    const text = this.text.trim()
    if (!text) return
    this.#add(true, text)
    this.text = ''
    this.typing = this.active = true
    clearTimeout(this.#timer)
    this.#timer = setTimeout(() => {
      this.#add(false, ANSWERS[this.#answers++ % ANSWERS.length]!)
      this.typing = false
    }, 1600)
  }

  <template>
    <Stage class="jp-chat-stage">
      <div
        class="jp-chat flex w-full max-w-sm flex-col gap-6"
        role="log"
        aria-label="Chat"
        tabindex="0"
      >
        {{#each this.groups key="id" as |group|}}
          <Message @align={{if group.mine "end" "start"}} as |m|>
            <m.Avatar>
              <Avatar as |a|><a.Fallback>{{if group.mine "ME" "R"}}</a.Fallback></Avatar>
            </m.Avatar>
            <m.Content>
              {{#if group.mine}}
                {{#each group.texts as |text|}}
                  <Bubble as |b|><b.Content>{{text}}</b.Content></Bubble>
                {{/each}}
              {{else}}
                <BubbleGroup>
                  {{#each group.texts as |text index|}}
                    <Bubble @variant="muted" as |b|>
                      <b.Content
                        @as="button"
                        type="button"
                        title="React with a thumbs up"
                        aria-pressed={{if (this.isLiked group index) "true" "false"}}
                        {{on "click" (fn this.like group index)}}
                      >{{text}}</b.Content>
                      {{#if (this.isLiked group index)}}
                        <b.Reactions aria-label="Reactions: thumbs up"><span>👍</span></b.Reactions>
                      {{/if}}
                    </Bubble>
                  {{/each}}
                </BubbleGroup>
              {{/if}}
              {{#if group.footer}}<m.Footer>{{group.footer}}</m.Footer>{{/if}}
            </m.Content>
          </Message>
        {{/each}}
        {{#if this.typing}}
          <Marker role="status" as |m|>
            <m.Content class={{if this.active "shimmer"}}>
              <span class="font-medium">Oliver</span>
              is typing...
            </m.Content>
          </Marker>
        {{/if}}
      </div>
      <form class="jp-more jp-write max-w-sm" {{on "submit" this.send}}>
        <Input
          aria-label="Message"
          placeholder="Write a message"
          autocomplete="off"
          @value={{this.text}}
          @onValueChange={{this.setText}}
        />
        <Button type="submit">Send</Button>
      </form>
    </Stage>
  </template>
}
