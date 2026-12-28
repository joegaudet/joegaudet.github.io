// The delivery map of the order: a Meridian map with a style and data of its own. MapLibre loads
// when the map comes into the page. Until then, and with no WebGL, the picture shows.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { get, hash } from '@ember/helper'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { MeridianMap } from '@meridian-ts/ember'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { afterPaint } from './after-paint.ts'
import { CENTER, PICTURE, START, STYLE, ZOOM, routeOf } from './map-data.ts'
import type { OrderRecord } from './store.ts'

/** MapLibre finds its worker by a URL. The build gives the worker a new name. */
const loadMapLib = async () => {
  await afterPaint()
  const [lib] = await Promise.all([
    import('maplibre-gl'),
    import('maplibre-gl/dist/maplibre-gl.css'),
  ])
  lib.setWorkerUrl(new URL(workerUrl, location.href).href)
  return lib
}
const options = { attributionControl: false as const, fadeDuration: 0, keyboard: true }
const routePaint = { 'line-color': '#f0506f', 'line-width': 3.5 }
const round = { 'line-join': 'round', 'line-cap': 'round' }
const canDraw = (() => {
  try {
    return document.createElement('canvas').getContext('webgl2') !== null
  } catch {
    return false
  }
})()

export default class DeliveryMap extends Component<{ Args: { order: OrderRecord } }> {
  mapLib = canDraw ? loadMapLib() : undefined
  /** The picture stays until the map has drawn its first frame. */
  @tracked isDrawn = false

  drawn = (map: MapLibreMap): void => {
    map.once('idle', () => (this.isDrawn = true))
  }

  get route() {
    return routeOf(this.args.order.id)
  }

  <template>
    <div class="od-map" role="region" aria-label="Map of the delivery route">
      <svg viewBox="0 0 327 176" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <path d={{PICTURE.minor}} stroke="#33363b" stroke-width="1.6" />
        <path d={{PICTURE.main}} stroke="#454950" stroke-width="3.4" />
        <path d="M0 141C59 123 85 172 137 158S196 185 216 176L0 176Z" fill="#1d2f3a" />
        <path d="M203 18l56 -16 16 48 -56 16Z" fill="#26392e" />
        <path
          d={{this.route.path}}
          fill="none"
          stroke="#f0506f"
          stroke-width="3.5"
          stroke-linejoin="round"
          stroke-linecap="round"
        />
        <circle cx="52" cy="106" r="6" fill="#1b1c1e" stroke="#f0506f" stroke-width="3" />
        <circle
          cx={{get this.route.last "0"}}
          cy={{get this.route.last "1"}}
          r="8"
          fill="#f0506f"
          stroke="#fff"
          stroke-width="2.5"
        />
      </svg>
      {{#if canDraw}}
        <MeridianMap
          @mapStyle={{STYLE}}
          @initialViewState={{hash longitude=(get CENTER "0") latitude=(get CENTER "1") zoom=ZOOM}}
          @options={{options}}
          @mapLib={{this.mapLib}}
          @onLoad={{this.drawn}}
          @minZoom={{12}}
          @maxZoom={{16}}
          @scrollZoom={{false}}
          class="od-map-live"
          data-drawn={{this.isDrawn}}
          as |map|
        >
          <map.Source @type="geojson" @data={{this.route.line}} as |source|>
            <source.Layer @type="line" @paint={{routePaint}} @layout={{round}} />
          </map.Source>
          <map.Marker @lngLat={{START}}><span class="od-pin od-pin-start"></span></map.Marker>
          <map.Marker @lngLat={{this.route.end}}><span class="od-pin"></span></map.Marker>
        </MeridianMap>
      {{/if}}
    </div>
  </template>
}
