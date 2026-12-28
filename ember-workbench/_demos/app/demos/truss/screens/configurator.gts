// The configurator: a Formwright form. After each choice, the solver closes the options that cannot
// work, and "Why not?" names the rules and the choices that close one.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import { Form } from '@ember-formwright/ember'
import { setupJoineryForms } from '@ember-joinery/formwright'
import { Badge, Button, Dialog } from '@ember-joinery/ember'
import { Banner, Callout, Card, Head } from '../lib/parts.gts'
import {
  DIETS,
  FROM,
  LARGE,
  LEAD,
  NAMES,
  RESTAURANTS,
  SLOTS,
  STYLES,
  combinations,
  isOpen,
  servedBy,
  whyNot,
  type Choices,
  type Diet,
  type Field,
  type Slot,
  type Style,
} from '../lib/order.ts'
import './configurator.css'

setupJoineryForms()

class Order {
  @tracked diet: Diet = 'none'
  @tracked style: Style = 'buffet'
  @tracked people: number | null = 64
  @tracked slot: Slot = 'tue'
}

interface Choice<T> {
  value: T
  field: Field
  name: string
  text: string
  readonly disabled: boolean
}
type AnyChoice = Choice<Diet | Style | Slot>

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`

export default class Configurator extends Component {
  @tracked order = new Order()
  @tracked why: AnyChoice | undefined
  @tracked moved = ''

  get choices(): Choices {
    const { diet, style, slot, people } = this.order
    return { diet, style, slot, people: Math.max(1, Math.round(people ?? 1)) }
  }

  #option = <T extends Diet | Style | Slot>(field: Field, value: T, text: string): Choice<T> => {
    const isClosed = (): boolean => !isOpen(field, { ...this.choices, [field]: value })
    return {
      field,
      value,
      name: NAMES[value],
      text,
      get disabled() {
        return isClosed()
      },
    }
  }

  diets = DIETS.map(diet =>
    this.#option(
      'diet',
      diet,
      diet === 'none' ? 'All restaurants' : plural(servedBy(diet), 'restaurant'),
    ),
  )
  styles = STYLES.map(style =>
    this.#option('style', style, FROM[style] > 1 ? `From ${FROM[style]} people` : 'Any size'),
  )
  slots = SLOTS.map(slot => this.#option('slot', slot, `Lead time ${LEAD[slot]} h`))

  get answer() {
    const start = performance.now()
    const valid = combinations(this.choices)
    const all: AnyChoice[] = [...this.diets, ...this.styles, ...this.slots]
    const closed = all.filter(option => option.disabled)
    const ms = performance.now() - start
    const time = ms < 1 ? 'less than 1' : ms.toFixed(0)
    return { valid: valid.toLocaleString('en-US'), closed, time }
  }

  get closedTitle(): string {
    return `${plural(this.answer.closed.length, 'option')} closed.`
  }

  get closedText(): string {
    return this.answer.closed.map(option => option.name).join(' and ')
  }

  /** A choice that is closed now moves to the first one that is open. */
  changed = (): void => {
    this.moved = ''
    for (const options of [this.styles, this.slots] as AnyChoice[][]) {
      const { field } = options[0]!
      const now = options.find(option => option.value === this.order[field])
      const next = options.find(option => !option.disabled)
      if (!now?.disabled || !next) continue
      Object.assign(this.order, { [field]: next.value })
      this.moved = `The form now has ${next.name}, not ${now.name}.`
    }
  }

  get reasons(): { key: string; name: string; text: string }[] {
    const { why } = this
    if (!why) return []
    const choices: Choices = { ...this.choices, [why.field]: why.value }
    const { diet, style, people, slot } = choices
    const both = RESTAURANTS.filter(r => r.diets.includes(diet) && r.styles.includes(style)).length
    const have =
      both === 0 ? 'none of them has' : both === 1 ? 'only 1 of them has' : `${both} of them have`
    const all = [
      {
        key: 'diet',
        name: `Dietary: ${NAMES[diet]}`,
        text: `(your choice) keeps ${plural(servedBy(diet), 'restaurant')}.`,
      },
      { key: 'people', name: `People: ${people}`, text: '(your choice).' },
      {
        key: 'facts',
        name: 'Restaurant facts:',
        text: `${have} ${NAMES[style].toLowerCase()} in service_styles.`,
      },
      {
        key: 'size',
        name: 'Order service rules:',
        text: `${NAMES[style]} starts at ${FROM[style]} people.`,
      },
      {
        key: 'two',
        name: 'Order service rules:',
        text: `an order for ${LARGE} people or more needs two restaurants with the same style.`,
      },
      { key: 'lead', name: 'Lead time:', text: 'some restaurants need 72 h.' },
      { key: 'slot', name: `Delivery: ${NAMES[slot]}`, text: '(your choice).' },
    ]
    const keys = whyNot(why.field, choices)
    return all.filter(({ key }) => key !== why.field && keys.includes(key))
  }

  /** The dietary need is one of the reasons, so the person can clear it to open the option. */
  get canClear(): boolean {
    return this.order.diet !== 'none' && this.reasons.some(({ key }) => key === 'diet')
  }

  get dietName(): string {
    return NAMES[this.order.diet]
  }

  get isAsking(): boolean {
    return this.why !== undefined
  }

  /** The control gives an option with no type. */
  typed = (option: unknown): AnyChoice => option as AnyChoice

  ask = (option: AnyChoice): void => {
    this.why = option
  }

  setOpen = (open: boolean): void => {
    if (!open) this.why = undefined
  }

  clear = (): void => {
    this.order.diet = 'none'
    this.why = undefined
    this.changed()
  }

  kosher = (): void => {
    this.order.diet = 'kosher'
    this.changed()
  }

  reset = (): void => {
    this.order = new Order()
    this.moved = ''
  }

  <template>
    <Banner @title="Configurator, on a Formwright form">
      <:default>
        A customer builds an order. After each choice the solver disables the options that cannot
        work. Pick Kosher, then ask why Buffet is off. The restaurants are sample data.
      </:default>
      <:actions>
        <Button @variant="outline" @size="sm" {{on "click" this.kosher}}>Kosher picked</Button>
        <Button @variant="outline" @size="sm" {{on "click" this.reset}}>Reset</Button>
      </:actions>
    </Banner>
    <Head
      @crumb="Configurator / preview"
      @title="Order configurator"
      @text="This is how a host app shows a Truss model to a customer: a Formwright form in configurator mode. Each change checks each option again, in your browser."
    ><Badge data-tone="accent">model: order-options v5</Badge></Head>
    <div class="ts-cols">
      <section class="ts-card ts-pad" aria-label="Order">
        <Form
          class="ts-form"
          @model={{this.order}}
          @name="order"
          @onChange={{this.changed}}
          @resetOnDestroy={{false}}
          as |f|
        >
          <f.Field
            @for="diet"
            @control="radio"
            @label="Dietary needs"
            @options={{this.diets}}
            @optionKey="value"
            @storeKey={{true}}
            as |field|
          >
            <field.Control @variant="card" as |option choice|>
              {{#let (this.typed choice) as |item|}}
                <option.Title>{{item.name}}</option.Title>
                <option.Description>{{item.text}}</option.Description>
              {{/let}}
            </field.Control>
          </f.Field>
          <f.Field
            @for="style"
            @control="radio"
            @label="Service style"
            @options={{this.styles}}
            @optionKey="value"
            @storeKey={{true}}
            as |field|
          >
            <field.Control @variant="card" as |option choice|>
              {{#let (this.typed choice) as |item|}}
                <option.Title>{{item.name}}</option.Title>
                <option.Description>
                  {{#if item.disabled}}
                    Not possible ·
                    <button
                      type="button"
                      class="ts-why"
                      aria-label="Why is {{item.name}} not possible?"
                      {{on "click" (fn this.ask item)}}
                    >Why not?</button>
                  {{else}}
                    {{item.text}}
                  {{/if}}
                </option.Description>
              {{/let}}
            </field.Control>
          </f.Field>
          <f.Field @for="people" @control="number" @label="People" as |field|>
            <field.Control @min={{1}} @max={{400}} class="ts-people" />
          </f.Field>
          <f.Field
            @for="slot"
            @control="radio"
            @label="Delivery"
            @options={{this.slots}}
            @optionKey="value"
            @storeKey={{true}}
            as |field|
          >
            <field.Control @variant="card" as |option choice|>
              {{#let (this.typed choice) as |item|}}
                <option.Title>{{item.name}}</option.Title>
                <option.Description>{{item.text}}</option.Description>
              {{/let}}
            </field.Control>
          </f.Field>
        </Form>
      </section>
      <Card @title="What the solver says">
        {{#if this.answer.closed.length}}
          <Callout @tone="warn" @title={{this.closedTitle}}>
            {{this.closedText}}
            cannot work with the other choices.
            {{this.moved}}
            {{this.answer.valid}}
            valid combinations remain.
          </Callout>
        {{else}}
          <Callout @tone="ok" @title="All styles are open.">
            {{this.answer.valid}}
            valid combinations remain.
          </Callout>
        {{/if}}
        <dl class="ts-kv">
          <dt>Solve</dt><dd>each option, {{this.answer.time}} ms</dd>
          <dt>Runtime</dt><dd>a small demo solver, not CP-SAT</dd>
          <dt>Rules</dt><dd>Order service rules · Restaurant facts</dd>
        </dl>
      </Card>
    </div>
    <Dialog @open={{this.isAsking}} @onOpenChange={{this.setOpen}} as |dialog|>
      <dialog.Content class="ts-dialog">
        <dialog.Header>
          <dialog.Title>Why {{this.why.name}} is not possible</dialog.Title>
          <dialog.Description>
            These rules block it with your other choices. Change one of your choices to open it.
          </dialog.Description>
        </dialog.Header>
        <ol>
          {{#each this.reasons key="key" as |reason|}}
            <li><b>{{reason.name}}</b> {{reason.text}}</li>
          {{/each}}
        </ol>
        <dialog.Footer>
          <Button @variant="outline" {{dialog.close}}>Close</Button>
          {{#if this.canClear}}
            <Button {{on "click" this.clear}}>Clear {{this.dietName}}</Button>
          {{/if}}
        </dialog.Footer>
      </dialog.Content>
    </Dialog>
  </template>
}
