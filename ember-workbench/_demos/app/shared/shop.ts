// The furniture shop of all the drawings and demos: Alder and Finch. Use these records, so that the
// order 1042 is the same order on each site.
export type Status = 'Draft' | 'Approved' | 'Cutting' | 'Finishing' | 'Shipped'

export interface Order {
  id: number
  item: string
  customer: string
  status: Status
  /** Dollars. */
  total: number
}

export const STATUSES: Status[] = ['Draft', 'Approved', 'Cutting', 'Finishing', 'Shipped']

export const STATUS_COLOR: Record<Status, string> = {
  Draft: 'var(--fm)',
  Approved: 'var(--in)',
  Cutting: 'var(--wa)',
  Finishing: 'var(--vi)',
  Shipped: 'var(--ok)',
}

export const ORDERS: Order[] = [
  {
    id: 1042,
    item: 'Oak dining table',
    customer: 'Harlow and Reyes',
    status: 'Cutting',
    total: 4850,
  },
  { id: 1041, item: 'Ash bookcase', customer: 'Mina Okafor', status: 'Finishing', total: 2120 },
  { id: 1040, item: 'Walnut sideboard', customer: 'Studio Pell', status: 'Approved', total: 3675 },
  {
    id: 1039,
    item: 'Six dining chairs',
    customer: 'Harlow and Reyes',
    status: 'Cutting',
    total: 2940,
  },
  { id: 1038, item: 'Cherry desk', customer: 'Tove Lindqvist', status: 'Shipped', total: 1980 },
  { id: 1037, item: 'Maple bed frame', customer: 'Priya Nair', status: 'Shipped', total: 2460 },
  { id: 1036, item: 'Oak bench', customer: 'Cedar Street Café', status: 'Draft', total: 640 },
  { id: 1035, item: 'Kitchen island', customer: 'Devon Marsh', status: 'Approved', total: 5310 },
  {
    id: 1034,
    item: 'Birch stools, four',
    customer: 'Mina Okafor',
    status: 'Finishing',
    total: 880,
  },
  { id: 1033, item: 'Oak shelf', customer: 'Studio Pell', status: 'Shipped', total: 420 },
]

export const PEOPLE = [
  { name: 'Jo Gray', initials: 'JG', color: '#5b6ad8' },
  { name: 'Mina Okafor', initials: 'MO', color: '#b2553a' },
  { name: 'Priya Nair', initials: 'PN', color: '#2f8f6b' },
]

export const usd = (amount: number): string =>
  amount.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
