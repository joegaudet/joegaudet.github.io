// The line that lets the scripted agent ask for one more write.
import Component from '@glimmer/component'
import { on } from '@ember/modifier'
import { Button, Input } from '@ember-joinery/ember'

export default class Ask extends Component<{
  Args: {
    label: string
    button: string
    value: string
    note: string
    onSend: (text: string) => unknown
  }
}> {
  send = (event: SubmitEvent): void => {
    event.preventDefault()
    const form = event.target as HTMLFormElement
    const text = String(new FormData(form).get('text') ?? '').trim()
    if (text) this.args.onSend(text)
  }

  <template>
    <form class="bl-try" {{on "submit" this.send}}>
      <label for="bl-ask">{{@label}}</label>
      <Input id="bl-ask" name="text" value={{@value}} autocomplete="off" />
      <Button type="submit" @variant="outline">{{@button}}</Button>
      <p role="status">{{@note}}</p>
    </form>
  </template>
}
