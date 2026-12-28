// The shape of the order, with a codec of Millwork for each field.
import 'temporal-polyfill/global'
import { field, Money, onInvalid, registerCodecs, Shape, type Decimal } from '@millwork-ts/core'
import { color } from '@millwork-ts/color'
import { phone } from '@millwork-ts/phone'
import { date } from '@millwork-ts/temporal'

registerCodecs({ color, phone, date })

export class Address extends Shape {
  static override type = 'address'
  @field declare city: string
}

export class Order extends Shape {
  static override type = 'order'
  @field('money', { wire: 'decimal' }) declare total?: Money
  @field('date') declare deliveryDate?: Temporal.PlainDate
  @field('decimal') declare deposit?: Decimal
  @field('phone') declare phone?: { number: string; formatNational(): string }
  @field('color') declare finish?: object
  @field(Address) declare shipTo: Address
}

/** The strings of the JSON, by their path. The JSON panel has an input for each one. */
export const FIELDS = {
  amount: '4850.00',
  currency: 'CAD',
  deliveryDate: '2027-01-11',
  deposit: '0.25',
  phone: '+16045550142',
  finish: '#b98a54',
  city: 'Vancouver',
}
export type Field = keyof typeof FIELDS
export type Fields = Record<Field, string>

export const toJson = ({ amount, currency, city, ...rest }: Fields) => ({
  total: { amount, currency },
  ...rest,
  shipTo: { city },
})

/** The finishes of the shop. `color.equals` finds the name, so "rgb(185 138 84)" is also Light oak. */
const FINISHES = [
  ['Light oak', '#b98a54'],
  ['Walnut', '#6b4a35'],
  ['Cherry', '#7c3b2c'],
  ['Ash', '#8d9a70'],
] as const

let report: string | undefined
onInvalid(({ error }) => {
  report = error instanceof Error ? error.message : String(error)
})

/** Reads one field. Millwork does not throw: a string that is not valid gives `undefined` and a report. */
export function read<T>(get: () => T | undefined): { value?: T; problem?: string } {
  report = undefined
  const value = get()
  return value === undefined ? { problem: report ?? 'not valid' } : { value }
}

export const money = (value: Money): string =>
  new Intl.NumberFormat('en-CA', { style: 'currency', currency: value.currency }).format(
    value.toDecimalString() as unknown as number,
  )

export const depositOf = (total: Money, part: Decimal): Money =>
  Money.fromMinor(
    (total.amount * BigInt(Math.round(part.toNumber() * 1e6)) + 500_000n) / 1_000_000n,
    total.currency,
  )

export const longDate = (day: Temporal.PlainDate): string =>
  day.toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

export function finishName(value: object): string {
  const known = FINISHES.find(([, hex]) => color.equals(color.hydrate(hex)!, value as never))
  return known ? known[0] : color.serialize(value as never)!.toString()
}

export const css = (value: object): string => String(color.serialize(value as never))
