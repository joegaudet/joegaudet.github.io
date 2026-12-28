// The calendar-demo example of the guide, as in the picture.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { Calendar } from '@ember-joinery/ember'
import Stage from '../_kit/stage.gts'

const MONTH = new Date(2026, 10, 1)
const LAST = new Date(2030, 11, 1)

export default class CalendarDemo extends Component {
  // The day of the picture.
  @tracked date: Date | undefined = new Date(2026, 10, 11)

  setDate = (date: Date | undefined) => (this.date = date)

  <template>
    <Stage>
      <Calendar
        @mode="single"
        @defaultMonth={{MONTH}}
        @endMonth={{LAST}}
        @value={{this.date}}
        @onValueChange={{this.setDate}}
        class="rounded-lg border"
        @captionLayout="dropdown"
      />
    </Stage>
  </template>
}
