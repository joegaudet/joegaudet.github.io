// The materials-demo example of the guide, as in the picture.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { Label, Switch } from '@ember-joinery/ember'
import Stage from '../_kit/stage.gts'

const THICKNESSES = ['ultrathin', 'thin', 'regular', 'thick']

export default class MaterialsDemo extends Component {
  @tracked glass = true

  setGlass = (checked: boolean) => (this.glass = checked)

  get mode(): string {
    return this.glass ? 'glass' : 'opaque'
  }

  <template>
    <Stage @wide={{true}}>
      <div class="flex w-full flex-col gap-4">
        <div class="flex items-center gap-2">
          <Switch
            id="materials-demo-glass"
            @checked={{this.glass}}
            @onCheckedChange={{this.setGlass}}
          />
          <Label for="materials-demo-glass">Glass</Label>
        </div>
        <div
          data-jn-material={{this.mode}}
          class="grid grid-cols-2 gap-4 rounded-xl p-6 sm:grid-cols-4"
          style="background: linear-gradient(120deg, oklch(0.7 0.2 20), oklch(0.75 0.18 150), oklch(0.65 0.2 265))"
        >
          {{#each THICKNESSES as |thickness|}}
            <div
              class="jn-material rounded-lg p-4 text-sm font-medium text-foreground"
              data-material={{thickness}}
            >{{thickness}}</div>
          {{/each}}
        </div>
      </div>
    </Stage>
  </template>
}
