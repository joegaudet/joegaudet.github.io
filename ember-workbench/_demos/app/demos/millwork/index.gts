// The first thing on the Millwork site: the JSON of an order, its value objects, and the page. Edit
// a string of the JSON, and the values and the page follow. A string that is not valid gives
// `undefined` and a report, and the other fields go on.
import Component from '@glimmer/component'
import { cached, tracked } from '@glimmer/tracking'
import { fn, hash } from '@ember/helper'
import { on } from '@ember/modifier'
import { htmlSafe } from '@ember/template'
import type { TOC } from '@ember/component/template-only'
import { Button, Input } from '@ember-joinery/ember'
import Frame from '../../shared/frame.gts'
import {
  Address,
  css,
  depositOf,
  FIELDS,
  finishName,
  longDate,
  money,
  Order,
  read,
  toJson,
  type Field,
  type Fields,
} from './order.ts'
import './style.css'

interface Row {
  name: string
  type: string
  label: string
  text?: string
  problem?: string
  swatch?: ReturnType<typeof htmlSafe>
  delivery?: boolean
  style: ReturnType<typeof htmlSafe>
}

const saved = Order.fromRaw(toJson(FIELDS))
/** The height of the line of each field in the JSON. */
const LINES = [96, 186, 212, 238, 264, 290]
const wire = (from: number, row: number) => {
  const y = 104 + row * 64
  return `M300 ${from}C340 ${from} 340 ${y} 380 ${y}`
}
const WIRES = LINES.map((from, row) => ({ d: wire(from, row), link: `M646 ${104 + row * 64}H716` }))
const size = (text: string) => htmlSafe(`width: ${Math.max(text.length, 1)}ch`)

// It is in a <pre>, so its template has no line breaks around the parts.
// prettier-ignore
const JsonString: TOC<{
  Args: { name: Field; label: string; fields: Fields; set: (name: Field, text: string) => void }
}> = <template>{{#let (valueOf @fields @name) as |text|}}<i class="t">"<span class="mw-box"><Input
    class="mw-input"
    style={{size text}}
    aria-label={{@label}}
    autocomplete="off"
    spellcheck="false"
    @value={{text}}
    @onValueChange={{fn @set @name}}
  /></span>"</i>{{/let}}</template>

const valueOf = (fields: Fields, name: Field) => fields[name]

export default class MillworkDemo extends Component {
  @tracked fields: Fields = { ...FIELDS }
  /** The answers of the two expressions show after the first change. */
  @tracked used = false

  set = (name: Field, text: string): void => {
    this.fields = { ...this.fields, [name]: text }
    this.used = true
  }

  @cached get order(): Order {
    return Order.fromRaw(toJson(this.fields))
  }

  @cached get total() {
    return read(() => this.order.total)
  }

  @cached get delivery() {
    return read(() => this.order.deliveryDate)
  }

  @cached get rows(): Row[] {
    const { order, total, delivery } = this
    const part = read(() => order.deposit)
    const phone = read(() => order.phone)
    const finish = read(() => order.finish)
    const rows = [
      {
        name: 'total',
        type: 'Money',
        label: 'Total',
        text: total.value && money(total.value),
        problem: total.problem,
      },
      {
        name: 'deliveryDate',
        type: 'PlainDate',
        label: 'Delivery',
        text: delivery.value && longDate(delivery.value),
        problem: delivery.problem,
        delivery: Boolean(delivery.value),
      },
      {
        name: 'deposit',
        type: 'Decimal',
        label: 'Deposit',
        text: total.value && part.value && money(depositOf(total.value, part.value)),
        problem: part.problem,
      },
      {
        name: 'phone',
        type: 'PhoneNumber',
        label: 'Phone',
        text: phone.value?.formatNational(),
        problem: phone.problem,
      },
      {
        name: 'finish',
        type: 'Color',
        label: 'Finish',
        text: finish.value && finishName(finish.value),
        problem: finish.problem,
        swatch: finish.value && htmlSafe(`background: ${css(finish.value)}`),
      },
      { name: 'shipTo', type: 'Shape Address', label: 'Ship to', text: order.shipTo.city },
    ]
    return rows.map((row, index) => ({ ...row, style: htmlSafe(`top: ${81 + index * 64}px`) }))
  }

  get equal(): boolean {
    return Boolean(this.total.value?.equals(saved.total!))
  }

  /** The address that the app saved, with the city of the JSON. The shape finds its own changes. */
  get isDirty(): boolean {
    const shipTo = Address.fromRaw(toJson(FIELDS).shipTo)
    shipTo.city = this.fields.city
    return shipTo.isDirty
  }

  /** The page changes the value object, and the JSON gets the new string. */
  later = (): void => {
    if (this.delivery.value)
      this.set('deliveryDate', this.delivery.value.add({ weeks: 1 }).toString())
  }

  <template>
    <Frame @a="#76a518" @at="#b4ce80" @label="The JSON of an order as value objects" class="mw">
      {{#let (hash fields=this.fields set=this.set) as |j|}}
        <div class="a f0 lr mw-json">
          <h4>The JSON of the API</h4>
          {{! prettier-ignore }}
          <pre>{
  <i class="t">"total"</i>: {
    <i class="t">"amount"</i>: <JsonString @name="amount" @label="Amount" @fields={{j.fields}} @set={{j.set}} />,
    <i class="t">"currency"</i>: <JsonString @name="currency" @label="Currency" @fields={{j.fields}} @set={{j.set}} />
  },
  <i class="t">"deliveryDate"</i>: <JsonString @name="deliveryDate" @label="Delivery date" @fields={{j.fields}} @set={{j.set}} />,
  <i class="t">"deposit"</i>: <JsonString @name="deposit" @label="Deposit" @fields={{j.fields}} @set={{j.set}} />,
  <i class="t">"phone"</i>: <JsonString @name="phone" @label="Phone" @fields={{j.fields}} @set={{j.set}} />,
  <i class="t">"finish"</i>: <JsonString @name="finish" @label="Finish" @fields={{j.fields}} @set={{j.set}} />,
  <i class="t">"shipTo"</i>: { <i class="t">"city"</i>: <JsonString @name="city" @label="City" @fields={{j.fields}} @set={{j.set}} /> }
}</pre>
        </div>
      {{/let}}
      <h4 class="a mw-h-values">Value objects</h4>
      <h4 class="a mw-h-page">The order page</h4>
      <svg class="a mw-wires" width="1040" height="520" aria-hidden="true">
        {{#each WIRES as |line|}}
          <path d={{line.d}} fill="none" stroke="var(--a)" stroke-width="1.6" opacity=".75" />
          <path d={{line.link}} stroke="var(--fl2)" stroke-width="1.6" />
        {{/each}}
      </svg>
      <div class="mw-rows">
        {{#each this.rows key="name" as |row|}}
          <div class="a cd r sb mw-value" style={{row.style}}>
            <b class="q">{{row.name}}</b>
            {{#if row.problem}}
              <span class="mo no">undefined</span>
            {{else}}
              <span class="mo ac">{{row.type}}</span>
            {{/if}}
          </div>
          <div class="a r sb mw-field" style={{row.style}}>
            <span class="m r">
              {{row.label}}
              {{#if row.delivery}}
                <Button @variant="outline" class="mw-later" {{on "click" this.later}}>+1 week</Button>
              {{/if}}
            </span>
            {{#if row.problem}}
              <span class="no mw-problem">{{row.problem}}</span>
            {{else}}
              <b class="q num r">
                {{#if row.swatch}}<span class="mw-swatch" style={{row.swatch}}></span>{{/if}}
                {{row.text}}
              </b>
            {{/if}}
          </div>
        {{/each}}
      </div>
      <div class="a lt mo s r mw-out" aria-live="polite">
        <span>order.total.equals(saved)
          {{#if this.used}}<i class="c">// {{this.equal}}</i>{{/if}}</span>
        <span>order.shipTo.isDirty
          {{#if this.used}}<i class="c">// {{this.isDirty}}</i>{{/if}}</span>
      </div>
    </Frame>
  </template>
}
