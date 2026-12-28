// The command-demo example of the guide, as in the picture.
import { fn } from '@ember/helper'
import { Command, Icon, toast } from '@ember-joinery/ember'
import { Calculator, Calendar, CreditCard, Settings, Smile, User } from '../_kit/icons.ts'
import Stage from '../_kit/stage.gts'

const open = (name: string) => toast(`${name} opened`)

<template>
  <Stage>
    <Command class="max-w-sm rounded-lg border" as |c|>
      <c.Input placeholder="Type a command or search..." />
      <c.List>
        <c.Empty>No results found.</c.Empty>
        <c.Group @heading="Suggestions">
          <c.Item @onSelect={{fn open "Calendar"}}>
            <Icon @icon={{Calendar}} />
            <span>Calendar</span>
          </c.Item>
          <c.Item @onSelect={{fn open "Search Emoji"}}>
            <Icon @icon={{Smile}} />
            <span>Search Emoji</span>
          </c.Item>
          <c.Item @disabled={{true}}>
            <Icon @icon={{Calculator}} />
            <span>Calculator</span>
          </c.Item>
        </c.Group>
        <c.Separator />
        <c.Group @heading="Settings">
          <c.Item @onSelect={{fn open "Profile"}}>
            <Icon @icon={{User}} />
            <span>Profile</span>
            <c.Shortcut>⌘P</c.Shortcut>
          </c.Item>
          <c.Item @onSelect={{fn open "Billing"}}>
            <Icon @icon={{CreditCard}} />
            <span>Billing</span>
            <c.Shortcut>⌘B</c.Shortcut>
          </c.Item>
          <c.Item @onSelect={{fn open "Settings"}}>
            <Icon @icon={{Settings}} />
            <span>Settings</span>
            <c.Shortcut>⌘S</c.Shortcut>
          </c.Item>
        </c.Group>
      </c.List>
    </Command>
  </Stage>
</template>
