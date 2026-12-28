export const REGIONS = [
  { value: 'west', label: 'West' },
  { value: 'east', label: 'East' },
  { value: 'north', label: 'North' },
]

export interface State extends Record<string, unknown> {
  /** The number of orders of each status, for each region. */
  counts: Record<string, number[]>
  /** The newest orders of each region. */
  orders: Record<string, number[]>
}
