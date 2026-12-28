// The town of the map, in the pixels of the drawing on the Workbench page (327 by 176), and the
// change of a pixel to a longitude and a latitude. The map needs no tiles and no network.
import type { FeatureCollection, Position } from 'geojson'
import type { StyleSpecification } from 'maplibre-gl'

const STREETS = [
  -152.3, -136, -117.9, -101.6, -65.3, -47.1, -28.9, -14.6, 16, 34.2, 48.5, 62.9, 93.5, 109.7,
  124.1, 140.3, 172.9, 191, 205.4, 219.7, 252.2, 268.5, 284.7, 299.1, 329.7, 344, 358.4, 376.5, 411,
  425.3, 439.7, 454, 482.7, 497, 511.4, 525.7, 558.2, 572.6, 590.8, 608.9, 641.4, 655.8, 674, 688.3,
  720.8, 735.2, 751.4, 767.7,
]
const MAIN_STREETS = [
  -170.5, -83.4, 1.7, 77.2, 158.5, 237.9, 315.3, 394.7, 468.4, 542, 627.1, 704.6, 782,
]
const AVENUES = [
  -360.8, -337.8, -310.6, -252, -220.7, -197.7, -134.9, -103.6, -76.4, -26.2, 1, 28.2, 86.8, 114,
  136.9, 191.3, 222.7, 245.7, 295.9, 318.9, 350.3, 404.6, 427.7, 459, 513.4, 540.5, 571.9, 622.1,
  645.2,
]
const MAIN_AVENUES = [-388, -283.4, -166.3, -53.4, 55.4, 164.1, 268.7, 377.5, 486.2, 595]
/** The avenues go up to the right. */
const SLOPE = -0.3057
const BOX = { left: -170, right: 500, top: -140, bottom: 330 }

export const WIDTH = 327
export const HEIGHT = 176
export const ZOOM = 13
export const CENTER: [number, number] = [-123.1, 49.27]
const WORLD = 512 * 2 ** ZOOM
const mercator = (lat: number) =>
  0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI)

/** A pixel of the drawing as a longitude and a latitude. */
export function place([x, y]: readonly [number, number]): [number, number] {
  const lng = CENTER[0] + ((x - WIDTH / 2) / WORLD) * 360
  const m = mercator(CENTER[1]) + (y - HEIGHT / 2) / WORLD
  const lat = (Math.atan(Math.exp((0.5 - m) * 2 * Math.PI)) * 360) / Math.PI - 90
  return [lng, lat]
}

type Point = readonly [number, number]
const line = (points: readonly Point[], main = false) => ({
  type: 'Feature' as const,
  properties: { main },
  geometry: { type: 'LineString' as const, coordinates: points.map(place) as Position[] },
})
const area = (kind: string, points: readonly Point[]) => ({
  type: 'Feature' as const,
  properties: { kind },
  geometry: { type: 'Polygon' as const, coordinates: [points.map(place) as Position[]] },
})
const street = (x: number, main: boolean) =>
  line(
    [
      [x, BOX.top],
      [x, BOX.bottom],
    ],
    main,
  )
const avenue = (y: number, main: boolean) =>
  line(
    [
      [BOX.left, y + SLOPE * BOX.left],
      [BOX.right, y + SLOPE * BOX.right],
    ],
    main,
  )

const ROADS: FeatureCollection = {
  type: 'FeatureCollection',
  features: [
    ...STREETS.map(x => street(x, false)),
    ...AVENUES.map(y => avenue(y, false)),
    ...MAIN_STREETS.map(x => street(x, true)),
    ...MAIN_AVENUES.map(y => avenue(y, true)),
  ],
}
const WATER: Point[] = [
  [-400, 150],
  [-120, 170],
  [0, 141],
  [22, 136],
  [45, 139],
  [72, 149],
  [100, 159],
  [137, 158],
  [160, 157],
  [180, 165],
  [200, 174],
  [216, 176],
  [250, 210],
  [280, 400],
  [-400, 400],
  [-400, 150],
]
const PARK: Point[] = [
  [203, 18],
  [259, 2],
  [275, 50],
  [219, 66],
  [203, 18],
]
const LAND: FeatureCollection = {
  type: 'FeatureCollection',
  features: [area('water', WATER), area('park', PARK)],
}

/** The ways from the shop to the customers. The first one is the drawing's. */
const SHOP: Point = [52, 106]
const ROUTES: Point[][] = [
  [SHOP, [108, 90], [98, 58], [190, 33], [214, 97], [281, 77]].map(p => p as Point),
  [SHOP, [140, 80], [140, 24], [238, -4]],
  [SHOP, [77, 98], [77, 34], [158, 10], [158, 122], [238, 98]],
  [SHOP, [172, 70], [172, 134], [285, 100]],
]

export const routeOf = (id: number) => {
  const points = ROUTES[(1042 - id + 40) % ROUTES.length]!
  return {
    line: { type: 'FeatureCollection' as const, features: [line(points)] },
    end: place(points.at(-1)!),
    path: points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(''),
    last: points.at(-1)!,
  }
}
export const START = place(SHOP)

export const STYLE: StyleSpecification = {
  version: 8,
  sources: {
    land: { type: 'geojson', data: LAND },
    roads: { type: 'geojson', data: ROADS },
  },
  layers: [
    { id: 'ground', type: 'background', paint: { 'background-color': '#26282b' } },
    {
      id: 'roads',
      type: 'line',
      source: 'roads',
      paint: {
        'line-color': ['case', ['get', 'main'], '#454950', '#33363b'],
        'line-width': ['case', ['get', 'main'], 3.4, 1.6],
      },
    },
    {
      id: 'land',
      type: 'fill',
      source: 'land',
      paint: { 'fill-color': ['match', ['get', 'kind'], 'park', '#26392e', '#1d2f3a'] },
    },
  ],
}

/** The town as SVG paths, for the picture that shows until the map is ready. */
const lines = (xs: number[], ys: number[]) =>
  xs.map(x => `M${x} -10V186`).join('') +
  ys.map(y => `M-10 ${y - 10 * SLOPE}L337 ${y + 337 * SLOPE}`).join('')
export const PICTURE = {
  minor: lines(STREETS, AVENUES),
  main: lines(MAIN_STREETS, MAIN_AVENUES),
}
