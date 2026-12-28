// The data of the orders app: the ten orders of the drawing, and 32 older ones.
import { ORDERS, usd, type Order as ShopOrder, type Status } from '../../shared/shop.ts'

export const FINISHES = ['Hard wax oil', 'Matt lacquer'] as const
export type Finish = (typeof FINISHES)[number]

export interface Order extends ShopOrder {
  finish: Finish
  rush: boolean
  due: Date
}

const ITEMS = [
  ['Oak side table', 560],
  ['Ash coat rack', 240],
  ['Walnut desk', 2380],
  ['Cherry shelf', 390],
  ['Maple stool', 210],
  ['Oak wardrobe', 4120],
  ['Birch crib', 1150],
  ['Elm coffee table', 980],
] as const
const CUSTOMERS = [...new Set(ORDERS.map(order => order.customer))]
/** The older orders that are not shipped. */
const LATE: Record<number, Status> = {
  1031: 'Draft',
  1028: 'Draft',
  1032: 'Finishing',
  1030: 'Finishing',
  1027: 'Finishing',
  1025: 'Finishing',
}

const older: ShopOrder[] = Array.from({ length: 32 }, (_, index) => {
  const id = 1032 - index
  const [item, total] = ITEMS[index % ITEMS.length]!
  const customer = CUSTOMERS[(index * 3) % CUSTOMERS.length]!
  return { id, item, customer, total, status: LATE[id] ?? 'Shipped' }
})

export const initialOrders = (): Order[] =>
  [...ORDERS, ...older].map(order => ({
    ...order,
    finish: 'Hard wax oil',
    rush: order.id === 1042,
    // Order 1042 is due on 14 January 2027, as in the drawing.
    due: new Date(2027, 0, 14 + ((1042 - order.id) % 9)),
  }))

export const newOrder = (orders: readonly Order[]): Order => ({
  id: Math.max(...orders.map(order => order.id)) + 1,
  item: '',
  customer: '',
  status: 'Draft',
  total: 0,
  finish: 'Hard wax oil',
  rush: false,
  due: new Date(2027, 0, 28),
})

export const price = (order: Order): string => (order.total ? usd(order.total) : 'No price')

export type Filter = 'all' | 'open' | 'shipped'
export const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All orders' },
  { value: 'open', label: 'Open' },
  { value: 'shipped', label: 'Shipped' },
]
export const filterOrders = (orders: readonly Order[], filter: Filter): Order[] =>
  orders.filter(
    order => filter === 'all' || (order.status === 'Shipped') === (filter === 'shipped'),
  )

export const VIEWS = ['Orders', 'Deliveries', 'Customers', 'Stock', 'Approvals'] as const
export type View = (typeof VIEWS)[number]

export interface Sheet {
  columns: string[]
  rows: string[][]
}

const day = (date: Date): string =>
  date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
const withStatus = (orders: readonly Order[], status: Status) =>
  orders.filter(order => order.status === status)

/** The table of a view that is not the orders. */
export function sheetOf(view: View, orders: readonly Order[]): Sheet {
  switch (view) {
    case 'Deliveries':
      return {
        columns: ['Order', 'Item', 'Customer', 'Day'],
        rows: withStatus(orders, 'Finishing').map(order => [
          String(order.id),
          order.item,
          order.customer,
          day(order.due),
        ]),
      }
    case 'Customers':
      return {
        columns: ['Customer', 'Orders', 'Total'],
        rows: [...new Set(orders.map(order => order.customer))].map(customer => {
          const own = orders.filter(order => order.customer === customer)
          return [
            customer,
            String(own.length),
            usd(own.reduce((sum, order) => sum + order.total, 0)),
          ]
        }),
      }
    case 'Stock':
      return {
        columns: ['Wood', 'Boards', 'Rack'],
        rows: [
          ['White oak', '46', 'A1'],
          ['Ash', '31', 'A2'],
          ['Walnut', '18', 'B1'],
          ['Cherry', '12', 'B2'],
          ['Maple', '27', 'C1'],
          ['Birch plywood', '40', 'C2'],
        ],
      }
    default:
      return {
        columns: ['Order', 'Item', 'Customer', 'Total'],
        rows: withStatus(orders, 'Draft').map(order => [
          String(order.id),
          order.item,
          order.customer,
          price(order),
        ]),
      }
  }
}

export const countOf = (view: View, orders: readonly Order[]): number | undefined => {
  if (view === 'Orders') return orders.length
  if (view === 'Deliveries') return withStatus(orders, 'Finishing').length
  return view === 'Approvals' ? withStatus(orders, 'Draft').length : undefined
}

/** Saves a table as a CSV file. */
export function saveCsv(name: string, { columns, rows }: Sheet): void {
  const quote = (cell: string) => `"${cell.replaceAll('"', '""')}"`
  const text = [columns, ...rows].map(row => row.map(quote).join(',')).join('\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
