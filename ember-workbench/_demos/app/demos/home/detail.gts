// One order: who looks at it, its track, its delivery and its chat.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import { htmlSafe } from '@ember/template'
import type Owner from '@ember/owner'
import type { ComponentLike } from '@glint/template'
import { modifier } from 'ember-modifier'
import { Form } from '@ember-formwright/ember'
import { AvatarStack, type LivePresence } from '@dovetail-ts/ember'
import { STATUSES, STATUS_COLOR, type Status } from '../../shared/shop.ts'
import { afterPaint } from './after-paint.ts'
import DeliveryMap from './map.gts'
import { isWorkday, shortDay, type Desk, type OrderRecord } from './store.ts'
import { questionFor } from './script-agent-text.ts'

interface Station {
  status: Status
  state: 'past' | 'now' | 'next' | 'later'
  label: string
  style: ReturnType<typeof htmlSafe>
}

/** The form reads and writes the date of the order through a small model. */
class Delivery {
  @tracked date: Date | null
  constructor(order: OrderRecord) {
    this.date = order.delivery
  }
}

const validate = (model: Delivery) =>
  isWorkday(model.date) ? {} : { date: ['Deliveries run Monday to Friday'] }

const is = (a: unknown, b: unknown) => a === b
type Part = ComponentLike<{ Args: { desk: Desk } }>

export default class Detail extends Component<{
  Args: { desk: Desk; presence: LivePresence }
}> {
  @tracked Assistant: Part | null = null

  constructor(owner: Owner, args: { desk: Desk; presence: LivePresence }) {
    super(owner, args)
    // The first paint has the first question and answer. The chat takes their place.
    void afterPaint()
      .then(() => import('./assistant.gts'))
      .then(module => {
        if (!this.isDestroying) this.Assistant = module.default as Part
      })
  }

  get order(): OrderRecord {
    return this.args.desk.selected
  }

  #models = new Map<number, Delivery>()
  #checked = new WeakSet<Delivery>()

  /** One model for each order. A new model makes a new form. */
  get models(): Delivery[] {
    const { order } = this
    let model = this.#models.get(order.id)
    if (!model) this.#models.set(order.id, (model = new Delivery(order)))
    return [model]
  }

  /** The form shows a bad date at once, with no focus on the field. */
  check = modifier(
    (_: HTMLElement, [form, model]: [{ validate(): Promise<boolean> }, Delivery]) => {
      // The state of the form is a new object after each check, so this runs more than one time.
      if (this.#checked.has(model)) return
      this.#checked.add(model)
      void Promise.resolve().then(() => form.validate())
    },
  )

  get stations(): Station[] {
    const { order } = this
    return STATUSES.map((status, i) => {
      const state =
        i < order.step ? 'past' : i === order.step ? 'now' : order.can(status) ? 'next' : 'later'
      return {
        status,
        state,
        label: state === 'next' ? `Move to ${status}` : status,
        style: htmlSafe(`--c: ${STATUS_COLOR[status]}`),
      }
    })
  }

  get blocked(): boolean {
    return this.order.status === 'Finishing' && !isWorkday(this.order.delivery)
  }

  move = (status: Status): void => this.args.desk.move(this.order, status)

  save = (model: Delivery): void => {
    this.args.desk.deliver(this.order, model.date)
  }

  <template>
    <aside class="od-detail" aria-label="Order {{this.order.id}}">
      <div class="od-detail-head">
        <h2>{{this.order.item}}</h2>
        <AvatarStack class="od-people" @presence={{@presence}} />
      </div>
      <ol class="od-track" aria-label="Status">
        {{#each this.stations key="status" as |station|}}
          <li data-state={{station.state}} style={{station.style}}>
            {{#if (is station.state "next")}}
              <button
                type="button"
                aria-label={{station.label}}
                title={{station.label}}
                {{on "click" (fn this.move station.status)}}
              ><i></i>{{station.status}}</button>
            {{else}}
              <span aria-current={{if (is station.state "now") "step"}}><i
                ></i>{{station.status}}</span>
            {{/if}}
          </li>
        {{/each}}
      </ol>
      <DeliveryMap @order={{this.order}} />
      <div class="od-delivery">
        {{#each this.models key="@identity" as |model|}}
          <Form
            @model={{model}}
            @validator={{validate}}
            @autoSubmit={{true}}
            @onSubmit={{this.save}}
            @resetOnDestroy={{false}}
            @name="delivery"
            as |f|
          >
            <f.Field @for="date" @control="date-picker" @label="Delivery date" as |field|>
              {{! @glint-expect-error: DatePickerArgs of Joinery has no formatDate, but the control takes it }}
              <field.Control @formatDate={{shortDay}} />
            </f.Field>
            <span hidden {{this.check f.state model}}></span>
          </Form>
        {{/each}}
      </div>
      {{#if this.Assistant}}
        <this.Assistant @desk={{@desk}} />
      {{else}}
        <div class="od-chat">
          <div class="od-thread">
            <p class="od-ask">{{questionFor this.order}}</p>
            <p class="od-answer">Two legs and the breadboard ends. The top is glued and in clamps
              until 15:00.</p>
            <div class="r od-offer"><span class="od-fake">Print the cut list</span><span
                class="od-fake od-fake-quiet"
              >Not now</span></div>
          </div>
          <div class="od-write"><span class="m">Ask about this order</span></div>
        </div>
      {{/if}}
    </aside>
  </template>
}
