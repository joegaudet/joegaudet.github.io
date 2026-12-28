// One device: the order, the shop note with co-edit, and the state of its connection.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { on } from '@ember/modifier'
import { htmlSafe } from '@ember/template'
import { Input, NativeSelect, Switch } from '@ember-joinery/ember'
import { AvatarStack, ConnectionBadge, LiveCursors, SyncStatus, Typing } from '@dovetail-ts/ember'
import { Editor } from '@dovetail-ts/ember/editor'
import { STATUS_COLOR, STATUSES, usd, type Status } from '../../shared/shop.ts'
import type { Device } from './shop.ts'

export default class DevicePane extends Component<{ Args: { device: Device } }> {
  /** The text of the total while the person types. */
  @tracked draft?: string

  get device(): Device {
    return this.args.device
  }

  get status() {
    return this.device.dovetail.status
  }

  get isOnline(): boolean {
    return this.device.network.isOnline
  }

  get total(): string {
    return this.draft ?? usd(this.device.order.total)
  }

  get dot() {
    return htmlSafe(`color: ${STATUS_COLOR[this.device.order.status]}`)
  }

  setStatus = (status: string): void => {
    void this.device.write({ status: status as Status })
  }

  type = (text: string): void => {
    this.draft = text
  }

  /** The total is a write when the person leaves the field, or uses Enter. */
  saveTotal = (): void => {
    const total = Number(this.draft?.replace(/[$,\s]/g, ''))
    if (this.draft && total >= 0 && total !== this.device.order.total) {
      void this.device.write({ total })
    }
    this.draft = undefined
  }

  typing = (): void => this.device.presence.typing()

  <template>
    <section class="bx dv-device" aria-label={{this.device.name}} data-status={{this.status}}>
      <header class="r sb lb">
        <span class="r dv-name">
          <h4>{{this.device.name}}</h4>
          <Switch
            @size="sm"
            @checked={{this.isOnline}}
            @onCheckedChange={{this.device.setOnline}}
            aria-label="Network of {{this.device.name}}"
          />
        </span>
        <ConnectionBadge
          class="dv-badge"
          @state={{this.status}}
          @queued={{this.device.dovetail.queued}}
        />
      </header>
      <div class="dv-body">
        <div class="r sb dv-title">
          <h4>Oak dining table</h4>
          <AvatarStack @presence={{this.device.presence}} />
        </div>
        <p class="m">Order 1042, Harlow and Reyes</p>
        <div class="g dv-fields">
          <label class="cd">
            <span class="m">Status</span>
            <span class="r">
              <span class="d" style={{this.dot}}></span>
              <NativeSelect
                class="dv-field"
                aria-label="Status"
                @value={{this.device.order.status}}
                @onValueChange={{this.setStatus}}
                as |s|
              >
                {{#each STATUSES as |status|}}
                  <s.Option @value={{status}}>{{status}}</s.Option>
                {{/each}}
              </NativeSelect>
            </span>
          </label>
          <label class="cd">
            <span class="m">Total</span>
            <Input
              class="dv-field dv-total num"
              inputmode="decimal"
              autocomplete="off"
              @value={{this.total}}
              @onValueChange={{this.type}}
              {{on "change" this.saveTotal}}
            />
          </label>
        </div>
        <p class="s dv-label">Shop note</p>
        <LiveCursors class="dv-note" @presence={{this.device.presence}} {{on "input" this.typing}}>
          <Editor @doc={{this.device.doc}} @user={{this.device.user}} @label="Shop note" />
        </LiveCursors>
      </div>
      <footer class="r sb lt">
        <SyncStatus @status={{this.status}} @queued={{this.device.dovetail.queued}} />
        {{#if this.isOnline}}
          <Typing @presence={{this.device.presence}} />
        {{else}}
          <p>They go out when you are online</p>
        {{/if}}
      </footer>
    </section>
  </template>
}
