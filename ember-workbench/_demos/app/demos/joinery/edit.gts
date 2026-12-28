// The dialog that edits an order, or makes a new one. It is not modal, so the page behind it works.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import type Owner from '@ember/owner'
import { on } from '@ember/modifier'
import {
  Button,
  Calendar,
  Dialog,
  Field,
  FieldLabel,
  Input,
  Label,
  RadioGroup,
  Select,
  Switch,
} from '@ember-joinery/ember'
import { STATUSES, type Status } from '../../shared/shop.ts'
import { FINISHES, type Finish, type Order } from './model.ts'

const letters = {
  formatWeekdayName: (date: Date) => date.toLocaleDateString('en-US', { weekday: 'narrow' }),
}
const idOf = (finish: string) => `finish-${finish.replaceAll(' ', '-')}`

/** A press on a toast is not a press outside of the dialog. */
const keepForToast = (event: Event): void => {
  const { originalEvent } = (event as CustomEvent<{ originalEvent: Event }>).detail
  const target = originalEvent.target
  if (target instanceof Element && target.closest('[data-sonner-toaster]')) event.preventDefault()
}

export default class EditOrder extends Component<{
  Args: { order: Order; isNew: boolean; onSave: (order: Order) => void; onClose: () => void }
}> {
  @tracked draft: Order
  @tracked month: Date

  constructor(owner: Owner, args: EditOrder['args']) {
    super(owner, args)
    this.draft = args.order
    this.month = args.order.due
  }

  #change = (change: Partial<Order>): void => {
    this.draft = { ...this.draft, ...change }
  }
  setItem = (item: string) => this.#change({ item })
  setCustomer = (customer: string) => this.#change({ customer })
  setStatus = (status: string) => this.#change({ status: status as Status })
  setFinish = (finish: string) => this.#change({ finish: finish as Finish })
  setRush = (rush: boolean) => this.#change({ rush })
  setDue = (due: Date | undefined) => due && this.#change({ due })
  setMonth = (month: Date) => (this.month = month)
  setOpen = (open: boolean) => open || this.args.onClose()

  save = (event: Event): void => {
    event.preventDefault()
    this.args.onSave(this.draft)
  }

  <template>
    <Dialog @open={{true}} @onOpenChange={{this.setOpen}} @modal={{false}} as |d|>
      <d.Content class="jo-dialog" @onInteractOutside={{keepForToast}}>
        <d.Title>{{if @isNew "New" "Edit"}} order {{this.draft.id}}</d.Title>
        <d.Description>The customer gets an email when you save.</d.Description>
        <form class="jo-form" {{on "submit" this.save}}>
          <div class="g jo-fields">
            <Field>
              <FieldLabel for="item">Item</FieldLabel>
              <Input
                id="item"
                required
                @value={{this.draft.item}}
                @onValueChange={{this.setItem}}
              />
            </Field>
            {{#if @isNew}}
              <Field>
                <FieldLabel for="customer">Customer</FieldLabel>
                <Input
                  id="customer"
                  required
                  @value={{this.draft.customer}}
                  @onValueChange={{this.setCustomer}}
                />
              </Field>
            {{/if}}
            <Field>
              <FieldLabel for="status">Status</FieldLabel>
              <Select @value={{this.draft.status}} @onValueChange={{this.setStatus}} as |s|>
                <s.Trigger id="status"><s.Value /></s.Trigger>
                <s.Content>
                  {{#each STATUSES as |status|}}
                    <s.Item @value={{status}}>{{status}}</s.Item>
                  {{/each}}
                </s.Content>
              </Select>
            </Field>
            <div class="jo-finish">
              <p id="finish">Finish</p>
              <RadioGroup
                aria-labelledby="finish"
                @value={{this.draft.finish}}
                @onValueChange={{this.setFinish}}
                as |group|
              >
                {{#each FINISHES as |finish|}}
                  <span class="r">
                    <group.Item @value={{finish}} id={{idOf finish}} />
                    <Label for={{idOf finish}}>{{finish}}</Label>
                  </span>
                {{/each}}
              </RadioGroup>
            </div>
            <span class="r jo-rush">
              <Switch id="rush" @checked={{this.draft.rush}} @onCheckedChange={{this.setRush}} />
              <Label for="rush">Rush order</Label>
            </span>
          </div>
          <Calendar
            class="cd jo-calendar"
            aria-label="Delivery date"
            @mode="single"
            @required={{true}}
            @value={{this.draft.due}}
            @onValueChange={{this.setDue}}
            @month={{this.month}}
            @onMonthChange={{this.setMonth}}
            @weekStartsOn={{1}}
            @formatters={{letters}}
          />
          <div class="r jo-actions">
            <Button type="button" @variant="outline" {{d.close}}>Cancel</Button>
            <Button type="submit">{{if @isNew "Make the order" "Save changes"}}</Button>
          </div>
        </form>
      </d.Content>
    </Dialog>
  </template>
}
