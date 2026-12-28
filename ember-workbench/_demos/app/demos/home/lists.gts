// The lists in the middle of the desk: Lattice grids, one for each item of the sidebar.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { htmlSafe } from '@ember/template'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import { modifier } from 'ember-modifier'
import '@ember-lattice/theme/lattice.css'
import { LatticeGrid } from '@ember-lattice/ember'
import { Button } from '@ember-joinery/ember'
import { STATUS_COLOR, usd, type Status } from '../../shared/shop.ts'
import { shortDay, type Desk, type OrderRecord, type View } from './store.ts'

const dot = (status: Status) => htmlSafe(`background: ${STATUS_COLOR[status]}`)
const idOf = (row: { id: number | string }) => String(row.id)
const same = (a: unknown, b: unknown) => a === b
const money = (value: unknown) => usd(Number(value))
const statusOf = (order: OrderRecord) => order.step
const dayOf = (order: OrderRecord) => order.delivery?.getTime() ?? 0
const enough = (row: { boards: number; need: number }) => row.boards >= row.need
/** The first column and the last column have the space at the two sides of the list. */
const FIXED = 78 + 104 + 106

export default class Lists extends Component<{ Args: { desk: Desk; onPick: () => void } }> {
  /** The first size is the one of the window, so the first paint has the right columns. */
  @tracked width = innerWidth <= 860 ? innerWidth : innerWidth - 535

  get narrow(): boolean {
    return this.width < 460
  }

  get statusSize(): number {
    return this.narrow ? 96 : 104
  }

  get totalSize(): number {
    return this.narrow ? 92 : 106
  }

  get side(): number {
    return this.width - 170
  }

  get left(): number {
    return this.width - 140
  }

  /** The first text column takes the free width. */
  get free(): number {
    return Math.max(140, this.width - (this.narrow ? 188 : FIXED))
  }

  get half(): number {
    return Math.max(80, Math.floor(this.width / 3))
  }

  measure = modifier((element: HTMLElement) => {
    const watch = new ResizeObserver(() => (this.width = element.clientWidth))
    watch.observe(element)
    return () => watch.disconnect()
  })

  is = (view: View): boolean => this.args.desk.view === view

  isSelected = (order: OrderRecord): boolean => this.args.desk.selectedId === order.id

  /** A click on any cell of a row selects its order. */
  pick = (event: MouseEvent): void => {
    const row = (event.target as Element).closest('.lt-body .lt-row')
    const id = row?.querySelector<HTMLElement>('[data-order]')?.dataset['order']
    if (!id) return
    this.args.desk.select(Number(id))
    if (!(event.target as Element).closest('button')) this.args.onPick()
  }

  activate = ({ row }: { row: { original: unknown } }): void => {
    const { id } = row.original as { id: number | string }
    if (typeof id !== 'number') return
    this.args.desk.select(id)
    this.args.onPick()
  }

  approve = (order: OrderRecord): void => {
    this.args.desk.select(order.id)
    this.args.desk.move(order, 'Approved')
  }

  <template>
    {{! The keyboard way is Enter on a cell (onCellActivate). }}
    {{! template-lint-disable no-invalid-interactive }}
    <div class="od-list" {{this.measure}} {{on "click" this.pick}}>
      {{#if (this.is "Orders")}}
        <LatticeGrid
          @data={{@desk.orders}}
          @getRowId={{idOf}}
          @label="Orders"
          @rowHeight={{46}}
          @onCellActivate={{this.activate}}
          as |g|
        >
          {{#unless this.narrow}}
            <g.Column @id="id" @label="Order" @size={{78}} @sortable={{true}} />
          {{/unless}}
          <g.Column @id="item" @label="Item" @size={{this.free}} @sortable={{true}}>
            <:cell as |c|>
              <span class="od-item" data-order={{c.data.id}} data-on={{this.isSelected c.data}}>
                <b>{{c.data.item}}</b><span class="m">{{c.data.customer}}</span>
              </span>
            </:cell>
          </g.Column>
          <g.Column
            @id="status"
            @label="Status"
            @value={{statusOf}}
            @size={{this.statusSize}}
            @sortable={{true}}
          >
            <:cell as |c|>
              <span class="od-status"><i style={{dot c.data.status}}></i>{{c.data.status}}</span>
            </:cell>
          </g.Column>
          <g.Column
            @id="total"
            @label="Total"
            @size={{this.totalSize}}
            @align="end"
            @sortable={{true}}
            @format={{money}}
          />
        </LatticeGrid>
      {{else if (this.is "Deliveries")}}
        <LatticeGrid
          @data={{@desk.deliveries}}
          @getRowId={{idOf}}
          @label="Deliveries"
          @rowHeight={{46}}
          @onCellActivate={{this.activate}}
          as |g|
        >
          <g.Column @id="item" @label="Item" @size={{this.side}} @sortable={{true}}>
            <:cell as |c|>
              <span class="od-item" data-order={{c.data.id}} data-on={{this.isSelected c.data}}>
                <b>{{c.data.item}}</b><span class="m">{{c.data.customer}}</span>
              </span>
            </:cell>
          </g.Column>
          <g.Column @id="day" @label="Goes out" @value={{dayOf}} @size={{170}} @sortable={{true}}>
            <:cell as |c|>{{shortDay c.data.delivery}}</:cell>
          </g.Column>
        </LatticeGrid>
      {{else if (this.is "Customers")}}
        <LatticeGrid
          @data={{@desk.customers}}
          @getRowId={{idOf}}
          @label="Customers"
          @rowHeight={{46}}
          as |g|
        >
          <g.Column @id="name" @label="Customer" @size={{this.half}} @sortable={{true}} />
          <g.Column
            @id="count"
            @label="Orders"
            @size={{this.half}}
            @align="end"
            @sortable={{true}}
          />
          <g.Column
            @id="total"
            @label="Total"
            @size={{this.half}}
            @align="end"
            @sortable={{true}}
            @format={{money}}
          />
        </LatticeGrid>
      {{else if (this.is "Stock")}}
        <LatticeGrid
          @data={{@desk.stock}}
          @getRowId={{idOf}}
          @label="Stock"
          @rowHeight={{46}}
          as |g|
        >
          <g.Column @id="wood" @label="Wood" @size={{this.half}} @sortable={{true}} />
          <g.Column
            @id="boards"
            @label="Boards here"
            @size={{this.half}}
            @align="end"
            @sortable={{true}}
          />
          <g.Column
            @id="need"
            @label="For one order"
            @size={{this.half}}
            @align="end"
            @sortable={{true}}
          >
            <:cell as |c|>
              <span class={{if (enough c.data) "" "wa"}}>{{c.data.need}}{{unless
                  (enough c.data)
                  ", too few"
                }}</span>
            </:cell>
          </g.Column>
        </LatticeGrid>
      {{else}}
        {{#if (same @desk.drafts.length 0)}}
          <p class="od-none">No order waits for an approval.</p>
        {{else}}
          <LatticeGrid
            @data={{@desk.drafts}}
            @getRowId={{idOf}}
            @label="Approvals"
            @rowHeight={{46}}
            @onCellActivate={{this.activate}}
            as |g|
          >
            <g.Column @id="item" @label="Item" @size={{this.left}} @sortable={{true}}>
              <:cell as |c|>
                <span class="od-item" data-order={{c.data.id}} data-on={{this.isSelected c.data}}>
                  <b>{{c.data.item}}</b><span class="m">{{c.data.customer}}, {{c.data.price}}</span>
                </span>
              </:cell>
            </g.Column>
            <g.Column @id="approve" @label="Approve" @size={{140}} @align="end">
              <:cell as |c|>
                <Button
                  @size="sm"
                  @variant="outline"
                  aria-label="Approve order {{c.data.id}}"
                  {{on "click" (fn this.approve c.data)}}
                >Approve</Button>
              </:cell>
            </g.Column>
          </LatticeGrid>
        {{/if}}
      {{/if}}
    </div>
  </template>
}
