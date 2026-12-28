// The first thing on the Lattice site: the same orders as a table, a board, a list and a sheet. Sort
// or edit the table, move a card, or change a cell: the other views follow.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { on } from '@ember/modifier'
import { htmlSafe } from '@ember/template'
import { modifier } from 'ember-modifier'
import type { TOC } from '@ember/component/template-only'
import { EditController } from '@ember-lattice/editing'
import { LatticeBoard, LatticeGrid, LatticeList, type GridRow } from '@ember-lattice/ember'
import '@ember-lattice/theme/lattice.css'
import Frame from '../../shared/frame.gts'
import { STATUS_COLOR, STATUSES, usd, type Status } from '../../shared/shop.ts'
import { Orders, SHEET_ROWS, type Row } from './orders.ts'
import type { OrderBook } from './sheet.gts'
import './style.css'

const WOOD: Record<number, string> = {
  1042: '#b98a54',
  1041: '#8d9a70',
  1040: '#6b4a35',
  1039: '#a98a63',
  1038: '#7c3b2c',
  1037: '#c9a877',
  1036: '#b98a54',
  1035: '#6b4a35',
}
const LANES: Status[] = ['Approved', 'Cutting', 'Finishing']
const COLUMNS = ['A', 'B', 'C', 'D']

const idOf = (row: Row) => String(row.id)
const statusOf = (row: Row) => row.status
const itemOf = (row: Row) => row.item
const money = (value: unknown) => usd(Number(value))
const whole = (value: number) => usd(value).replace(/\.00$/, '')
const wood = (row: Row) => htmlSafe(`background: ${WOOD[row.id]}`)
const color = (status: Status) => htmlSafe(`color: ${STATUS_COLOR[status]}`)
const toNumber = (text: string) => Number(text.replace(/[$,]/g, ''))
const lineOf = (index: number) => index + 2

const StatusText: TOC<{ Args: { status: Status } }> = <template>
  <span class="r la-status"><span class="d" style={{color @status}}></span>{{@status}}</span>
</template>

type SheetModule = typeof import('./sheet.gts')

export default class LatticeDemo extends Component {
  orders = new Orders()
  narrow = matchMedia('(width <= 760px)').matches
  @tracked sheet?: { view: SheetModule['default']; book: OrderBook }
  @tracked sheetWidth = 0
  #loading = false

  editing = new EditController({
    onCellEdit: (row: GridRow, column: string, value: unknown) => {
      this.orders.setCell(Number(row.id), column, value)
      return Promise.resolve()
    },
  })

  /** Loads the sheet the first time that a person comes to the demo. */
  load = async (): Promise<void> => {
    if (this.#loading) return
    this.#loading = true
    const { default: view, OrderBook: Book } = await import('./sheet.gts')
    // The row numbers of a LatticeSheet have 48 px.
    const free = this.sheetWidth - 48
    const [item, qty] = [Math.round(free * 0.372), Math.round(free * 0.163)]
    const unit = Math.round(free * 0.2326)
    const widths = { item, qty, unit, total: free - item - qty - unit }
    const book = await Book.open(this.orders, widths)
    if (!this.isDestroying) this.sheet = { view, book }
  }

  measure = modifier((element: HTMLElement) => {
    this.sheetWidth = element.clientWidth
  })

  move = (row: Row, lane: Status, index: number): void => {
    this.orders.move(row, lane, index)
    this.orders.selected = row.id
  }

  /** A click on an order in a view selects it in the table, the board and the list. */
  select = (event: Event): void => {
    const part = (event.target as Element).closest<HTMLElement>('[data-row-id], [data-item-id]')
    const id = Number(part?.dataset['rowId'] ?? part?.dataset['itemId'])
    if (id) this.orders.selected = id
  }

  get state() {
    return { rowSelection: { [this.orders.selected]: true } }
  }

  isSelected = (row: Row): boolean => row.id === this.orders.selected

  /** The cells of the sheet, before the sheet loads. */
  get cells(): Row[] {
    return this.orders.newest.slice(0, SHEET_ROWS)
  }

  get sum(): number {
    return this.cells.reduce((sum, row) => sum + row.total, 0)
  }

  <template>
    <Frame
      @a="#c13bd6"
      @at="#dd93e8"
      @label="The same orders as a table, a board, a list and a sheet"
      class="la"
      {{on "pointerover" this.load}}
      {{on "pointerdown" this.load}}
      {{on "focusin" this.load}}
    >
      <section class="la-pane lr lb la-table" {{on "click" this.select}}>
        <header class="r sb"><h4>Table</h4><span class="m">{{this.orders.rows.length}}
            orders</span></header>
        <div class="la-body">
          <LatticeGrid
            @data={{this.orders.newest}}
            @getRowId={{idOf}}
            @label="Orders as a table"
            @rowHeight={{44}}
            @editing={{this.editing}}
            @state={{this.state}}
            as |g|
          >
            <g.Column @id="id" @label="Order" @size={{if this.narrow 64 80}} @sortable={{true}}>
              <:cell as |c|><span class="m num">{{c.text}}</span></:cell>
            </g.Column>
            <g.Column
              @id="item"
              @label="Item"
              @size={{if this.narrow 128 253}}
              @flex={{1}}
              @sortable={{true}}
            >
              <:cell as |c|>
                <span class="la-item"><b>{{c.data.item}}</b><span
                    class="m"
                  >{{c.data.customer}}</span></span>
              </:cell>
            </g.Column>
            <g.Column
              @id="status"
              @label="Status"
              @size={{if this.narrow 98 106}}
              @sortable={{true}}
              @editor="select"
              @options={{STATUSES}}
            >
              <:cell as |c|><StatusText @status={{c.data.status}} /></:cell>
            </g.Column>
            <g.Column
              @id="total"
              @label="Total"
              @size={{100}}
              @sortable={{true}}
              @editor="number"
              @parse={{toNumber}}
              @format={{money}}
              @align="end"
            />
          </LatticeGrid>
        </div>
      </section>

      <section class="la-pane lb la-board" {{on "click" this.select}}>
        <header class="r sb">
          <h4>Board</h4><span class="m">Move a card to change its status</span>
        </header>
        <LatticeBoard
          @items={{this.orders.rows}}
          @label="Orders as a board"
          @getItemId={{idOf}}
          @laneOf={{statusOf}}
          @cardLabel={{itemOf}}
          @onMove={{this.move}}
          @estimateSize={{63}}
          @headingLevel={{5}}
          @dropPlace="gap"
          @lanes={{LANES}}
          as |row|
        >
          <div class="la-card" data-selected={{if (this.isSelected row) "true"}}>
            <b>{{row.item}}</b><span class="m num">{{usd row.total}}</span>
          </div>
        </LatticeBoard>
      </section>

      <section class="la-pane lr la-list" {{on "click" this.select}}>
        <header class="r sb"><h4>List</h4><span class="m">Newest first</span></header>
        <div class="la-body lt">
          <LatticeList
            @items={{this.orders.newest}}
            @label="Orders as a list"
            @getItemId={{idOf}}
            @estimateSize={{56}}
            as |row|
          >
            <div class="r la-order">
              <span class="la-wood" style={{wood row}}></span>
              <span class="la-item"><b>{{row.item}}</b><span class="m">{{row.customer}}, order
                  {{row.id}}</span></span>
              <StatusText @status={{row.status}} />
            </div>
          </LatticeList>
        </div>
      </section>

      <section class="la-pane la-sheet">
        <header class="r sb"><h4>Sheet</h4><span class="m">Same rows, with formulas</span></header>
        <div class="la-body lt" {{this.measure}}>
          {{#if this.sheet}}
            {{#let (component this.sheet.view) as |OrderSheet|}}
              <OrderSheet @book={{this.sheet.book}} />
            {{/let}}
          {{else}}
            <div class="r la-formula"><span class="mo m">D7</span><span
                class="mo"
              >=SUM(D2:D6)</span></div>
            <div class="g mo la-cells">
              <span class="lt lr f0 m la-n la-top"></span>
              {{#each COLUMNS as |letter|}}<span
                  class="lt lr f0 m la-n la-top"
                >{{letter}}</span>{{/each}}
              <span class="lt lr f0 m la-n">1</span>
              <b class="lt lr">Item</b><b class="lt lr la-end">Qty</b><b
                class="lt lr la-end"
              >Unit</b><b class="lt lr la-end">Total</b>
              {{#each this.cells as |row index|}}
                <span class="lt lr f0 m la-n">{{lineOf index}}</span>
                <span class="lt lr">{{row.item}}</span>
                <span class="lt lr la-end">{{row.qty}}</span>
                <span class="lt lr la-end">{{whole row.unit}}</span>
                <span class="lt lr la-end">{{whole row.total}}</span>
              {{/each}}
              <span class="lt lr f0 m la-n">7</span>
              <b class="lt lr">Total</b><b class="lt lr"></b><b class="lt lr"></b><b
                class="lt lr la-end la-active"
              >{{whole this.sum}}</b>
            </div>
          {{/if}}
        </div>
      </section>
    </Frame>
  </template>
}
