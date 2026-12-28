// The dropdown-menu-demo example of the guide, as in the picture.
import { fn } from '@ember/helper'
import { Button, DropdownMenu, toast } from '@ember-joinery/ember'
import Stage from '../_kit/stage.gts'

const pick = (name: string) => toast(`You chose “${name}”`)

<template>
  <Stage @align="start">
    <DropdownMenu @defaultOpen={{true}} as |m|>
      <Button @variant="outline" {{m.trigger}}>Open</Button>
      <m.Content class="w-40" @align="start">
        <m.Group>
          <m.Label>My Account</m.Label>
          <m.Item @onSelect={{fn pick "Profile"}}>
            Profile
            <m.Shortcut>⇧⌘P</m.Shortcut>
          </m.Item>
          <m.Item @onSelect={{fn pick "Billing"}}>
            Billing
            <m.Shortcut>⌘B</m.Shortcut>
          </m.Item>
          <m.Item @onSelect={{fn pick "Settings"}}>
            Settings
            <m.Shortcut>⌘S</m.Shortcut>
          </m.Item>
        </m.Group>
        <m.Separator />
        <m.Group>
          <m.Item @onSelect={{fn pick "Team"}}>Team</m.Item>
          <m.Sub as |s|>
            <s.Trigger>Invite users</s.Trigger>
            <m.Portal>
              <s.Content>
                <m.Item @onSelect={{fn pick "Email"}}>Email</m.Item>
                <m.Item @onSelect={{fn pick "Message"}}>Message</m.Item>
                <m.Separator />
                <m.Item @onSelect={{fn pick "More..."}}>More...</m.Item>
              </s.Content>
            </m.Portal>
          </m.Sub>
          <m.Item @onSelect={{fn pick "New Team"}}>
            New Team
            <m.Shortcut>⌘+T</m.Shortcut>
          </m.Item>
        </m.Group>
        <m.Separator />
        <m.Group>
          <m.Item @onSelect={{fn pick "GitHub"}}>GitHub</m.Item>
          <m.Item @onSelect={{fn pick "Support"}}>Support</m.Item>
          <m.Item @disabled={{true}}>API</m.Item>
        </m.Group>
        <m.Separator />
        <m.Group>
          <m.Item @onSelect={{fn pick "Log out"}}>
            Log out
            <m.Shortcut>⇧⌘Q</m.Shortcut>
          </m.Item>
        </m.Group>
      </m.Content>
    </DropdownMenu>
  </Stage>
</template>
