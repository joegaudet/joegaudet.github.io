// The order desk. The parts, from the left: the sidebar (Joinery), the search (Scribe), the orders
// (Lattice), the automation (Spline), the people (Dovetail), the track (Switchyard), the map
// (Meridian), the delivery date (Formwright) and the chat (Foreman).
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import { modifier } from 'ember-modifier'
import type { ComponentLike } from '@glint/template'
import type Owner from '@ember/owner'
import { registerDestructor } from '@ember/destroyable'
import { Button, Dialog, ToggleGroup, asButton } from '@ember-joinery/ember'
import { setupJoineryForms } from '@ember-joinery/formwright'
import { Form } from '@ember-formwright/ember'
import { LiveCursors } from '@dovetail-ts/ember'
import { CommandPalette, PaletteMachine, defineCommand, type Option } from '@scribe-ts/palette'
import Frame from '../../shared/frame.gts'
import Automation from './flow.gts'
import Detail from './detail.gts'
import Lists from './lists.gts'
import { People } from './people.ts'
import { Desk, partsOf, type View } from './store.ts'
import './style.css'

// setupJoineryForms() adds the control "native-select". The types of the form do not have it.
const loose = (field: unknown) => field as ComponentLike<{ Args: Record<string, unknown> }>

setupJoineryForms({ only: ['input', 'text', 'number', 'select', 'native-select', 'date-picker'] })

const VIEWS: View[] = ['Orders', 'Deliveries', 'Customers', 'Stock', 'Approvals']
const isMac = /Mac|iPhone|iPad/.test(navigator.platform)
const is = (a: unknown, b: unknown) => a === b

class NewOrder {
  @tracked item = ''
  @tracked customer = 'Studio Pell'
  @tracked total: number | null = 1200
}

const validate = (order: NewOrder) => ({
  ...(order.item.trim() ? {} : { item: ['Write what we make'] }),
  ...(order.total && order.total > 0 ? {} : { total: ['Write a price above zero'] }),
})

interface Signature {
  Args: {
    desk: Desk
    /** The demo is in the picture of the list, on a narrow window. */
    part?: boolean
  }
}

class OrderDesk extends Component<Signature> {
  desk = this.args.desk
  people = new People()
  palette = new PaletteMachine({ commands: this.commands, debounce: 0 })
  /** The part that a phone shows. */
  @tracked pane = 'list'
  #root: HTMLElement | null = null

  constructor(owner: Owner, args: Signature['Args']) {
    super(owner, args)
    this.desk.onMoved = order => {
      if (this.#root) void this.people.help(this.desk, order, this.#root)
    }
    registerDestructor(this, () => this.people.destroy())
  }

  get commands() {
    const { desk } = this
    const order = (q: string, only?: (id: number) => boolean): Option[] =>
      desk.orders
        .filter(o => !only || only(o.id))
        .filter(o =>
          `${o.id} ${o.item} ${o.customer} ${o.status}`.toLowerCase().includes(q.toLowerCase()),
        )
        .map(o => ({
          label: `${o.id} ${o.item}`,
          value: String(o.id),
          description: o.customer,
          kind: o.status,
        }))
    return [
      defineCommand({
        id: 'open',
        title: 'Open an order',
        aliases: ['find', 'search', 'customer'],
        steps: [
          {
            name: 'order',
            title: 'Write a number, an item or a customer',
            options: async q => ({ options: order(q).slice(0, 12), next: null }),
          },
        ],
        run: ({ args }) => {
          desk.show('Orders')
          this.openOrder(Number(args['order']))
        },
      }),
      defineCommand({
        id: 'approve',
        title: 'Approve an order',
        aliases: ['draft'],
        steps: [
          {
            name: 'order',
            title: 'Choose a draft',
            options: async q => ({
              options: order(q, id => desk.drafts.some(o => o.id === id)),
              next: null,
            }),
          },
        ],
        run: ({ args }) => {
          const found = desk.drafts.find(o => o.id === Number(args['order']))
          if (!found) return
          desk.select(found.id)
          desk.move(found, 'Approved')
        },
      }),
      defineCommand({ id: 'new', title: 'New order', run: () => this.create() }),
      ...VIEWS.map(view =>
        defineCommand({ id: view, title: `Go to ${view}`, run: () => this.go(view) }),
      ),
    ]
  }

  counts = (view: View): number | null =>
    view === 'Orders'
      ? this.desk.orders.length
      : view === 'Deliveries'
        ? this.desk.deliveries.length
        : view === 'Approvals'
          ? this.desk.drafts.length
          : null

  newOrders = (): NewOrder[] => [new NewOrder()]
  customers = this.desk.customers.map(({ name }) => name)

  root = modifier((element: HTMLElement) => {
    this.#root = element
  })

  go = (view: View): void => {
    this.desk.show(view)
    this.pane = 'list'
  }

  openOrder = (id: number): void => {
    this.desk.select(id)
    this.pane = 'order'
  }

  setPane = (pane: string): void => {
    if (pane) this.pane = pane
  }

  search = (): void => this.palette.open({ values: {}, surfaces: [] })

  create = (): void => {
    this.desk.isCreating = true
  }

  setCreating = (open: boolean): void => {
    this.desk.isCreating = open
  }

  save = (order: NewOrder): void => {
    this.desk.create({ item: order.item.trim(), customer: order.customer, total: order.total! })
    this.pane = 'list'
  }

  setCutList = (open: boolean): void => {
    if (!open) this.desk.cutList = null
  }

  <template>
    <Frame
      @a="#c96a14"
      @at="#ffb27a"
      @label="The order desk of a furniture shop"
      class="od"
      data-pane={{this.pane}}
      data-part={{if @part "true"}}
    >
      <LiveCursors class="od-app" @presence={{this.people.presence}} {{this.root}}>
        <nav class="od-side" aria-label="Alder and Finch">
          <p class="od-shop">Alder and Finch</p>
          <button type="button" class="od-search" {{on "click" this.search}}>
            <span>Search</span><kbd class="mo">{{if isMac "⌘K" "Ctrl K"}}</kbd>
          </button>
          <div class="od-nav">
            {{#each VIEWS as |view|}}
              <button
                type="button"
                aria-current={{if (is view this.desk.view) "page"}}
                {{on "click" (fn this.go view)}}
              ><span>{{view}}</span>{{#let (this.counts view) as |count|}}<span
                    class="num m"
                  >{{count}}</span>{{/let}}</button>
            {{/each}}
          </div>
          <p class="od-me"><span aria-hidden="true">JG</span>Jo Gray</p>
          <p class="od-sim m">Mina and Priya are simulated</p>
        </nav>
        <section class="od-middle" aria-label={{this.desk.view}}>
          <div class="od-head">
            <h1>{{this.desk.view}}</h1>
            <Button @size="sm" {{on "click" this.create}}>New order</Button>
          </div>
          <Lists @desk={{this.desk}} @onPick={{fn this.setPane "order"}} />
          <Automation @desk={{this.desk}} />
        </section>
        <Detail @desk={{this.desk}} @presence={{this.people.presence}} />
      </LiveCursors>
      <ToggleGroup
        class="od-panes"
        @type="single"
        @value={{this.pane}}
        @onValueChange={{this.setPane}}
        aria-label="Part of the desk"
        as |g|
      >
        <g.Item @value="list">{{this.desk.view}}</g.Item>
        <g.Item @value="order">{{this.desk.selectedId}}</g.Item>
        <g.Item @value="flow">Automation</g.Item>
      </ToggleGroup>
      <p class="od-news" role="status">{{this.desk.news}}</p>
      <CommandPalette
        class="od-palette"
        @palette={{this.palette}}
        @label="Search the desk"
        @placeholder="Search, or type a command"
      />
      <Dialog @open={{this.desk.isCreating}} @onOpenChange={{this.setCreating}} as |d|>
        <d.Content class="od-dialog">
          <d.Header>
            <d.Title>New order</d.Title>
            <d.Description>It starts as a draft, and it waits for an approval.</d.Description>
          </d.Header>
          {{#each (this.newOrders) key="@identity" as |order|}}
            <Form
              @model={{order}}
              @validator={{validate}}
              @onSubmit={{this.save}}
              @resetOnDestroy={{false}}
              @name="new-order"
              as |f|
            >
              <div class="od-fields">
                <f.Field @for="item" @label="Item" @hint="For example: Oak desk" />
                {{#let (loose f.Field) as |Field|}}
                  <Field
                    @for="customer"
                    @control="native-select"
                    @label="Customer"
                    @options={{this.customers}}
                  />
                {{/let}}
                <f.Field @for="total" @control="number" @label="Total, in dollars" />
              </div>
              <d.Footer>
                <f.Submit {{asButton}}>Add the order</f.Submit>
              </d.Footer>
            </Form>
          {{/each}}
        </d.Content>
      </Dialog>
      {{#if this.desk.cutList}}
        <Dialog @open={{true}} @onOpenChange={{this.setCutList}} as |d|>
          <d.Content class="od-dialog">
            <d.Header>
              <d.Title>Cut list for {{this.desk.cutList.id}}</d.Title>
              <d.Description>{{this.desk.cutList.item}}, for
                {{this.desk.cutList.customer}}</d.Description>
            </d.Header>
            <table class="od-cuts">
              <thead><tr><th>Part</th><th>Size</th><th>Count</th></tr></thead>
              <tbody>
                {{#each (partsOf this.desk.cutList) as |cut|}}
                  <tr><td>{{cut.part}}</td><td class="num">{{cut.size}}</td><td
                      class="num"
                    >{{cut.count}}</td></tr>
                {{/each}}
              </tbody>
            </table>
            <p class="m od-sim">The demo has no printer. An app sends this page to one.</p>
          </d.Content>
        </Dialog>
      {{/if}}
    </Frame>
  </template>
}

/**
 * Makes the data of the desk after the first render, not in it: an order puts its machine in a state,
 * and Ember does not let a render change what it reads.
 */
export default class Start extends Component<{ Args: { part?: boolean } }> {
  @tracked desk: Desk | null = null

  constructor(owner: Owner, args: { part?: boolean }) {
    super(owner, args)
    // A demo has no application. The packages look for a translator in the owner, and find none.
    Object.assign(owner, { lookup: () => undefined, factoryFor: () => undefined })
    queueMicrotask(() => (this.desk = new Desk()))
  }

  <template>{{#if this.desk}}<OrderDesk @desk={{this.desk}} @part={{@part}} />{{/if}}</template>
}
