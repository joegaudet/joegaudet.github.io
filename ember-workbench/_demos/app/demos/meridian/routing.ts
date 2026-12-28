// The routes of the sample city, as a Meridian provider. An app gives a provider of a service here,
// for example Valhalla. This one makes a route on the large streets, with no request.
import type { LngLatLike, Route, Routing, TravelMode } from '@meridian-ts/core'
import { acrossName, alongName, corner, crossing, line, pointOf, type Point } from './city.ts'

/** Metres in one pixel of the drawing. */
const SCALE = 3600 / 755
/** Metres in one second. */
const SPEED: Partial<Record<TravelMode, number>> = { bike: 3600 / 840, walk: 1.35, drive: 9 }

export const START: Point = [424, 540]
export const HOME: Point = [806, 336]
/** The route of the drawing. */
const DRAWN: Point[] = [START, [500, 452], [444, 330], [610, 250], [664, 404], HOME]
const DRAWN_STEPS = [
  'Go north on Main Street',
  'Turn left on Pacific Street',
  'Turn right at the park gate',
]

const between = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
const lengthOf = (points: Point[]) =>
  points.slice(1).reduce((sum, point, index) => sum + between(points[index]!, point), 0) * SCALE

/** "left" or "right", for the turn at `b`. The y axis of the drawing goes down. */
const turn = (a: Point, b: Point, c: Point) =>
  (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 0 ? 'right' : 'left'

function onStreets(from: Point, to: Point, mode: TravelMode): { points: Point[]; steps: string[] } {
  const a = corner(from)
  const b = corner(to)
  // A car goes along first. The other modes go north or south first, so the modes have two routes.
  // With one street between the corners, that street is the first one.
  const alongFirst = b.across !== a.across && (mode === 'drive' || b.along === a.along)
  const middle = alongFirst ? crossing(b.across, a.along) : crossing(a.across, b.along)
  const vertical = to[1] < from[1] ? 'north' : 'south'
  const side = to[0] < from[0] ? 'west' : 'east'
  const first = alongFirst ? alongName(a.along) : acrossName(a.across)
  const second = alongFirst ? acrossName(b.across) : alongName(b.along)
  const points = [from, a.point, middle, b.point, to]
  const steps = [`Go ${alongFirst ? side : vertical} on ${first}`]
  if (between(a.point, middle) > 1 && between(middle, b.point) > 1) {
    steps.push(`Turn ${turn(a.point, middle, b.point)} on ${second}`)
  }
  return { points, steps: [...steps, 'Stop at the marker'] }
}

export const routing: Pick<Routing, 'directions'> = {
  async directions(waypoints: LngLatLike[], { mode = 'bike' } = {}): Promise<Route[]> {
    const [from, to] = waypoints.map(point => pointOf(point as { lng: number; lat: number }))
    if (!from || !to) return []
    const drawn = mode === 'bike' && between(to, HOME) < 1
    const { points, steps } = drawn
      ? { points: DRAWN, steps: DRAWN_STEPS }
      : onStreets(from, to, mode)
    const distance = lengthOf(points)
    const duration = distance / SPEED[mode]!
    const share = { distance: distance / steps.length, duration: duration / steps.length }
    const leg = { distance, duration, steps: steps.map(text => ({ instruction: text, ...share })) }
    const geometry = { type: 'LineString' as const, coordinates: line(points) }
    return [{ geometry, distance, duration, legs: [leg], raw: null }]
  },
}
