// The first thing on the Real Enums site: the class, and what the app gets from it. Change the
// string of an order, use its next step, or change the `next` getter in the code.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import type { TOC } from '@ember/component/template-only'
import { Button, NativeSelect } from '@ember-joinery/ember'
import Frame from '../../shared/frame.gts'
import { OrderState, resetSteps, steps } from './order-state.ts'
import './style.css'

/** An order as the API sends it: its state is a string. "refunded" is not in the enum. */
class Order {
  @tracked raw: string

  constructor(raw: string) {
    this.raw = raw
  }

  get state(): OrderState | undefined {
    return OrderState.valueFor(this.raw)
  }
}

const STATES: OrderState[] = OrderState.values
const STRINGS = [...STATES.map(state => state.value), 'refunded']
const quoted = (text: string) => JSON.stringify(text)
const memberName = (state: OrderState) => state.label
const nextOf = (value: string) => steps.get(value) ?? ''
const setNext = (value: string, next: string) => void steps.set(value, next)

// It is in a <pre>, so its template has no line breaks around the parts.
// prettier-ignore
const NextSelect: TOC<{ Args: { of: string } }> = <template><NativeSelect
    class="re-pick re-next"
    aria-label="The state after {{@of}}"
    @value={{nextOf @of}}
    @onValueChange={{fn setNext @of}}
    as |s|
  >
    {{#each STATES as |state|}}
      <s.Option @value={{state.value}}>{{memberName state}}</s.Option>
    {{/each}}
  </NativeSelect></template>

export default class RealEnumsDemo extends Component {
  orders: Order[]
  @tracked last: Order

  constructor(owner: never, args: object) {
    super(owner, args)
    resetSteps()
    this.orders = STATES.map(state => new Order(state.value))
    this.last = this.orders[0]!
  }

  receive = (order: Order, raw: string): void => {
    order.raw = raw
    this.last = order
  }

  advance = (order: Order): void => {
    if (order.state?.next) this.receive(order, order.state.next.value)
  }

  get isPending(): string {
    return String(this.last.state?.isPending)
  }

  get json(): string {
    const json = JSON.stringify(this.last.state)
    return json ? `'${json}'` : 'undefined'
  }

  <template>
    <Frame @a="#14a294" @at="#7eccc4" @label="Strings of an API as enums" class="re">
      {{! prettier-ignore }}
      <pre class="a f0 lr re-code"><i class="k">export</i> <i class="k">class</i> OrderState <i class="k">extends</i> Enum {
  <i class="k">static</i> Pending = <i class="n">OrderState</i>.<i class="k">of</i>(<i class="t">'pending'</i>)
  <i class="k">static</i> Shipped = <i class="n">OrderState</i>.<i class="k">of</i>(<i class="t">'shipped'</i>)
  <i class="k">static</i> Delivered = <i class="n">OrderState</i>.<i class="k">of</i>(<i class="t">'delivered'</i>)
  <i class="k">static</i> Cancelled = <i class="n">OrderState</i>.<i class="k">of</i>(<i class="t">'cancelled'</i>)

  <i class="k">get</i> <i class="k">next</i>(): OrderState | undefined {
    <i class="k">return</i> {
      [<i class="n">OrderState</i>.<i class="n">Pending</i>.value]: <i class="n">OrderState</i>.<NextSelect @of="pending" />,
      [<i class="n">OrderState</i>.<i class="n">Shipped</i>.value]: <i class="n">OrderState</i>.<NextSelect @of="shipped" />,
    }[this.value]
  }

  <i class="k">get</i> className() {
    <i class="k">return</i> <i class="t">`badge badge--&#36;{this.value}`</i>
  }
}</pre>
      <div class="a re-app">
        <div class="r sb lb re-title"><h4>What the app gets</h4></div>
        <div class="g m re-row re-head" aria-hidden="true">
          <span>From the API</span><span>On the screen</span><span>Next step</span>
        </div>
        {{#each this.orders as |order|}}
          <div class="g lt re-row">
            <span class="mo">
              <NativeSelect
                class="re-pick re-raw"
                aria-label="The string from the API"
                @value={{order.raw}}
                @onValueChange={{fn this.receive order}}
                as |s|
              >
                {{#each STRINGS as |raw|}}
                  <s.Option @value={{raw}}>{{quoted raw}}</s.Option>
                {{/each}}
              </NativeSelect>
            </span>
            {{#if order.state}}
              <span class={{order.state.className}}><span
                  class="d"
                ></span>{{order.state.label}}</span>
              <span>
                {{#if order.state.advanceLabel}}
                  <Button class="re-advance" {{on "click" (fn this.advance order)}}>
                    {{order.state.advanceLabel}}
                  </Button>
                {{else}}
                  <span class="m">None</span>
                {{/if}}
              </span>
            {{else}}
              <span class="no re-unknown">Not in the enum: <span class="mo">undefined</span></span>
              <span class="m">None</span>
            {{/if}}
          </div>
        {{/each}}
        {{! prettier-ignore }}
        <pre class="lt re-out" aria-live="polite">order.state.isPending <i class="c">// {{this.isPending}}</i>
<i class="n">JSON</i>.stringify(order.state) <i class="c">// {{this.json}}</i></pre>
      </div>
    </Frame>
  </template>
}
