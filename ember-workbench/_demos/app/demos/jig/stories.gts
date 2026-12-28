// The stories of the workshop. Each one is what a `.story.gts` file exports: a name, its props and
// actions (createStoryProps and createStoryActions of Jig), its template and its play function.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import type { ComponentLike } from '@glint/template'
import { createStoryActions, createStoryProps } from '@jig-ts/ember'
import type { ControlDefinitions } from '@jig-ts/core'
import { Button, Dialog, Input, NativeSelect, type ButtonVariant } from '@ember-joinery/ember'

export interface CounterSignature {
  Args: { step: number; start?: number; onChange?: (count: number) => void }
}

export class Counter extends Component<CounterSignature> {
  @tracked count = this.args.start ?? 0

  add = (): void => {
    this.count += this.args.step
    this.args.onChange?.(this.count)
  }

  <template>
    <div class="jg-counter">
      <p>Count</p>
      <output>{{this.count}}</output>
      <Button {{on "click" this.add}}>Add {{@step}}</Button>
    </div>
  </template>
}

/** The harness of the counter: the play function uses the component only through it. */
class CounterHarness {
  readonly root: HTMLElement

  constructor(root: HTMLElement) {
    this.root = root
  }

  get count(): number {
    return Number(this.root.querySelector('output')?.textContent)
  }

  add(): void {
    this.root.querySelector<HTMLButtonElement>('.jg-counter button')!.click()
  }
}

export interface Step {
  label: string
  run: (root: HTMLElement) => void
}

const expectCount = (count: number): Step => ({
  label: `count is ${count}`,
  run(root) {
    const now = new CounterHarness(root).count
    if (now !== count) throw new Error(`The count is ${now}`)
  },
})
const add = (step: number): Step => ({
  label: `harness.add(${step})`,
  run: root => new CounterHarness(root).add(),
})

export interface Story {
  name: string
  controls: ControlDefinitions
  props: Record<string, unknown>
  Template: ComponentLike<object>
  /** The steps of the play function, for the props now. */
  play?: () => Step[]
}

type Log = (name: string, message: string) => void

/** Makes the stories. Each start of the demo has its own props. */
export function makeStories(log: Log): Story[] {
  const note = (name: string, message: string) => {
    log(name, message)
    return message
  }

  const counter = createStoryProps({
    step: { label: 'Step', type: 'number', defaultValue: 2, min: 1, max: 10 },
  })
  const single = createStoryProps({
    step: { label: 'Step', type: 'number', defaultValue: 1, min: 1, max: 10 },
  })
  const counting = createStoryActions({
    onChange: (count: number) => note('onChange', `count is ${count}`),
  })
  const button = createStoryProps({
    label: { label: 'Label', type: 'string', defaultValue: 'Save the order' },
    variant: {
      label: 'Variant',
      type: 'select',
      defaultValue: 'default',
      options: ['default', 'outline', 'secondary', 'ghost', 'destructive'],
    },
  })
  const clicking = createStoryActions({ onClick: () => note('onClick', 'clicked') })
  const dialog = createStoryProps({
    title: { label: 'Title', type: 'string', defaultValue: 'Delete order 1042?' },
  })
  const opening = createStoryActions({
    onOpenChange: (open: boolean) => note('onOpenChange', open ? 'open' : 'closed'),
  })
  const field = createStoryProps({
    label: { label: 'Label', type: 'string', defaultValue: 'Delivery address' },
    hasLabel: { type: 'boolean', defaultValue: true, label: 'Has a label' },
  })
  const signUp = createStoryProps({
    plan: {
      label: 'Plan',
      type: 'select',
      defaultValue: 'Workshop',
      options: ['Bench', 'Workshop', 'Factory'],
    },
  })
  const signing = createStoryActions({ onSubmit: (plan: string) => note('onSubmit', plan) })
  const submit = (event: Event) => {
    event.preventDefault()
    signing.onSubmit(String(signUp.plan))
  }
  const variantOf = (value: unknown) => value as ButtonVariant
  const text = (value: unknown) => String(value)
  const number = (value: unknown) => Number(value) || 0

  return [
    {
      name: 'UI/Button',
      controls: button.__controls,
      props: button,
      Template: <template>
        <Button @variant={{variantOf button.variant}} {{on "click" clicking.onClick}}>{{text
            button.label
          }}</Button>
      </template>,
    },
    {
      name: 'UI/Counter/Default',
      controls: single.__controls,
      props: single,
      Template: <template>
        <Counter @step={{number single.step}} @onChange={{counting.onChange}} />
      </template>,
    },
    {
      name: 'UI/Counter/Adds twice',
      controls: counter.__controls,
      props: counter,
      Template: <template>
        <Counter @step={{number counter.step}} @onChange={{counting.onChange}} />
      </template>,
      play: () => {
        const step = number(counter.step)
        return [add(step), expectCount(step), add(step), expectCount(step * 2)]
      },
    },
    {
      name: 'UI/Dialog',
      controls: dialog.__controls,
      props: dialog,
      Template: <template>
        <Dialog @onOpenChange={{opening.onOpenChange}} as |d|>
          <Button @variant="outline" {{d.trigger}}>Open the dialog</Button>
          <d.Content>
            <d.Header>
              <d.Title>{{text dialog.title}}</d.Title>
              <d.Description>The customer gets an email.</d.Description>
            </d.Header>
            <d.Footer>
              <Button @variant="destructive" {{d.close}}>Delete</Button>
            </d.Footer>
          </d.Content>
        </Dialog>
      </template>,
    },
    {
      name: 'Forms/Field',
      controls: field.__controls,
      props: field,
      Template: <template>
        <div class="jg-form">
          {{#if field.hasLabel}}<label for="jg-address">{{text field.label}}</label>{{/if}}
          <Input id="jg-address" autocomplete="off" />
        </div>
      </template>,
    },
    {
      name: 'Forms/Sign-up',
      controls: signUp.__controls,
      props: signUp,
      Template: <template>
        <form class="jg-form" {{on "submit" submit}}>
          <label for="jg-shop">Name of the shop</label>
          <Input id="jg-shop" autocomplete="off" @defaultValue="Alder and Finch" />
          <label for="jg-plan">Plan</label>
          <NativeSelect
            id="jg-plan"
            @value={{text signUp.plan}}
            @onValueChange={{fn (mutProp signUp) "plan"}}
            as |s|
          >
            <s.Option @value="Bench">Bench</s.Option>
            <s.Option @value="Workshop">Workshop</s.Option>
            <s.Option @value="Factory">Factory</s.Option>
          </NativeSelect>
          <Button type="submit">Start</Button>
        </form>
      </template>,
    },
  ]
}

/** Writes a prop of a story from its template. */
const mutProp = (props: Record<string, unknown>) => (name: string, value: string) => {
  props[name] = value
}
