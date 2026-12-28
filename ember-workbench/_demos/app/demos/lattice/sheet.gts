// The sheet view: a LatticeSheet on the IronCalc formula engine. It loads when a person comes to the
// demo, because the engine is a large file. Before that, the demo shows the same cells as text.
import { modifier } from 'ember-modifier'
import type { TOC } from '@ember/component/template-only'
import { EditController } from '@ember-lattice/editing'
import { createIronCalcEngine } from '@ember-lattice/formula-ironcalc'
import { Workbook, type WorkbookDoc, type WorkbookOp } from '@ember-lattice/sheet'
import { LatticeSheet, sheetCellEdit } from '@ember-lattice/sheet/surface'
import { SHEET_ROWS, type Orders, type Row } from './orders.ts'

const SHEET = 'orders'
const MONEY = '$#,##0'
const rowId = (row: Row) => `o${row.id}`

function docOf(rows: Row[], widths: Record<string, number>): WorkbookDoc {
  const first = rowId(rows[0]!)
  const last = rowId(rows.at(-1)!)
  const head = Object.entries({ item: 'Item', qty: 'Qty', unit: 'Unit', total: 'Total' })
  return {
    styles: { head: { bold: true }, end: { bold: true, align: 'right' } },
    sheets: [
      {
        id: SHEET,
        name: 'Orders',
        rows: ['head', ...rows.map(rowId), 'sum'],
        cols: ['item', 'qty', 'unit', 'total'],
        colSizes: widths,
        cells: [
          ...head.map(([col, value]) => ({
            row: 'head',
            col,
            value,
            style: col === 'item' ? 'head' : 'end',
          })),
          ...rows.flatMap(row => [
            { row: rowId(row), col: 'item', value: row.item },
            { row: rowId(row), col: 'qty', value: row.qty },
            { row: rowId(row), col: 'unit', value: row.unit, format: MONEY },
            {
              row: rowId(row),
              col: 'total',
              formula: `={{qty,${rowId(row)}}}*{{unit,${rowId(row)}}}`,
              format: MONEY,
            },
          ]),
          { row: 'sum', col: 'item', value: 'Total', style: 'head' },
          {
            row: 'sum',
            col: 'total',
            formula: `=SUM({{total,${first}:total,${last}}})`,
            format: MONEY,
            style: 'head',
          },
        ],
      },
    ],
  }
}

/** The workbook of the orders. An edit of a cell goes to the orders, and an edit of an order comes here. */
export class OrderBook extends Workbook {
  orders!: Orders
  editing = new EditController({ onCellEdit: sheetCellEdit })

  static async open(orders: Orders, widths: Record<string, number>): Promise<OrderBook> {
    const book = new OrderBook(await createIronCalcEngine())
    await book.load(docOf(orders.newest.slice(0, SHEET_ROWS), widths))
    book.orders = orders
    orders.onEdit = book.write
    return book
  }

  override async apply(ops: WorkbookOp[]) {
    const changes = await super.apply(ops)
    if (this.orders) this.#read()
    return changes
  }

  #number(row: string, col: string): number {
    const value = this.sheet(SHEET).cell(row, col)?.computed
    return typeof value === 'number' ? value : 0
  }

  /** The cells to the orders. */
  #read(): void {
    for (const row of this.orders.newest.slice(0, SHEET_ROWS)) {
      const id = rowId(row)
      const changes = {
        item: String(this.sheet(SHEET).cell(id, 'item')?.computed ?? ''),
        qty: this.#number(id, 'qty'),
        unit: this.#number(id, 'unit'),
      }
      const same = changes.item === row.item && changes.qty === row.qty && changes.unit === row.unit
      if (!same) this.orders.update(row.id, changes)
    }
  }

  /** The orders to the cells: the values that are different. */
  write = (): void => {
    const ops = this.orders.newest.slice(0, SHEET_ROWS).flatMap((row): WorkbookOp[] => {
      const id = rowId(row)
      if (this.#number(id, 'unit') === row.unit) return []
      return [{ type: 'setCell', sheet: SHEET, row: id, col: 'unit', value: row.unit }]
    })
    if (ops.length > 0) void super.apply(ops)
  }
}

/** The sum is the active cell of the drawing. The grid takes the cell of a focus event, so the page keeps its focus. */
const startAtSum = modifier((element: HTMLElement) => {
  requestAnimationFrame(() => {
    if (element.contains(document.activeElement)) return
    element
      .querySelector('[data-row-id="sum"] [data-column-id="total"]')
      ?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
  })
})

const OrderSheet: TOC<{ Args: { book: OrderBook } }> = <template>
  <LatticeSheet
    @workbook={{@book}}
    @label="Orders as a sheet"
    @editing={{@book.editing}}
    @rowHeight={{29}}
    {{startAtSum}}
  />
</template>

export default OrderSheet
