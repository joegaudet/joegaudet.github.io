// The picture of the date pickers: a day and a range of days, stored as ISO dates.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { Form } from '@ember-formwright/ember'
import type { DateRangeValue } from '@ember-formwright/power-calendar'
import { calendarServices } from '../shared/calendar.ts'
import { hosted } from '../shared/hosted.gts'
import { pick } from '../shared/plain.ts'
import { quietly } from '../shared/quiet.ts'
import Stage from '../shared/stage.gts'
import './style.css'

class Booking {
  @tracked checkIn: string | null = '2026-11-12'
  @tracked stay: DateRangeValue<string> | null = { start: '2026-11-12', end: '2026-11-16' }
}

/** The calendar of the stay is open at the start, as in the picture. */
const openStay = (card: HTMLElement) =>
  card.querySelector<HTMLElement>('[data-test-fw-field="stay"] button')?.click()

class DatePickerDemo extends Component {
  readonly booking = new Booking()

  get plain() {
    return pick(this.booking, 'checkIn', 'stay')
  }

  <template>
    <Stage @label="A form with date pickers" @model={{this.plain}} {{quietly openStay}}>
      <Form @model={{this.booking}} @name="booking" as |f|>
        <f.Field @for="checkIn" @control="date-picker" @label="Check-in" as |field|>
          <field.Control @placeholder="Pick a day" @locale="en-US" @renderInPlace={{true}} />
        </f.Field>
        <f.Field
          @for="stay"
          @control="date-range"
          @label="Stay"
          @hint="Click the first night, then the last"
          as |field|
        >
          <field.Control
            @placeholder="Check-in – check-out"
            @locale="en-US"
            @renderInPlace={{true}}
          />
        </f.Field>
      </Form>
    </Stage>
  </template>
}

export default hosted(DatePickerDemo, calendarServices)
