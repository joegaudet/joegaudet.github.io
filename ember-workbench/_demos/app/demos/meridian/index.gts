// The first thing on the Meridian site: a map with a delivery. Search a place, move the marker, change
// the way to travel, or zoom. The map is MapLibre, and its data is in the demo: it makes no request.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import { registerDestructor } from '@ember/destroyable'
import type { Map as MapLibreMap, MapMouseEvent } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { NativeSelect } from '@ember-joinery/ember'
import type { LngLatLike, Place, Route, TravelMode } from '@meridian-ts/core'
import { DirectionsSteps, MeridianMap, PlaceAutocomplete } from '@meridian-ts/ember'
import 'maplibre-gl/dist/maplibre-gl.css'
import '@meridian-ts/ember/theme.css'
import Frame from '../../shared/frame.gts'
import { at, PLACES, pointOf, STYLE, VIEW } from './city.ts'
import Drawing from './drawing.gts'
import { HOME, routing, START } from './routing.ts'
import './style.css'

// With no WebGL there is no map. Then the demo never says that it is ready, and the page keeps the
// drawing.
if (!document.createElement('canvas').getContext('webgl2')) await new Promise(() => {})

const mapLib = import('maplibre-gl').then(lib => {
  lib.setWorkerUrl(workerUrl)
  return lib
})
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const narrow = matchMedia('(width <= 760px)').matches
const root = document.documentElement

const MODES: { value: TravelMode; label: string }[] = [
  { value: 'bike', label: 'by bike' },
  { value: 'walk', label: 'on foot' },
  { value: 'drive', label: 'by van' },
]
const PAINT = { 'line-color': '#e0375a', 'line-width': 5 }
const FROM = at(START)
const TO = at(HOME)
const [first] = await routing.directions([FROM, TO], { mode: 'bike' })
const isFirst = (index: number) => index === 0
const detailOf = (place: Place) => String(place.raw)

export default class MeridianDemo extends Component {
  /** On a phone the map shows the full route in the free part. */
  view = narrow ? { ...at([640, 330]), zoom: VIEW.zoom - 0.95 } : VIEW
  options = { scrollZoom: false, attributionControl: false as const, dragRotate: false }
  suggestions = PLACES.slice(0, 2)

  @tracked map?: MapLibreMap
  @tracked to = TO
  @tracked title = 'Oak dining table'
  @tracked detail = 'Order 1042, between 10:00 and 12:00'
  @tracked mode: TravelMode = 'bike'
  @tracked route: Route = first!
  /** The two results of the drawing show until the person uses the demo. */
  @tracked untouched = true

  constructor(owner: never, args: object) {
    super(owner, args)
    // Meridian asks its owner for a translator. A demo has no application, so there is none.
    ;(owner as { lookup?: () => undefined }).lookup ??= () => undefined
  }

  /** The provider of the map. The panel shows the route that the map gets. */
  provider: typeof routing = {
    directions: async (waypoints, options) => {
      const routes = await routing.directions(waypoints, options)
      if (routes[0] && !options?.signal?.aborted) this.route = routes[0]
      return routes
    },
  }

  get waypoints(): LngLatLike[] {
    return [FROM, this.to]
  }

  get minutes(): number {
    return Math.max(1, Math.round(this.route.duration / 60))
  }

  get kilometres(): string {
    return (this.route.distance / 1000).toFixed(1)
  }

  onLoad = (map: MapLibreMap): void => {
    // In the page, the wheel moves the page. At the full size, it zooms the map.
    const wheel = () => map.scrollZoom[root.hasAttribute('data-full') ? 'enable' : 'disable']()
    const observer = new MutationObserver(wheel)
    observer.observe(root, { attributes: true, attributeFilter: ['data-full'] })
    registerDestructor(this, () => observer.disconnect())
    wheel()
    // The drawing goes away when the map has all its lines.
    map.once('idle', () => {
      if (!this.isDestroying) this.map = map
    })
  }

  search = async (text: string): Promise<Place[]> => {
    this.untouched = false
    const wanted = text.trim().toLowerCase()
    return PLACES.filter(place => place.name.toLowerCase().includes(wanted))
  }

  #goTo(to: { lng: number; lat: number }, title: string, detail: string): void {
    this.untouched = false
    this.to = to
    this.title = title
    this.detail = detail
  }

  select = (place: Place): void => {
    this.#goTo(place.location, place.name, detailOf(place))
    const { lng, lat } = place.location
    const [x, y] = pointOf(place.location)
    // The camera keeps the start and the place in view.
    const center = at([(x + START[0]) / 2 - (narrow ? 0 : 60), (y + START[1]) / 2 - 20])
    if (Number.isFinite(lng + lat)) this.map?.easeTo({ center, duration: calm.matches ? 0 : 600 })
  }

  moved = ({ target }: { target: { getLngLat(): { lng: number; lat: number } } }): void => {
    const { lng, lat } = target.getLngLat()
    this.#goTo({ lng, lat }, 'New stop', 'Drag the marker, or press on the map')
  }

  press = ({ lngLat }: MapMouseEvent): void => {
    this.#goTo(
      { lng: lngLat.lng, lat: lngLat.lat },
      'New stop',
      'Drag the marker, or press on the map',
    )
  }

  setMode = (mode: string): void => {
    this.mode = mode as TravelMode
  }

  <template>
    <Frame @a="#e0375a" @at="#ee91a4" @label="A delivery on a map" class="me">
      {{#unless this.map}}<Drawing @title={{this.title}} @detail={{this.detail}} />{{/unless}}
      <MeridianMap
        class="me-map"
        data-ready={{if this.map "true"}}
        @mapLib={{mapLib}}
        @mapStyle={{STYLE}}
        @initialViewState={{this.view}}
        @minZoom={{11.5}}
        @maxZoom={{17}}
        @options={{this.options}}
        @onLoad={{this.onLoad}}
        @onClick={{this.press}}
        as |map|
      >
        <map.NavigationControl @position="top-right" @showCompass={{false}} />
        <map.Directions
          @provider={{this.provider}}
          @waypoints={{this.waypoints}}
          @mode={{this.mode}}
          @paint={{PAINT}}
        />
        <map.Marker @lngLat={{FROM}}><span class="me-start"></span></map.Marker>
        <map.Marker @lngLat={{this.to}} @draggable={{true}} @onDragEnd={{this.moved}}>
          <span class="me-stop"></span>
        </map.Marker>
        <map.Popup
          @lngLat={{this.to}}
          @offset={{20}}
          @anchor="bottom"
          @closeButton={{false}}
          @closeOnClick={{false}}
          @focusAfterOpen={{false}}
          @label="The delivery"
        >
          <b class="q">{{this.title}}</b><span class="m">{{this.detail}}</span>
        </map.Popup>
      </MeridianMap>

      <div class="a bx me-search">
        <PlaceAutocomplete
          aria-label="Search a place"
          @search={{this.search}}
          @value="Stanley Park"
          @debounce={{60}}
          @minLength={{1}}
          @onSelect={{this.select}}
        >
          <:option as |place|>
            <svg width="16" height="18" viewBox="0 0 16 18" aria-hidden="true">
              <path d="M8 17s6-6 6-10A6 6 0 0 0 2 7c0 4 6 10 6 10Z" />
              <circle cx="8" cy="7" r="2" />
            </svg>
            <span><b class="q">{{place.name}}</b><span class="m">{{detailOf place}}</span></span>
          </:option>
          <:empty>No place has this name.</:empty>
        </PlaceAutocomplete>
        {{#if this.untouched}}
          {{#each this.suggestions as |place index|}}
            <button
              type="button"
              class="r me-place {{if (isFirst index) 'f3'}}"
              {{on "click" (fn this.select place)}}
            >
              <svg width="16" height="18" viewBox="0 0 16 18" aria-hidden="true">
                <path d="M8 17s6-6 6-10A6 6 0 0 0 2 7c0 4 6 10 6 10Z" />
                <circle cx="8" cy="7" r="2" />
              </svg>
              <span><b class="q">{{place.name}}</b><span class="m">{{detailOf place}}</span></span>
            </button>
          {{/each}}
        {{/if}}
      </div>

      <div class="a bx me-route" aria-live="polite">
        <b class="q">{{this.minutes}} min</b>
        <span class="s"><NativeSelect
            class="me-mode"
            aria-label="How to travel"
            @value={{this.mode}}
            @onValueChange={{this.setMode}}
            as |s|
          >
            {{#each MODES as |mode|}}
              <s.Option @value={{mode.value}}>{{mode.label}}</s.Option>
            {{/each}}
          </NativeSelect>,
          {{this.kilometres}}
          km</span>
        <DirectionsSteps
          @route={{this.route}}
          class="s"
          as |step|
        >{{step.instruction}}</DirectionsSteps>
        <p class="m">Sample map and routes</p>
      </div>
    </Frame>
  </template>
}
