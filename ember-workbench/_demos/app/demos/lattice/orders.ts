// The orders of the four views. Each view reads `rows`, and each edit makes a new list.
import { tracked } from '@glimmer/tracking'
import { ORDERS, STATUSES, type Status } from '../../shared/shop.ts'

export interface Row {
  id: number
  item: string
  customer: string
  status: Status
  qty: number
  unit: number
  total: number
}

/** The rows of the sheet: the newest five orders. */
export const SHEET_ROWS = 5

export class Orders {
  @tracked rows: Row[] = ORDERS.slice(0, 8).map(({ total, ...order }) => ({
    ...order,
    qty: 1,
    unit: total,
    total,
  }))
  @tracked selected = 1042
  /** The sheet gets each edit of the other views. */
  onEdit?: () => void

  update(id: number, changes: Partial<Row>): void {
    this.rows = this.rows.map(row => {
      if (row.id !== id) return row
      const next = { ...row, ...changes }
      return { ...next, total: next.qty * next.unit }
    })
    this.onEdit?.()
  }

  /** A new total is a new price of one piece. */
  setCell(id: number, column: string, value: unknown): void {
    if (column === 'status' && STATUSES.includes(value as Status)) {
      this.update(id, { status: value as Status })
    }
    const total = Number(value)
    if (column === 'total' && total >= 0) {
      const row = this.rows.find(({ id: other }) => other === id)!
      this.update(id, { unit: total / row.qty })
    }
  }

  /** A card goes to a lane, before the card that is at `index` there. */
  move(row: Row, status: Status, index: number): void {
    const rest = this.rows.filter(({ id }) => id !== row.id)
    const next = rest.filter(other => other.status === status)[index]
    rest.splice(next ? rest.indexOf(next) : rest.length, 0, { ...row, status })
    this.rows = rest
  }

  /** The order of the list and of the sheet: the newest first. A move in the board does not change it. */
  get newest(): Row[] {
    return [...this.rows].sort((a, b) => b.id - a.id)
  }
}
