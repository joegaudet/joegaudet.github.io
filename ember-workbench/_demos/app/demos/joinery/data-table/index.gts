// The data-table-demo example of the guide, as in the picture.
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import { Button, DropdownMenu, Icon, Input, toast } from '@ember-joinery/ember'
import { DataTable, type DefaultFeatures, type Table } from '@ember-joinery/data-table'
import { ChevronDown, Ellipsis } from '../_kit/icons.ts'
import Stage from '../_kit/stage.gts'

type Payment = {
  id: string
  amount: number
  status: 'pending' | 'processing' | 'success' | 'failed'
  email: string
}

const data: Payment[] = [
  {
    id: 'm5gr84i9',
    amount: 316,
    status: 'success',
    email: 'ken99@example.com',
  },
  {
    id: '3u1reuv4',
    amount: 242,
    status: 'success',
    email: 'Abe45@example.com',
  },
  {
    id: 'derv1ws0',
    amount: 837,
    status: 'processing',
    email: 'Monserrat44@example.com',
  },
  {
    id: '5kma53ae',
    amount: 874,
    status: 'success',
    email: 'Silas22@example.com',
  },
  {
    id: 'bhqecj4p',
    amount: 721,
    status: 'failed',
    email: 'carmella@example.com',
  },
]

type Payments = Table<DefaultFeatures, Payment>

// Format the amount as a dollar amount.
const usd = (amount: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(amount)
const copyPaymentId = async (payment: Payment) => {
  await navigator.clipboard.writeText(payment.id)
  toast(`${payment.id} copied`)
}
const showCustomer = (payment: Payment) =>
  toast(payment.email.toLowerCase(), { description: 'The customer of this payment' })
const showPayment = (payment: Payment) =>
  toast(`Payment ${payment.id}`, { description: `${usd(payment.amount)}, ${payment.status}` })
const emailFilter = (table: Payments) =>
  (table.getColumn('email')?.getFilterValue() as string) ?? ''
const filterEmails = (table: Payments, value: string) =>
  table.getColumn('email')?.setFilterValue(value)
const hideableColumns = (table: Payments) =>
  table.getAllColumns().filter(column => column.getCanHide())
const not = (value: boolean) => !value

// The columns are in the template: the table makes its TanStack table from them, and renders
// it. A column with no <:cell> block shows its value. @sortable puts upstream's sort button in
// the header. The actions column has a visually hidden header, as a header cell must have a
// name (axe's empty-table-header).
<template>
  <Stage>
    <DataTable
      @data={{data}}
      @tableClass="overflow-hidden rounded-md border border-border"
      class="w-full"
    >
      <:columns as |t|>
        <t.SelectionColumn />
        <t.Column @id="status" @label="Status">
          <:cell as |c|><div class="capitalize">{{c.value}}</div></:cell>
        </t.Column>
        <t.Column @id="email" @label="Email" @sortable={{true}} @filter="includesString">
          <:cell as |c|><div class="lowercase">{{c.value}}</div></:cell>
        </t.Column>
        <t.Column @id="amount" @label="Amount" @align="end">
          <:cell as |c|><div class="font-medium">{{usd c.value}}</div></:cell>
        </t.Column>
        <t.Column @id="actions" @label="Actions" @sortable={{false}} @hideable={{false}}>
          <:header as |h|><span class="sr-only">{{h.label}}</span></:header>
          <:cell as |c|>
            <DropdownMenu as |m|>
              <Button @variant="ghost" @size="icon-xs" {{m.trigger}}>
                <span class="sr-only">Open menu</span>
                <Icon @icon={{Ellipsis}} />
              </Button>
              <m.Content @align="end" class="w-40">
                <m.Group>
                  <m.Label>Actions</m.Label>
                  <m.Item {{on "click" (fn copyPaymentId c.row)}}>
                    Copy payment ID
                  </m.Item>
                </m.Group>
                <m.Group>
                  <m.Item {{on "click" (fn showCustomer c.row)}}>View customer</m.Item>
                  <m.Item {{on "click" (fn showPayment c.row)}}>View payment details</m.Item>
                </m.Group>
              </m.Content>
            </DropdownMenu>
          </:cell>
        </t.Column>
      </:columns>
      <:toolbar as |dt|>
        <div class="flex items-center gap-2 py-4">
          <Input
            placeholder="Filter emails..."
            @value={{emailFilter dt.table}}
            @onValueChange={{fn filterEmails dt.table}}
            class="max-w-sm"
            {{dt.filter "email"}}
          />
          <DropdownMenu {{dt.viewOptions}} as |m|>
            <Button @variant="outline" class="ml-auto" {{m.trigger}}>
              Columns
              <Icon @icon={{ChevronDown}} />
            </Button>
            <m.Content @align="end">
              <m.Group>
                {{#each (hideableColumns dt.table) key="id" as |column|}}
                  <m.CheckboxItem
                    class="capitalize"
                    @checked={{(column.getIsVisible)}}
                    @onCheckedChange={{column.toggleVisibility}}
                  >
                    {{column.id}}
                  </m.CheckboxItem>
                {{/each}}
              </m.Group>
            </m.Content>
          </DropdownMenu>
        </div>
      </:toolbar>
      <:footer as |dt|>
        <div class="flex items-center justify-end space-x-2 py-4">
          <div class="flex-1 text-sm text-muted-foreground">
            {{#let
              (dt.table.getFilteredSelectedRowModel) (dt.table.getFilteredRowModel)
              as |selected filtered|
            }}
              {{selected.rows.length}}
              of
              {{filtered.rows.length}}
              row(s) selected.
            {{/let}}
          </div>
          <div class="space-x-2">
            <Button
              @variant="outline"
              @size="sm"
              disabled={{not (dt.table.getCanPreviousPage)}}
              {{on "click" dt.table.previousPage}}
              {{dt.previousPage}}
            >
              Previous
            </Button>
            {{~! React puts no space between the buttons, so neither does this ~}}
            <Button
              @variant="outline"
              @size="sm"
              disabled={{not (dt.table.getCanNextPage)}}
              {{on "click" dt.table.nextPage}}
              {{dt.nextPage}}
            >
              Next
            </Button>
          </div>
        </div>
      </:footer>
    </DataTable>
  </Stage>
</template>
