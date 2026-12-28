// The city of the drawing, as map data. The places in this file are in the pixels of the drawing
// (1040 by 640), and `at` gives their coordinates. It is a sample: the streets are not real.
import type { StyleSpecification } from 'maplibre-gl'
import type { Place } from '@meridian-ts/core'

export type Point = [x: number, y: number]

export const VIEW = { lng: -123.12, lat: 49.283, zoom: 13.386 }
const WORLD = 512 * 2 ** VIEW.zoom
const mercator = (lat: number) => Math.asinh(Math.tan((lat * Math.PI) / 180))
const CENTER = mercator(VIEW.lat)

export const at = ([x, y]: Point): { lng: number; lat: number } => {
  const north = CENTER - ((y - 320) / WORLD) * 2 * Math.PI
  return {
    lng: VIEW.lng + ((x - 520) / WORLD) * 360,
    lat: (Math.atan(Math.sinh(north)) * 180) / Math.PI,
  }
}
export const pointOf = ({ lng, lat }: { lng: number; lat: number }): Point => [
  520 + ((lng - VIEW.lng) / 360) * WORLD,
  320 + ((CENTER - mercator(lat)) / (2 * Math.PI)) * WORLD,
]
export const line = (points: Point[]): [number, number][] =>
  points.map(point => {
    const { lng, lat } = at(point)
    return [lng, lat]
  })

/** The streets: "across" goes north, and "along" goes from the left edge up to the right. */
const MINOR = {
  across: [
    0.4, 14.7, 29.1, 57.7, 72.1, 86.4, 100.8, 133.3, 147.6, 165.8, 184, 216.5, 230.8, 249, 263.4,
    295.9, 310.2, 326.5, 342.7, 371.4, 387.7, 402, 418.3, 452.7, 470.9, 485.2, 503.4, 539.7, 556,
    570.3, 586.6, 619.1, 635.4, 653.5, 669.8, 700.4, 716.6, 734.8, 749.2, 779.8, 794.1, 812.3,
    828.5, 859.1, 877.3, 893.6, 909.8, 944.2, 958.6, 974.8, 989.2, 1021.7, 1039.9,
  ],
  along: [
    0, 27.3, 54.4, 113, 144.4, 171.5, 221.7, 253.1, 280.3, 334.7, 366, 389, 443.5, 466.4, 493.6,
    548, 579.4, 602.4, 665.1, 696.5, 723.7, 778, 809.4, 840.8, 899.3, 926.5, 957.9,
  ],
}
const MAJOR = {
  across: [43.4, 117, 202.2, 279.6, 357.1, 434.5, 521.6, 602.8, 684.1, 763.5, 844.8, 926.1, 1007.4],
  along: [85.8, 198.7, 307.5, 420.4, 520.8, 633.7, 746.7, 872.2],
}
const SLOPE = -317.9 / 1040
const LEFT = -2080
const RIGHT = 3120
const TOP = -2000
const BOTTOM = 2700
/** The same streets come again outside the drawing, so a person can move the map. */
const again = (list: number[], step: number) =>
  [-2, -1, 0, 1, 2].flatMap(times => list.map(value => value + times * step))
const ACROSS = again(MAJOR.across, 1045)
const ALONG = again(MAJOR.along, 905)

const streets = (across: number[], along: number[]) => ({
  type: 'Feature' as const,
  properties: {},
  geometry: {
    type: 'MultiLineString' as const,
    coordinates: [
      ...across.map(x =>
        line([
          [x, TOP],
          [x, BOTTOM],
        ]),
      ),
      ...along.map(y =>
        line([
          [LEFT, y + LEFT * SLOPE],
          [RIGHT, y + RIGHT * SLOPE],
        ]),
      ),
    ],
  },
})
const area = (points: Point[]) => ({
  type: 'Feature' as const,
  properties: {},
  geometry: { type: 'Polygon' as const, coordinates: [line([...points, points[0]!])] },
})

const curve = (a: Point, b: Point, c: Point, d: Point): Point[] =>
  Array.from({ length: 24 }, (_, index) => {
    const t = index / 24
    const u = 1 - t
    const mix = (i: 0 | 1) =>
      u ** 3 * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t ** 3 * d[i]
    return [mix(0), mix(1)]
  })
const WATER: Point[] = [
  [LEFT, 640],
  ...curve([0, 512], [187, 448], [270, 627], [437, 576]),
  ...curve([437, 576], [604, 525], [624, 672], [686, 640]),
  [686, 640],
  [1040, 760],
  [RIGHT, 1100],
  [RIGHT, BOTTOM],
  [LEFT, BOTTOM],
]
const PARK: Point[] = [
  [686, 77],
  [842, 26],
  [894, 186],
  [738, 237],
]

export const STYLE: StyleSpecification = {
  version: 8,
  sources: {
    minor: { type: 'geojson', data: streets(again(MINOR.across, 1045), again(MINOR.along, 985)) },
    major: { type: 'geojson', data: streets(ACROSS, ALONG) },
    water: { type: 'geojson', data: area(WATER) },
    park: { type: 'geojson', data: area(PARK) },
  },
  layers: [
    { id: 'land', type: 'background', paint: { 'background-color': '#26282b' } },
    {
      id: 'minor',
      type: 'line',
      source: 'minor',
      paint: { 'line-color': '#33363b', 'line-width': 1.6 },
    },
    {
      id: 'major',
      type: 'line',
      source: 'major',
      paint: { 'line-color': '#454950', 'line-width': 3.4 },
    },
    { id: 'water', type: 'fill', source: 'water', paint: { 'fill-color': '#1d2f3a' } },
    { id: 'park', type: 'fill', source: 'park', paint: { 'fill-color': '#26392e' } },
  ],
}

const nearest = (list: number[], value: number) => {
  const distance = (index: number) => Math.abs(list[index]! - value)
  return list.reduce((best, _, index) => (distance(index) < distance(best) ? index : best), 0)
}

/** The corner of two large streets that is nearest to a point. */
export function corner([x, y]: Point): { point: Point; across: number; along: number } {
  const across = nearest(ACROSS, x)
  const left = ACROSS[across]!
  const along = nearest(ALONG, y - left * SLOPE)
  return { point: [left, ALONG[along]! + left * SLOPE], across, along }
}
/** The corner of a street that goes north and a street that goes along. */
export const crossing = (across: number, along: number): Point => [
  ACROSS[across]!,
  ALONG[along]! + ACROSS[across]! * SLOPE,
]

const NORTH = ['Main', 'Birch', 'Cedar', 'Alder', 'Finch', 'Maple', 'Granite']
const EAST = ['Pacific', 'Harbour', 'Mill', 'Orchard', 'Station', 'Water']
export const acrossName = (index: number) => `${NORTH[index % NORTH.length]} Street`
export const alongName = (index: number) => `${EAST[index % EAST.length]} Avenue`

const place = (name: string, detail: string, point: Point): Place => ({
  id: name,
  name,
  label: name,
  location: at(point),
  address: { formatted: detail } as Place['address'],
  raw: detail,
})

export const PLACES: Place[] = [
  place('Stanley Park', 'Vancouver, BC', [738, 160]),
  place('Stanley Park Drive', 'Vancouver, BC', [890, 40]),
  place('Harlow and Reyes', 'Customer, order 1042', [806, 336]),
  place('Mina Okafor', 'Customer, order 1041', [602, 90]),
  place('Studio Pell', 'Customer, order 1040', [926, 470]),
  place('Cedar Street Café', 'Customer, order 1036', [434, 180]),
  place('Alder and Finch', 'The workshop', [424, 540]),
]
