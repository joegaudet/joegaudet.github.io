// The first thing on the Formwright site: the form of a new order. The form, its validator, its list
// and its states are the real ones. "Place order" saves in this page only.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { Form, type ErrorMap, type FormState, type SaveContext } from '@ember-formwright/ember'
import Frame from '../../shared/frame.gts'
import { calendarServices } from './shared/calendar.ts'
import { hosted } from './shared/hosted.gts'
import Json from './shared/json.gts'
import { quietly } from './shared/quiet.ts'
import './style.css'

class Item {
  @tracked name: string
  @tracked qty: number | null
  @tracked price: number | null

  constructor(name = '', qty: number | null = 1, price: number | null = null) {
    this.name = name
    this.qty = qty
    this.price = price
  }
}

class Address {
  @tracked city = 'Vancouver'
}

class Order {
  @tracked customer = 'Harlow and Reyes'
  @tracked email = 'orders@harlow'
  @tracked delivery: string | null = '2027-01-09'
  address = new Address()
  @tracked items = [new Item('Oak dining table', 1, 4850), new Item('Oak bench', 2, 640)]
}

const newItem = () => new Item()
const DATE: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
}
const STATES = ['clean', 'dirty', 'invalid', 'submitting']

/** Sunday is 0 and Saturday is 6. */
const weekend = (date: string) => new Date(`${date}T12:00:00`).getDay() % 6 === 0

/** The messages by path. The path '' has the message of the form, which f.Errors shows. */
function validate(order: Order): ErrorMap<Order> {
  const errors: Record<string, string[]> = {}
  if (!order.customer.trim()) errors['customer'] = ['Enter the customer']
  if (!/^\S+@\S+\.\S{2,}$/.test(order.email)) errors['email'] = ['Enter a full email address']
  if (!order.delivery) errors['delivery'] = ['Pick a day']
  else if (weekend(order.delivery)) errors['delivery'] = ['Deliveries run Monday to Friday']
  if (!order.address.city.trim()) errors['address.city'] = ['Enter the city']
  order.items.forEach((item, index) => {
    if (!item.name.trim()) errors[`items.${index}.name`] = ['Name the item']
    if (!item.qty || item.qty < 1) errors[`items.${index}.qty`] = ['1 or more']
  })
  const count = Object.keys(errors).length
  if (!order.items.length) errors[''] = ['Add an item to the order.']
  else if (count) errors[''] = [`Fix the ${count === 1 ? 'error' : `${count} errors`} above.`]
  return errors as ErrorMap<Order>
}

const LABELS: Record<string, string> = {
  customer: 'Customer',
  email: 'Email',
  delivery: 'Delivery date',
  'address.city': 'City',
}

/** What the state of the form means for the person who fills it in. */
function meaning(state: FormState<Order>, placed: string): string {
  const { status } = state
  if (status.isSubmitting)
    return 'The save is in flight. A second click joins it, and does not save twice.'
  if (status.isInvalid) {
    const path = Object.keys(state.errors).find(key => key !== '') ?? ''
    const name = LABELS[path] ?? 'the item'
    return `Focus goes to ${name}, the first field with an error. A screen reader reads the label and the error.`
  }
  if (placed) return `Placed, in this page only. The save had the Idempotency-Key ${placed}.`
  if (status.isDirty) return 'A field is different from its first value. Reset takes each one back.'
  return 'Each field has its first value.'
}

const eq = (a: string, b: string) => a === b
const isLong = (list: readonly unknown[]) => list.length > 3

class FormwrightDemo extends Component {
  readonly order = new Order()
  /** The start of the Idempotency-Key of the last save. */
  @tracked placed = ''

  get plain() {
    const { customer, email, delivery, address, items } = this.order
    return {
      customer,
      email,
      delivery,
      address: { city: address.city },
      items: items.map(({ name, qty }) => ({ name, qty })),
    }
  }

  /** A server that takes one second. */
  save = async (_: Order, { idempotencyKey }: SaveContext) => {
    await new Promise(resolve => setTimeout(resolve, 1000))
    this.placed = String(idempotencyKey ?? '').slice(0, 8)
  }

  changed = () => void (this.placed = '')

  /** The form starts as in the drawing: a person clicked "Place order" with two errors. */
  start = (element: HTMLElement) =>
    element.querySelector<HTMLButtonElement>('[type="submit"]')?.click()

  <template>
    <Frame @a="#6366f1" @at="#a9abf7" @label="An order form" class="fwo" data-fw-scheme="dark">
      <Form
        @model={{this.order}}
        @name="order"
        @validator={{validate}}
        @onSubmit={{this.save}}
        @onChange={{this.changed}}
        @didReset={{this.changed}}
        class="fwo-form"
        {{quietly this.start}}
        as |f|
      >
        <section class="fwo-fields">
          <h4>New order</h4>
          <div class="g fwo-two">
            <f.Field @for="customer" @label="Customer" />
            <f.Field @for="email" @control="email" @label="Email" />
            <f.Field @for="delivery" @control="date-picker" @label="Delivery date" as |field|>
              <field.Control
                @locale="en-GB"
                @dateFormat={{DATE}}
                @startOfWeek={{1}}
                @renderInPlace={{true}}
                @placeholder="Pick a day"
              />
            </f.Field>
            <f.Field @for="address.city" @label="City" />
          </div>
          <f.List
            @for="items"
            @add={{newItem}}
            @legend="Items"
            class="fwo-items"
            data-long={{if (isLong this.order.items) "true"}}
            as |l|
          >
            <l.Item as |item|>
              <item.Field @for="name" @label="Item" @placeholder="Item" />
              <item.Field @for="qty" @control="number" @label="Count" @min={{1}} />
              <item.Field
                @for="price"
                @control="currency"
                @label="Price"
                @currency="USD"
                @locale="en-US"
              />
              <item.Remove><svg viewBox="0 0 16 16" aria-hidden="true"><path
                    d="M4 4l8 8M12 4l-8 8"
                  /></svg></item.Remove>
            </l.Item>
            <l.Empty>No items yet.</l.Empty>
            <l.Add>Add an item</l.Add>
          </f.List>
          <div class="lt r sb fwo-foot">
            <f.Errors />
            <span class="r">
              <f.Reset>Reset</f.Reset>
              <f.Submit>Place order</f.Submit>
            </span>
          </div>
        </section>
        <section class="ll f0 fwo-side">
          <h4>The model, as you type</h4>
          <Json @value={{this.plain}} class="fwo-json" />
          <h4 class="fwo-state">The state of the form</h4>
          <ul class="r mo">
            {{#each STATES as |name|}}
              <li aria-current={{if (eq name f.state.status.value) "true"}}>{{name}}</li>
            {{/each}}
          </ul>
          <p class="s" role="status">{{meaning f.state this.placed}}</p>
        </section>
      </Form>
    </Frame>
  </template>
}

export default hosted(FormwrightDemo, calendarServices)
