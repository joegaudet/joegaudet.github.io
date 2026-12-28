// The first thing on the Joinery site: a small orders app, made only of Joinery components. Edit an
// order, save it, undo it.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { registerDestructor } from '@ember/destroyable'
import type Owner from '@ember/owner'
import type { TOC } from '@ember/component/template-only'
import { array, fn, get, hash } from '@ember/helper'
import { on } from '@ember/modifier'
import {
  Button,
  SidebarProvider,
  Table,
  Tabs,
  Toaster,
  toastsFor,
  type Toasts,
} from '@ember-joinery/ember'
import Frame from '../../shared/frame.gts'
import { ownToasts, quiet } from './_kit/quiet.ts'
import EditOrder from './edit.gts'
import {
  FILTERS,
  VIEWS,
  countOf,
  filterOrders,
  initialOrders,
  newOrder,
  price,
  saveCsv,
  sheetOf,
  type Filter,
  type Order,
  type Sheet,
  type View,
} from './model.ts'
import './style.css'

/** The number of the order in a row. */
const idOf = (row: readonly unknown[]): string => String(row[0])

const Check: TOC<object> = <template>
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
</template>

const narrow = matchMedia('(width <= 760px)')
const eq = (a: unknown, b: unknown) => a === b

export default class JoineryDemo extends Component {
  @tracked orders = initialOrders()
  @tracked view: View = 'Orders'
  @tracked filter: Filter = 'all'
  /** The order in the dialog. The drawing has order 1042 open. A phone has no room for that. */
  @tracked editing: Order | undefined = narrow.matches ? undefined : this.orders[0]
  @tracked isUsed = false
  #toasts: Toasts

  constructor(owner: Owner, args: object) {
    super(owner, args)
    ownToasts(this, owner)
    quiet(this)
    this.#toasts = toastsFor(owner)
    const saved = this.orders
    const before = saved.map(order =>
      order.id === 1041 ? { ...order, status: 'Cutting' as const } : order,
    )
    this.#toast('Order 1041 saved', before, Infinity)
    // The ten seconds of the first toast start when a person uses the demo.
    const start = () => {
      this.isUsed = true
      timer = setTimeout(() => this.#toasts.dismiss('first'), 10_000)
    }
    let timer: ReturnType<typeof setTimeout> | undefined
    window.addEventListener('pointerdown', start, { once: true })
    registerDestructor(this, () => {
      clearTimeout(timer)
      window.removeEventListener('pointerdown', start)
    })
  }

  #toast(title: string, before: Order[], duration = 10_000): void {
    if (duration !== Infinity) this.#toasts.dismiss('first')
    this.#toasts.success(title, {
      ...(duration === Infinity && { id: 'first' }),
      description: 'Undo is open for 10 seconds',
      duration,
      action: { label: 'Undo', onClick: () => (this.orders = before) },
    })
  }

  get visible(): Order[] {
    return filterOrders(this.orders, this.filter)
  }
  get sheet(): Sheet {
    return sheetOf(this.view, this.orders)
  }
  get isNew(): boolean {
    return !this.orders.some(order => order.id === this.editing?.id)
  }

  count = (view: View) => countOf(view, this.orders)
  setFilter = (filter: string) => (this.filter = filter as Filter)
  close = () => (this.editing = undefined)
  create = () => (this.editing = newOrder(this.orders))
  edit = (order: Order) => (this.editing = order)

  show = (view: View, setOpenMobile: (open: boolean) => void): void => {
    this.view = view
    this.editing = undefined
    setOpenMobile(false)
  }

  save = (order: Order): void => {
    const before = this.orders
    this.orders = this.isNew
      ? [order, ...before]
      : before.map(other => (other.id === order.id ? order : other))
    this.editing = undefined
    this.#toast(`Order ${order.id} saved`, before)
  }

  approve = (id: string): void => {
    const before = this.orders
    this.orders = before.map(order =>
      order.id === Number(id) ? { ...order, status: 'Approved' } : order,
    )
    this.#toast(`Order ${id} approved`, before)
  }

  exportCsv = (): void => {
    const name = `${this.view.toLowerCase()}.csv`
    const columns = ['Order', 'Item', 'Customer', 'Status', 'Total']
    const cells = (order: Order) =>
      [order.id, order.item, order.customer, order.status, order.total].map(String)
    const sheet = this.view === 'Orders' ? { columns, rows: this.visible.map(cells) } : this.sheet
    saveCsv(name, sheet)
    this.#toasts.message(`${name} has ${sheet.rows.length} rows`)
  }

  <template>
    <Frame @a="#d97a16" @at="#eab67f" @label="An orders app" class="jo">
      <SidebarProvider @cookieName={{false}} @keyboardShortcut={{false}} as |s|>
        <s.Sidebar @mobileTitle="Alder and Finch" @mobileDescription="The parts of the app">
          <s.Header class="q">Alder and Finch</s.Header>
          <s.Content>
            <s.Menu>
              {{#each VIEWS as |view|}}
                <s.MenuItem>
                  <s.MenuButton
                    @isActive={{eq view this.view}}
                    aria-current={{if (eq view this.view) "page"}}
                    {{on "click" (fn this.show view s.setOpenMobile)}}
                  >
                    <span>{{view}}</span>
                    <span class="m num">{{this.count view}}</span>
                  </s.MenuButton>
                </s.MenuItem>
              {{/each}}
            </s.Menu>
          </s.Content>
        </s.Sidebar>
        <div class="jo-main">
          <div class="r sb lb jo-bar">
            <span class="r">
              <s.Trigger class="jo-trigger" />
              <h1 class="q">{{this.view}}</h1>
            </span>
            <span class="r">
              <Button @variant="outline" {{on "click" this.exportCsv}}>Export</Button>
              <Button {{on "click" this.create}}>New order</Button>
            </span>
          </div>
          {{#if (eq this.view "Orders")}}
            <Tabs @value={{this.filter}} @onValueChange={{this.setFilter}} class="jo-tabs" as |t|>
              <t.List>
                {{#each FILTERS as |filter|}}
                  <t.Trigger @value={{filter.value}}>{{filter.label}}</t.Trigger>
                {{/each}}
              </t.List>
              <t.Content
                @value={{this.filter}}
                class="jo-list {{if this.editing 'jo-dim'}} {{if this.isUsed 'jo-used'}}"
              >
                <Table class="jo-orders" as |table|>
                  <table.Header>
                    <table.Row>
                      <table.Head>Order</table.Head>
                      <table.Head>Item</table.Head>
                      <table.Head>Status</table.Head>
                      <table.Head>Total</table.Head>
                    </table.Row>
                  </table.Header>
                  <table.Body>
                    {{#each this.visible key="id" as |order|}}
                      <table.Row
                        data-state={{if (eq order.id this.editing.id) "selected"}}
                        {{on "click" (fn this.edit order)}}
                      >
                        <table.Cell class="m num">{{order.id}}</table.Cell>
                        <table.Cell>
                          <Button
                            @variant="ghost"
                            class="jo-item"
                            {{on "click" (fn this.edit order)}}
                          >
                            <span class="q">{{order.item}}</span>
                            <span class="m">{{order.customer}}</span>
                          </Button>
                        </table.Cell>
                        <table.Cell>
                          <span class="r jo-status" data-status={{order.status}}>
                            <span class="d"></span>{{order.status}}
                          </span>
                        </table.Cell>
                        <table.Cell class="num">{{price order}}</table.Cell>
                      </table.Row>
                    {{/each}}
                  </table.Body>
                </Table>
              </t.Content>
            </Tabs>
          {{else}}
            <div class="jo-list jo-used">
              <Table class="jo-sheet" as |table|>
                <table.Header>
                  <table.Row>
                    {{#each this.sheet.columns as |column|}}<table.Head
                      >{{column}}</table.Head>{{/each}}
                    {{#if (eq this.view "Approvals")}}
                      <table.Head><span class="jo-hidden">Approve</span></table.Head>
                    {{/if}}
                  </table.Row>
                </table.Header>
                <table.Body>
                  {{#each this.sheet.rows as |row|}}
                    <table.Row>
                      {{#each row as |cell|}}<table.Cell>{{cell}}</table.Cell>{{/each}}
                      {{#if (eq this.view "Approvals")}}
                        <table.Cell>
                          <Button
                            @variant="outline"
                            @size="sm"
                            aria-label="Approve order {{get row '0'}}"
                            {{on "click" (fn this.approve (idOf row))}}
                          >Approve</Button>
                        </table.Cell>
                      {{/if}}
                    </table.Row>
                  {{else}}
                    <table.Row><table.Cell class="m">Nothing to do.</table.Cell></table.Row>
                  {{/each}}
                </table.Body>
              </Table>
            </div>
          {{/if}}
        </div>
      </SidebarProvider>
      {{#each (if this.editing (array this.editing) (array)) key="id" as |order|}}
        <EditOrder
          @order={{order}}
          @isNew={{this.isNew}}
          @onSave={{this.save}}
          @onClose={{this.close}}
        />
      {{/each}}
      <Toaster
        @position="bottom-right"
        @offset="18px"
        @mobileOffset="12px"
        @icons={{hash success=Check}}
      />
    </Frame>
  </template>
}
