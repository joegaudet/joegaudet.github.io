// A person in the call. The demo has no camera and no network, so a tile is a drawing.
import type { TOC } from '@ember/component/template-only'
import { htmlSafe } from '@ember/template'

export interface TilePerson {
  id: string
  name: string
  /** The colours of the drawing: the room and the skin. */
  room: string
  skin: string
  speaks?: boolean
  muted?: boolean
}

const roomOf = (person: TilePerson) => htmlSafe(`background: ${person.room}`)

const Tile: TOC<{ Args: { person: TilePerson }; Element: HTMLElement }> = <template>
  <figure
    class="mt-tile"
    style={{roomOf @person}}
    data-speaks={{if @person.speaks "true"}}
    ...attributes
  >
    <svg viewBox="0 0 240 118" aria-hidden="true">
      <circle cx="120" cy="50" r="24" fill={{@person.skin}} />
      <path d="M66 126c4-34 30-46 54-46s50 12 54 46Z" fill={{@person.skin}} />
    </svg>
    <figcaption>{{@person.name}}{{if @person.muted ", muted"}}</figcaption>
  </figure>
</template>

export default Tile
