// Three devices and one Dovetail server, in this page. Each device has its own connection, its own
// write queue and its own copy of the order and of the note. There is no network: the server is the
// real server core of Dovetail with its in-page transport.
import { tracked } from '@glimmer/tracking'
import { destroy } from '@ember/destroyable'
import type { NetworkSignal, PresenceUser } from '@dovetail-ts/core'
import { yjsEngine } from '@dovetail-ts/crdt-yjs'
import { DovetailService, type LiveDoc, type LivePresence } from '@dovetail-ts/ember'
import type { StoreOp } from '@dovetail-ts/protocol'
import { inPageServer } from '@dovetail-ts/server/browser'
import * as Y from 'yjs'
import type { Status } from '../../shared/shop.ts'

const ROOM = 'order:1042'
const NOTE =
  'Use the quartersawn boards for the top. Leave 6 mm at each breadboard end so the wood can move. Send a photo before the finish.'
/** The caret of Jo is after the first sentence. */
const CARET = 40
const HOUR = 3_600_000

export interface Order {
  status: Status
  total: number
}

const MINA = { id: 'mina', name: 'Mina Okafor', color: '#a8553a' }
const PRIYA = { id: 'priya', name: 'Priya Nair', color: '#2f7d6b' }
const JO = { id: 'jo', name: 'Jo Gray', color: '#5b62c9' }
const PEOPLE = new Map([MINA, PRIYA, JO].map(person => [person.id, person]))

/** The write queue is in IndexedDB. A demo keeps nothing, so the old databases go away. */
const PREFIX = 'workbench-demo-dovetail-'
const clean = async (): Promise<void> => {
  for (const { name } of (await indexedDB.databases?.()) ?? []) {
    if (name?.startsWith(PREFIX)) indexedDB.deleteDatabase(name)
  }
}

const until = async (done: () => boolean): Promise<void> => {
  while (!done()) await new Promise(resolve => setTimeout(resolve, 10))
}

type Server = ReturnType<typeof inPageServer<PresenceUser>>

/** The switch of one device. */
class Network implements NetworkSignal {
  @tracked isOnline = true
  #listeners = new Set<() => void>()

  set(online: boolean): void {
    this.isOnline = online
    for (const listener of [...this.#listeners]) listener()
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }
}

export class Device {
  @tracked order: Order = { status: 'Cutting', total: 4850 }
  readonly network = new Network()
  readonly dovetail: DovetailService = DovetailService.create()
  doc!: LiveDoc
  presence!: LivePresence

  constructor(
    readonly name: string,
    readonly user: PresenceUser,
  ) {}

  async start(server: Server): Promise<void> {
    const key = `${PREFIX}${this.user.id}-${crypto.randomUUID()}`
    await this.dovetail.configure({
      transport: () => server.connect(),
      getToken: () => this.user.id,
      user: this.user,
      // The store of the device: the order, in a tracked field. An app gives its WarpDrive store.
      sink: { apply: this.#apply, peek: this.#peek },
      dbName: key,
      connection: { network: this.network },
      sync: { lockName: key, channel: undefined as never },
      presence: { awayAfter: HOUR, ...(this.user === JO ? { typingTimeout: HOUR } : {}) },
    })
    this.dovetail.subscribe(this, ROOM)
    this.doc = this.dovetail.doc(this, ROOM, yjsEngine())
    this.presence = this.dovetail.presence(this, ROOM)
    await this.doc.ready
  }

  #apply = (op: StoreOp): void => {
    if (op.op !== 'upsert' || Array.isArray(op.document.data)) return
    this.order = { ...this.order, ...(op.document.data?.attributes as Partial<Order>) }
  }

  #peek = () => ({ type: 'order', id: '1042', attributes: { ...this.order } })

  /** Shows the change at once, and puts it in the queue. */
  write(attributes: Partial<Order>): Promise<string> {
    return this.dovetail.write(ROOM, {
      op: 'upsert',
      document: { data: { type: 'order', id: '1042', attributes } },
    })
  }

  setOnline = (online: boolean): void => this.network.set(online)

  stop(): void {
    destroy(this)
    this.dovetail.destroy()
  }
}

const textOf = (live: LiveDoc): Y.XmlFragment =>
  (live.handle as unknown as { doc: Y.Doc }).doc.getXmlFragment('default')

export class Workshop {
  readonly mina = new Device('Mina’s laptop', MINA)
  readonly priya = new Device('Priya’s phone', PRIYA)
  /** Jo has no screen here. Jo stays in the note, with a caret and a pointer. */
  readonly #jo = new Device('Jo', JO)
  readonly devices = [this.mina, this.priya]

  stop(): void {
    for (const device of [...this.devices, this.#jo]) device.stop()
  }

  /** The scene of the drawing: Priya is offline, with two changes in the queue. */
  static async open(): Promise<Workshop> {
    const shop = new Workshop()
    const server = inPageServer<PresenceUser>({
      authenticate: token => (token && PEOPLE.get(token)) || null,
      authorize: () => true,
    })
    const { mina, priya } = shop
    const jo = shop.#jo
    await Promise.all([jo, mina, priya].map(device => device.start(server)))

    const paragraph = new Y.XmlElement('paragraph')
    const text = new Y.XmlText(NOTE)
    paragraph.insert(0, [text])
    textOf(jo.doc).insert(0, [paragraph])
    await until(() => textOf(mina.doc).length > 0 && textOf(priya.doc).length > 0)

    const caret = Y.relativePositionToJSON(Y.createRelativePositionFromTypeIndex(text, CARET))
    jo.presence.set({ cursor: { anchor: caret, head: caret } })
    jo.presence.setPointer({ x: 0.71, y: 0.6 })
    jo.presence.typing()
    await until(() => mina.presence.state.peers.some(peer => peer.pointer !== null))

    priya.setOnline(false)
    await priya.write({ total: 4900 })
    await priya.write({ total: 4990 })
    await until(() => priya.dovetail.queued === 2 && mina.presence.state.peers.length === 1)
    return shop
  }
}

await clean()
