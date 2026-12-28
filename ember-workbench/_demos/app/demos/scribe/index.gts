// The first thing on the Scribe site: the command palette over an app. Type to search the orders in
// the browser, run a command, choose its steps, and undo it.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import { registerDestructor } from '@ember/destroyable'
import { htmlSafe } from '@ember/template'
import { modifier } from 'ember-modifier'
import { Button, Kbd } from '@ember-joinery/ember'
import { commandContext, CommandPalette, type PaletteItem } from '@scribe-ts/palette'
import Frame from '../../shared/frame.gts'
import { PEOPLE, STATUS_COLOR, usd, type Status } from '../../shared/shop.ts'
import { DETAILS, orderOf, Shop, type Order } from './shop.ts'
import './style.css'

const NAV = [
  { name: 'Orders', count: '42' },
  { name: 'Deliveries', count: '6' },
  { name: 'Customers' },
  { name: 'Stock' },
  { name: 'Approvals', count: '3' },
]

const color = (status: string) =>
  htmlSafe(`color: ${STATUS_COLOR[status as Status] ?? 'var(--no)'}`)
const isMac = /Mac|iPhone|iPad/.test(navigator.platform)
const eq = (a: unknown, b: unknown) => a === b
const text = (id: number) => String(id)

// The first palette has its results before the first paint. The next one is ready for Reset.
let ready = await Shop.start()
function take(): Shop {
  const shop = ready
  void Shop.start().then(next => (ready = next))
  return shop
}

/** Puts the grey text after the label of each item. The palette has only the labels. */
const details = modifier((element: HTMLElement, [items, order]: [PaletteItem[], number]) => {
  const labels = element.querySelectorAll<HTMLElement>('[data-test-scribe-item-label]')
  labels.forEach((label, index) => {
    const { hit, command } = items[index] ?? {}
    const detail = hit ? `order ${hit.id}` : command && DETAILS[command.id]?.(order)
    if (detail) label.dataset['detail'] = detail
    else delete label.dataset['detail']
  })
})

export default class ScribeDemo extends Component {
  shop = take()
  palette = this.shop.palette
  /** The palette takes the focus when it opens. At the start it must not, so its box is inert. */
  @tracked still = true

  constructor(owner: never, args: object) {
    super(owner, args)
    // The palette asks its owner for a translator. A demo has no application, so there is none.
    ;(owner as { lookup?: () => undefined }).lookup ??= () => undefined
    requestAnimationFrame(() => (this.still = false))
    registerDestructor(this, () => this.shop.stop())
  }

  get order(): Order | undefined {
    const hit = this.palette.activeItem?.hit
    return hit ? orderOf(hit) : this.shop.order(this.shop.current)
  }

  get person() {
    const value = this.palette.activeItem?.option?.value
    const person = PEOPLE.find(({ initials }) => initials === value)
    if (!person) return undefined
    const orders = this.shop.orders.filter(order => order.person === value)
    return { ...person, orders: orders.length, style: htmlSafe(`background: ${person.color}`) }
  }

  get inStep(): boolean {
    return Boolean(this.palette.step)
  }

  select = (id: number): void => {
    this.shop.current = id
  }

  get isClosed(): boolean {
    return !this.palette.isOpen
  }

  get toast(): string | undefined {
    return this.isClosed ? this.shop.message : undefined
  }

  open = (): void => this.shop.open()

  /** A press outside the palette closes it. */
  outside = (event: Event): void => {
    if (!(event.target as Element).closest('.sc-box')) this.palette.close()
  }

  <template>
    <Frame @a="#3b6fe0" @at="#93b0ee" @label="Search and a command palette" class="sc">
      <div
        class="sc-app"
        data-dim={{if this.palette.isOpen "true"}}
        inert={{this.palette.isOpen}}
        {{commandContext order=(text this.shop.current)}}
      >
        <div class="a lr f0 sc-nav">
          <p class="q">Alder and Finch</p>
          {{#each NAV as |item|}}
            <div class="r sb {{if (eq item.name 'Orders') 'f3 q' 's'}}">
              <span>{{item.name}}</span><span class="m num">{{item.count}}</span>
            </div>
          {{/each}}
        </div>
        <div class="a sc-main">
          <div class="r sb lb sc-head">
            <h4>Orders</h4>
            <Button class="sc-search" @variant="outline" {{on "click" this.open}}>
              Search
              <Kbd>{{if isMac "⌘K" "Ctrl K"}}</Kbd>
            </Button>
          </div>
          <div class="g m sc-row sc-cols" aria-hidden="true">
            <span>Order</span><span>Item</span><span>Status</span><span class="sc-end">Total</span>
          </div>
          {{#each this.shop.orders key="id" as |order|}}
            <button
              type="button"
              class="g lt sc-row {{if (eq order.id this.shop.current) 'f3'}}"
              aria-pressed="{{eq order.id this.shop.current}}"
              {{on "click" (fn this.select order.id)}}
            >
              <span class="m num">{{order.id}}</span>
              <span class="sc-item"><b>{{order.item}}</b><span
                  class="m"
                >{{order.customer}}</span></span>
              <span class="r sc-status">
                <span class="d" style={{color order.status}}></span>{{order.status}}
                {{#if order.person}}<span class="sc-person">{{order.person}}</span>{{/if}}
              </span>
              <span class="num sc-end">{{usd order.total}}</span>
            </button>
          {{/each}}
        </div>
      </div>

      {{! The palette is always there: closed, it answers the keys of the commands. }}
      <div class="sc-over" hidden={{this.isClosed}} {{on "click" this.outside}}>
        <div
          class="bx sc-box"
          inert={{this.still}}
          data-caret={{if (eq this.palette.query "oak") "true"}}
          {{details this.palette.items this.shop.current}}
        >
          <CommandPalette
            @palette={{this.palette}}
            @inline={{true}}
            @label="Search orders and commands"
          />
          {{#if this.palette.isOpen}}
            <aside class="a sc-preview" aria-label="Preview">
              {{#if this.person}}
                <span class="sc-avatar" style={{this.person.style}}>{{this.person.initials}}</span>
                <h4>{{this.person.name}}</h4>
                <p class="m">{{this.person.orders}} assigned orders</p>
              {{else if this.order}}
                <h4>{{this.order.item}}</h4>
                <p class="m">{{this.order.customer}}</p>
                <div class="g">
                  <span class="m">Status</span>
                  <span class="r sc-status"><span
                      class="d"
                      style={{color this.order.status}}
                    ></span>{{this.order.status}}</span>
                  <span class="m">Total</span><span class="num">{{usd this.order.total}}</span>
                  {{#if this.order.delivery}}
                    <span class="m">Delivery</span><span>{{this.order.delivery}}</span>
                  {{/if}}
                </div>
                {{#if this.order.note}}<p class="s sc-note">“{{this.order.note}}”</p>{{/if}}
              {{/if}}
            </aside>
            <div class="a r lt m sc-foot">
              <span><Kbd>↵</Kbd> {{if this.inStep "Choose" "Open"}}</span>
              <span><Kbd>↑ ↓</Kbd> Move</span>
              <span><Kbd>esc</Kbd> {{if this.inStep "Back" "Close"}}</span>
              <span class="sc-from">Results from the index in this page</span>
            </div>
          {{/if}}
        </div>
      </div>
      {{#if this.toast}}
        <div class="a r bx sc-toast" role="status">
          <span>{{this.toast}}</span>
          {{#if this.shop.canUndo}}
            <Button @size="sm" @variant="outline" {{on "click" this.shop.undo}}>Undo</Button>
          {{/if}}
        </div>
      {{/if}}
    </Frame>
  </template>
}
