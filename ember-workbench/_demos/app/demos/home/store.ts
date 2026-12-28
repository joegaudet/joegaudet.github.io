// The data of the desk, and what a person can do with it. All parts read this one store.
import { tracked } from '@glimmer/tracking'
import { ORDERS, STATUSES, usd, type Order, type Status } from '../../shared/shop.ts'
import { EVENT, OrderMachine, OrderState } from './order-machine.ts'
import '@switchyard-ts/ember'

export type View = 'Orders' | 'Deliveries' | 'Customers' | 'Stock' | 'Approvals'

export interface Board {
  id: string
  wood: string
  boards: number
  need: number
}

const FIRST = ['Oak', 'Ash', 'Walnut', 'Cherry', 'Maple', 'Birch']
const THINGS = [
  'side table',
  'wall shelf',
  'coat rack',
  'coffee table',
  'stool',
  'cabinet',
  'mirror frame',
]
const CUSTOMERS = [...new Set(ORDERS.map(order => order.customer))]

/** The older orders of the shop, so that the list has the 42 orders that the sidebar tells. */
const OLDER: Order[] = Array.from({ length: 32 }, (_, i) => ({
  id: 1032 - i,
  item: `${FIRST[i % 6]} ${THINGS[i % 7]}`,
  customer: CUSTOMERS[(i * 3) % CUSTOMERS.length]!,
  status: i === 4 || i === 9 ? 'Draft' : i < 14 && i % 3 === 0 ? 'Finishing' : 'Shipped',
  total: 240 + ((i * 370) % 2900),
}))

/** Order 1042 has a date that the shop cannot keep: 9 January 2027 is a Saturday. */
const day = (date: number) => new Date(2027, 0, date)
const FIRST_DAYS: Record<number, Date> = { 1042: day(9) }

export const isWorkday = (date: Date | null): boolean =>
  date !== null && date.getDay() !== 0 && date.getDay() !== 6

export const shortDay = (date: Date | null): string =>
  date === null
    ? 'No date'
    : [
        date.toLocaleDateString('en-US', { weekday: 'short' }),
        date.getDate(),
        date.toLocaleDateString('en-US', { month: 'short' }),
        date.getFullYear(),
      ].join(' ')

const woodOf = (item: string): string => FIRST.find(wood => item.startsWith(wood)) ?? 'Oak'

/** One order with its machine. The status is the state of the machine. */
export class OrderRecord {
  readonly id: number
  readonly item: string
  readonly customer: string
  readonly total: number
  readonly machine = new OrderMachine()
  @tracked delivery: Date | null

  constructor(order: Order) {
    this.id = order.id
    this.item = order.item
    this.customer = order.customer
    this.total = order.total
    const next = day(11 + (order.id % 5))
    this.delivery = FIRST_DAYS[order.id] ?? next
    this.machine.hasDelivery = () => isWorkday(this.delivery)
    this.machine.restore({ configuration: [order.status.toLowerCase()] })
  }

  get status(): Status {
    const { value } = this.machine.state as OrderState
    return STATUSES.find(status => status.toLowerCase() === value)!
  }

  get price(): string {
    return usd(this.total)
  }

  get wood(): string {
    return woodOf(this.item)
  }

  get step(): number {
    return STATUSES.indexOf(this.status)
  }

  can(status: Status): boolean {
    const event = EVENT[status]
    return event !== null && this.machine.can[event]!
  }
}

export class Desk {
  @tracked orders = [...ORDERS, ...OLDER].map(order => new OrderRecord(order))
  @tracked stock: Board[] = [
    { id: 'Oak', wood: 'Oak', boards: 3, need: 5 },
    { id: 'Ash', wood: 'Ash', boards: 14, need: 4 },
    { id: 'Walnut', wood: 'Walnut', boards: 11, need: 6 },
    { id: 'Cherry', wood: 'Cherry', boards: 8, need: 2 },
    { id: 'Maple', wood: 'Maple', boards: 16, need: 6 },
    { id: 'Birch', wood: 'Birch', boards: 22, need: 4 },
  ]
  @tracked selectedId = 1042
  @tracked view: View = 'Orders'
  @tracked isCreating = false
  /** The order whose cut list is open, or null. */
  @tracked cutList: OrderRecord | null = null
  /** The last thing that happened, for the screen reader and the line in the flow. */
  @tracked news = ''
  onApproved: (order: OrderRecord) => void = () => {}
  onMoved: (order: OrderRecord) => void = () => {}

  get selected(): OrderRecord {
    return this.orders.find(order => order.id === this.selectedId)!
  }

  get drafts(): OrderRecord[] {
    return this.orders.filter(order => order.status === 'Draft')
  }

  get deliveries(): OrderRecord[] {
    return this.orders.filter(order => order.status === 'Finishing')
  }

  get customers(): { id: string; name: string; count: number; total: number }[] {
    const names = [...new Set(this.orders.map(order => order.customer))]
    return names.map(name => {
      const orders = this.orders.filter(order => order.customer === name)
      return {
        id: name,
        name,
        count: orders.length,
        total: orders.reduce((n, o) => n + o.total, 0),
      }
    })
  }

  hasStock(order: OrderRecord): boolean {
    const board = this.stock.find(({ wood }) => wood === order.wood)
    return board !== undefined && board.boards >= board.need
  }

  select = (id: number): void => {
    this.selectedId = id
  }

  openCutList = (): void => {
    this.cutList = this.selected
  }

  show = (view: View): void => {
    this.view = view
  }

  /** Moves an order to a status, when its machine lets it. */
  move = (order: OrderRecord, status: Status, by = 'You'): void => {
    const event = EVENT[status]
    if (event === null || !order.can(status)) return
    order.machine[event]()
    // The grid sorts and shows the values of a new list.
    this.orders = [...this.orders]
    this.news = `${by} moved order ${order.id} to ${status}.`
    if (status === 'Approved') this.onApproved(order)
    if (by === 'You') this.onMoved(order)
  }

  create = (fields: { item: string; customer: string; total: number }): void => {
    const id = Math.max(...this.orders.map(order => order.id)) + 1
    this.orders = [new OrderRecord({ id, status: 'Draft', ...fields }), ...this.orders]
    this.isCreating = false
    this.selectedId = id
    this.view = 'Orders'
    this.news = `Order ${id} is a draft. Approve it to start the automation.`
  }

  deliver = (order: OrderRecord, date: Date | null): void => {
    order.delivery = date
    this.orders = [...this.orders]
    this.news = `Order ${order.id} goes out on ${shortDay(date)}.`
  }
}

/** The parts to cut for an order. */
export function partsOf(order: OrderRecord): { part: string; size: string; count: number }[] {
  if (order.id === 1042)
    return [
      { part: 'Leg', size: '720 × 90 × 90 mm', count: 2 },
      { part: 'Breadboard end', size: '1,000 × 120 × 32 mm', count: 2 },
    ]
  return [
    { part: `${order.wood} side`, size: '900 × 320 × 22 mm', count: 2 },
    { part: `${order.wood} rail`, size: '640 × 80 × 22 mm', count: 4 },
  ]
}
