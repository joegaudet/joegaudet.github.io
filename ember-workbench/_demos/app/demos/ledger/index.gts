// The first thing on the Ledger site: the stream of a points account, and the account after each
// message. Send commands to the server in this page, send the last one again, or go back in time.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import { modifier } from 'ember-modifier'
import { Button } from '@ember-joinery/ember'
import type { InspectedMessage } from '@ledger-ts/ember'
import Frame from '../../shared/frame.gts'
import { earn, sent, Session, STREAM, type Sent } from './session.ts'
import './style.css'

interface Row {
  index: number
  position: string
  type: string
  detail: string
  value: string
  tone: string
  /** A message of Ledger, not an event of the domain. */
  own: boolean
  selected: boolean
}

interface Lot {
  lotId: string
  remaining: number
  expiryTime: string
}

interface Account {
  status: string
  balance: number
  reserved: number
  lots: Lot[]
}

interface Command {
  name: string
  http?: number
  /** The status in the first answer, and the last status. An async command is "pending" first. */
  first?: string
  status?: string
}

const day = (time: unknown) => String(time).slice(0, 10)
const TONES: Record<string, string> = { accepted: 'ok', rejected: 'no', pending: '' }
const toneOf = (status: string | undefined) => TONES[status ?? ''] ?? ''

/** The second line and the value of a message, from its data. */
function describe({ type, data }: InspectedMessage): Pick<Row, 'detail' | 'value' | 'tone'> {
  const text = (key: string) => String(data[key] ?? '')
  switch (type) {
    case 'AccountOpened':
      return { detail: `program ${text('program')}`, value: '', tone: '' }
    case 'ledger.handled':
      return { detail: text('commandType'), value: text('status'), tone: toneOf(text('status')) }
    case 'PointsEarned':
      return {
        detail: `${text('reference')}, expires ${day(data['expiryTime'])}`,
        value: `+${text('points')}`,
        tone: 'ok',
      }
    case 'PointsRedeemed': {
      const lots = (data['allocations'] as { lotId: string }[]).map(lot => lot.lotId)
      return {
        detail: `${text('redemptionId')}, from lot ${lots.join(', ')}`,
        value: `−${text('points')}`,
        tone: '',
      }
    }
    default:
      return {
        detail: text('redemptionId') || text('reference'),
        value: text('reason'),
        tone: 'no',
      }
  }
}

// A session starts before the first paint, and the next one is ready for Reset.
let ready = await Session.start()
function take(): Session {
  const session = ready
  void Session.start().then(next => (ready = next))
  return session
}

/** Shows the last message when a new one comes. */
const showLast = modifier((element: HTMLElement, [count]: [number]) => {
  if (count > 8) element.scrollTop = element.scrollHeight
})

export default class LedgerDemo extends Component {
  session = take()
  model = this.session.model
  @tracked last: Command = { name: 'points.earn', http: 201, first: 'pending', status: 'accepted' }
  @tracked busy = false
  @tracked again = false
  #sent?: Sent
  #next = 1043

  get rows(): Row[] {
    const messages = this.model.document?.messages ?? []
    const selected = this.model.selected
    return messages.map((message, index) => ({
      index,
      position: message.position,
      type: message.type,
      own: message.type === 'ledger.handled',
      selected: message === selected,
      ...describe(message),
    }))
  }

  get version(): number {
    return this.rows.length - 1
  }

  get account(): Account | undefined {
    return (this.model.entity as Account | null) ?? undefined
  }

  get lots() {
    return (this.account?.lots ?? [])
      .filter(lot => lot.remaining > 0)
      .map(lot => ({ ...lot, day: day(lot.expiryTime) }))
  }

  get available(): number {
    return (this.account?.balance ?? 0) - (this.account?.reserved ?? 0)
  }

  get isAsync(): boolean {
    return this.last.first === 'pending'
  }

  #send = async (command: Sent, again: boolean): Promise<void> => {
    if (this.busy) return
    this.busy = true
    this.again = again
    this.last = { name: command.command }
    this.session.onAnswer = (http, first) => {
      this.last = { ...this.last, http, first }
    }
    const { status } = await this.session.send(command)
    this.last = { ...this.last, status }
    this.#sent = command
    this.busy = false
  }

  earn = (): void => {
    void this.#send(sent('points.earn', earn(`order-${this.#next++}`, 60)), false)
  }

  redeem = (points: number): void => {
    const redemptionId = `r-${this.#next++ - 953}`
    void this.#send(sent('points.redeem', { redemptionId, points }), false)
  }

  /** The same command with the same ID, as a client does when it did not get the answer. */
  repeat = (): void => {
    if (this.#sent) void this.#send(this.#sent, true)
  }

  /** The person sent a command, so there is one to send again. */
  get canRepeat(): boolean {
    return !this.busy && this.version > 7
  }

  <template>
    <Frame @a="#3f9a66" @at="#95c7ab" @label="The stream of a points account" class="lg">
      <div class="a lr lg-left">
        <div class="r sb lb lg-head">
          <h4 class="mo">{{STREAM}}</h4>
          <span class="m">version {{this.version}}</span>
        </div>
        <ol class="lg-rows" {{showLast this.rows.length}}>
          {{#each this.rows key="index" as |row|}}
            <li>
              <button
                type="button"
                class="g lt lg-row {{if row.selected 'f3'}}"
                aria-pressed="{{row.selected}}"
                {{on "click" (fn this.model.choose row.index)}}
              >
                <span class="mo m">{{row.position}}</span>
                <span class="lg-type">
                  <b class={{if row.own "m lg-own" "q"}}>{{row.type}}</b>
                  <span class="m">{{row.detail}}</span>
                </span>
                <span class="mo {{row.tone}}">{{row.value}}</span>
              </button>
            </li>
          {{/each}}
        </ol>
        <div class="a lt r lg-last" aria-live="polite">
          <span class="mo lg-chip">{{this.last.name}}</span>
          {{#if this.last.http}}
            <span class="mo lg-chip">{{this.last.http}}</span>
            {{#if this.again}}
              <span class="m">the first answer again</span>
            {{else if this.isAsync}}
              <span class="mo lg-chip">pending</span>
              <span class="m">then</span>
            {{/if}}
          {{/if}}
          {{#if this.last.status}}
            <span class="mo lg-chip {{toneOf this.last.status}}">{{this.last.status}}</span>
          {{/if}}
        </div>
      </div>
      <div class="a f0 lg-right">
        <h4>The account at position {{this.model.selected.position}}</h4>
        {{! prettier-ignore }}
        <pre>{
  <i class="t">"status"</i>: <i class="t">"{{this.account.status}}"</i>,
  <i class="t">"balance"</i>: <i class="n">{{this.account.balance}}</i>,
  <i class="t">"available"</i>: <i class="n">{{this.available}}</i>,
  <i class="t">"reserved"</i>: <i class="n">{{this.account.reserved}}</i>,
  <i class="t">"lots"</i>: [{{#each this.lots as |lot index|}}{{if index ", "}}{
    <i class="t">"lotId"</i>: <i class="t">"{{lot.lotId}}"</i>,
    <i class="t">"points"</i>: <i class="n">{{lot.remaining}}</i>,
    <i class="t">"expiryTime"</i>: <i class="t">"{{lot.day}}"</i>
  }{{/each}}]
}</pre>
        <div class="lg-try">
          <h4>One command, one effect</h4>
          <p class="s">
            The same command came two times. Its ID is already in the stream, so the second run
            changed nothing.
          </p>
          <div class="r lg-buttons">
            <Button @variant="outline" disabled={{this.busy}} {{on "click" this.earn}}>Earn 60</Button>
            <Button @variant="outline" disabled={{this.busy}} {{on "click" (fn this.redeem 50)}}>
              Redeem 50
            </Button>
            <Button @variant="outline" disabled={{this.busy}} {{on "click" (fn this.redeem 900)}}>
              Redeem 900
            </Button>
            <Button disabled={{if this.canRepeat false true}} {{on "click" this.repeat}}>
              Send it again
            </Button>
          </div>
          <p class="m lg-note">The Node server of Ledger runs in this page, on its memory store.</p>
        </div>
      </div>
    </Frame>
  </template>
}
