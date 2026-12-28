// The date controls of Formwright, and the service that ember-power-calendar gets today from.
import { registerPowerCalendarControls } from '@ember-formwright/power-calendar'
import type Owner from '@ember/owner'
import PowerCalendarService from 'ember-power-calendar/services/power-calendar'
import 'ember-basic-dropdown/styles'
import '@ember-formwright/ember/theme.css'
import '@ember-formwright/power-calendar/theme.css'

registerPowerCalendarControls()

export const calendarServices = {
  'service:power-calendar': (owner: Owner) => new PowerCalendarService(owner),
}
