// The first thing on the Foreman site: a crew of four agents, a tool call and an approval.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import { htmlSafe } from '@ember/template'
import { modifier } from 'ember-modifier'
import type Owner from '@ember/owner'
import { registerDestructor } from '@ember/destroyable'
import { Button, Popover } from '@ember-joinery/ember'
import {
  VoiceButton,
  type ChatApproval,
  type ChatSession,
  type ChatToolCall,
  type ChatTurn,
} from '@foreman-ts/ember'
import { VoiceSession, silentAmplitude } from '@foreman-ts/voice'
import Frame from '../../shared/frame.gts'
import { CREW, HEARD, startCrew, type Member } from './crew.ts'
import './style.css'

const back = (member: Member) => htmlSafe(`background: ${member.color}`)
const memberOf = (turn: ChatTurn): Member => CREW.find(({ id }) => id === turn.authorId) ?? CREW[0]!
const isUser = (turn: ChatTurn) => turn.author === 'user'
const is = (a: unknown, b: unknown) => a === b
const callText = (call: ChatToolCall) => {
  const args = Object.entries(call.arguments).map(
    ([key, value]) => `${key}: ${JSON.stringify(value)}`,
  )
  return `${call.name}({ ${args.join(', ')} })`
}
const resultOf = (call: ChatToolCall) =>
  call.state === 'succeeded' ? String(call.result) : call.state === 'denied' ? 'rejected' : 'runs'
const plainCalls = (turn: ChatTurn) => turn.toolCalls.filter(call => call.name !== 'boards.order')
const orderOf = (turn: ChatTurn) => turn.toolCalls.find(call => call.name === 'boards.order')
/** The text before the tool call, and the text after it. */
const textAt = (turn: ChatTurn, place: 'before' | 'after') => {
  const texts = turn.messages.map(message => message.text).filter(Boolean)
  return place === 'before' ? (texts[0] ?? '') : texts.slice(1).join(' ')
}
const LABELS = { idle: 'Speak', listening: 'Stop and send' }

/** A microphone that hears one fixed sentence. A demo in a frame must not open the real one. */
const microphone = {
  listen: async () => {
    const listeners = new Set<(transcript: { text: string; final: boolean }) => void>()
    let words = 0
    const timer = setInterval(() => {
      words++
      const text = HEARD.split(' ').slice(0, words).join(' ')
      for (const listener of listeners) listener({ text, final: false })
      if (text === HEARD) clearInterval(timer)
    }, 180)
    return {
      onTranscript(listener: (transcript: { text: string; final: boolean }) => void) {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
      stop: async () => {
        clearInterval(timer)
        return HEARD
      },
      cancel: () => clearInterval(timer),
      amplitude: silentAmplitude,
    }
  },
}

export default class ForemanDemo extends Component {
  @tracked session: ChatSession | null = null
  voice = new VoiceSession({
    stt: microphone as never,
    onPartial: ({ text }) => {
      if (this.session) this.session.draft = text
    },
    onTranscript: async text => {
      if (!this.session) return null
      this.session.draft = ''
      this.session.selectAgents(['estimator'])
      await this.session.send(text)
      return null
    },
  })

  constructor(owner: Owner, args: object) {
    super(owner, args)
    Object.assign(owner, { lookup: () => undefined })
    void Promise.resolve().then(async () => {
      const { session, ready } = startCrew()
      registerDestructor(this, () => session.stop())
      await ready
      if (!this.isDestroying) this.session = session
    })
  }

  get turns(): readonly ChatTurn[] {
    return this.session?.path ?? []
  }

  get lastText(): string {
    return `${this.turns.length}${this.turns.at(-1)?.text ?? ''}`
  }

  /** The step that waits for the person, or null. */
  get waiting(): ChatTurn | null {
    return this.turns.find(turn => turn.approvals.some(({ state }) => state === 'open')) ?? null
  }

  get isListening(): boolean {
    return this.voice.state === 'listening'
  }

  get hint(): string {
    if (this.isListening) return 'A simulated microphone. It hears one fixed question.'
    if (this.waiting) return 'The buyer waits for your answer.'
    const holder = this.session?.holder
    if (this.session?.agentsHoldTurn && holder)
      return `${this.session.nameOf(holder)} has the turn.`
    const names = CREW.filter(({ id }) => this.isNext(id)).map(({ name }) => name)
    return `Next: ${names.join(', then ')}. Select who answers in the crew.`
  }

  get cannotSend(): boolean {
    return !this.session || this.session.agentsHoldTurn || !this.session.draft.trim()
  }

  isNext = (id: string): boolean => this.session?.selected.includes(id) ?? false

  openApproval = (turn: ChatTurn): ChatApproval | undefined =>
    turn.approvals.find(({ state }) => state === 'open' || state === 'failed')

  orderState = (turn: ChatTurn): string =>
    this.openApproval(turn)
      ? 'waits for you'
      : orderOf(turn)?.state === 'denied'
        ? 'you rejected it'
        : 'you approved it'

  answer = (approval: ChatApproval, answer: string): void => {
    void this.session?.answer(approval, answer)
  }

  choose = (id: string): void => this.session?.selectAgents([id])

  type = (event: Event): void => {
    if (this.session) this.session.draft = (event.target as HTMLInputElement).value
  }

  send = (event: Event): void => {
    event.preventDefault()
    if (this.cannotSend || !this.session) return
    const text = this.session.draft.trim()
    this.session.draft = ''
    void this.session.send(text)
  }

  jump = (turn: ChatTurn): void => {
    document.getElementById(`fm-${turn.id}`)?.scrollIntoView({ block: 'nearest' })
  }

  #seen = ''
  toEnd = modifier((element: HTMLElement, [text]: [string]) => {
    if (this.#seen && this.#seen !== text) element.scrollTop = element.scrollHeight
    this.#seen = text
  })

  <template>
    <Frame @a="#3f74d8" @at="#95b3ea" @label="A crew of agents" class="fm">
      <aside class="f0 fm-crew" aria-label="The crew">
        <p class="q">The crew</p>
        <div class="fm-members">
          {{#each CREW as |member|}}
            <button
              type="button"
              aria-pressed={{if (this.isNext member.id) "true" "false"}}
              {{on "click" (fn this.choose member.id)}}
            >
              <span
                class="fm-face"
                style={{back member}}
                aria-hidden="true"
              >{{member.letter}}</span>
              <span><b class="q">{{member.name}}</b><span class="m">{{member.source}}</span></span>
            </button>
          {{/each}}
        </div>
        <p class="m fm-about">One agent speaks at a time. The next turn is yours.</p>
        <p class="m fm-about">Foreman runs this page. The models are scripts.</p>
      </aside>
      <section class="fm-chat" aria-label="Order 1042">
        <div class="r sb lb fm-bar">
          <h2>Order 1042</h2>
          <Popover as |p|>
            <Button @size="sm" @variant="outline" {{p.trigger}}>History</Button>
            <p.Content class="fm-history" @align="end">
              <p.Title>{{this.turns.length}} turns</p.Title>
              {{#each this.turns key="id" as |turn|}}
                <button type="button" {{on "click" (fn this.jump turn)}} {{p.close}}>
                  <b>{{if (isUser turn) "Jo Gray" (nameOf turn)}}</b>
                  <span class="m">{{turn.text}}</span>
                </button>
              {{/each}}
            </p.Content>
          </Popover>
        </div>
        <div class="fm-thread" role="log" aria-label="Conversation" {{this.toEnd this.lastText}}>
          {{#each this.turns key="id" as |turn|}}
            {{#if (isUser turn)}}
              <p class="fm-ask" id="fm-{{turn.id}}">{{turn.text}}</p>
            {{else}}
              {{#let (memberOf turn) as |member|}}
                <article class="fm-turn" id="fm-{{turn.id}}">
                  <span
                    class="fm-face"
                    style={{back member}}
                    aria-hidden="true"
                  >{{member.letter}}</span>
                  <div>
                    <b class="q">{{member.name}}</b>
                    <p>{{textAt turn "before"}}</p>
                    {{#each (plainCalls turn) as |call|}}
                      <div class="cd r sb fm-call">
                        <span class="mo">{{callText call}}</span>
                        <span class="r {{if (is call.state 'succeeded') 'ok' 'm'}}">
                          {{#if (is call.state "succeeded")}}
                            <svg
                              width="15"
                              height="15"
                              viewBox="0 0 16 16"
                              fill="none"
                              stroke="currentColor"
                              stroke-width="2"
                              stroke-linecap="round"
                              stroke-linejoin="round"
                              aria-hidden="true"
                            ><path d="M3 8.6 6.4 12 13 4.6" /></svg>
                          {{/if}}{{resultOf call}}</span>
                      </div>
                    {{/each}}
                    {{#if (orderOf turn)}}
                      <div class="bx fm-order" role="group" aria-label="Approval">
                        <div class="r sb">
                          <b class="q">Order two oak boards from Pacific Hardwoods</b>
                          <b class="q num">$312.00</b>
                        </div>
                        <div class="r fm-answer">
                          {{#let (this.openApproval turn) as |approval|}}
                            {{#if approval}}
                              <Button
                                @size="sm"
                                {{on "click" (fn this.answer approval "approve")}}
                              >Approve</Button>
                              <Button
                                @size="sm"
                                @variant="outline"
                                {{on "click" (fn this.answer approval "deny")}}
                              >Reject</Button>
                            {{/if}}
                          {{/let}}
                          <span class="m">{{this.orderState turn}}</span>
                        </div>
                      </div>
                    {{/if}}
                    {{#let (textAt turn "after") as |text|}}
                      {{#if text}}<p class="fm-after">{{text}}</p>{{/if}}
                    {{/let}}
                    {{#if turn.error}}<p class="no">{{turn.error}}</p>{{/if}}
                  </div>
                </article>
              {{/let}}
            {{/if}}
          {{/each}}
        </div>
        <form class="fm-write" {{on "submit" this.send}}>
          <div class="in fm-box">
            <input
              type="text"
              autocomplete="off"
              aria-label="Write to the crew"
              placeholder="Write to the crew"
              value={{this.session.draft}}
              {{on "input" this.type}}
            />
            {{#unless this.session.agentsHoldTurn}}
              <VoiceButton @session={{this.voice}} @mode="toggle" @labels={{LABELS}} />
            {{else}}
              <Button type="button" @size="sm" @variant="outline" disabled>Speak</Button>
            {{/unless}}
            <Button type="submit" @size="sm" disabled={{this.cannotSend}}>Send</Button>
          </div>
          <p class="m" role="status">{{this.hint}}</p>
        </form>
      </section>
    </Frame>
  </template>
}

const nameOf = (turn: ChatTurn) => memberOf(turn).name
