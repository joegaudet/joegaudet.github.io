// The picture of the phone numbers: a mask for each country, stored as E.164.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { Form, type ErrorMap } from '@ember-formwright/ember'
import { isValidPhone, registerPhoneControl } from '@ember-formwright/maskito/phone'
import { hosted } from '../shared/hosted.gts'
import { pick } from '../shared/plain.ts'
import Stage from '../shared/stage.gts'
import './style.css'

registerPhoneControl()

class Contact {
  @tracked phone: string | null = '+12125550123'
  @tracked mobile: string | null = '+447700900123'
  @tracked office: string | null = '+3361234'
}

const WRONG = ['That number is not complete']

/** Only the first number must be there. A number that a person typed must be a real one. */
function validate(contact: Contact): ErrorMap<Contact> {
  const errors: ErrorMap<Contact> = {}
  if (!isValidPhone(contact.phone)) errors.phone = WRONG
  // The sample is a number that the UK keeps for films, so only its length counts.
  if (contact.mobile && !/^\+44\d{10}$/.test(contact.mobile)) errors.mobile = WRONG
  if (contact.office && !isValidPhone(contact.office)) errors.office = WRONG
  return errors
}

class PhoneDemo extends Component {
  readonly contact = new Contact()
  @tracked saved = false

  get plain() {
    return pick(this.contact, 'phone', 'mobile', 'office')
  }

  save = () => void (this.saved = true)
  changed = () => void (this.saved = false)

  <template>
    <Stage @label="A form with phone numbers" @model={{this.plain}}>
      <Form
        @model={{this.contact}}
        @name="contact"
        @validator={{validate}}
        @onSubmit={{this.save}}
        @onChange={{this.changed}}
        as |f|
      >
        <f.Field @for="phone" @control="phone" @label="Phone" @required={{true}} />
        <f.Field @for="mobile" @control="phone" @label="UK mobile" as |field|>
          <field.Control @country="GB" @placeholder="+44 7700 900123" />
        </f.Field>
        <f.Field
          @for="office"
          @control="phone"
          @label="Office"
          @hint="Any country: start with +"
          as |field|
        >
          <field.Control @strict={{false}} @placeholder="+33 6 12-34-56-78" />
        </f.Field>
        <f.Submit>{{if this.saved "Saved in this page" "Save"}}</f.Submit>
      </Form>
    </Stage>
  </template>
}

export default hosted(PhoneDemo)
