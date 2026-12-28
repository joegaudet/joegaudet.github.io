// The assistant of the desk. Foreman runs it: the session, the turns and the tool calls are real.
// Only the model is a script: it reads the order and writes a short answer. No network.
import { LoopAgent, type Provider } from '@foreman-ts/core'
import { ChatSession, LocalConnection } from '@foreman-ts/ember'
import { questionFor } from './script-agent-text.ts'
import { partsOf, shortDay, isWorkday, type Desk, type OrderRecord } from './store.ts'

const calm = matchMedia('(prefers-reduced-motion: reduce)')

const WORK: Record<string, string> = {
  Draft: 'It waits for your approval.',
  Approved: 'It is approved. The saw takes it next.',
  Cutting: 'It is at the saw now.',
  Finishing: 'All parts are cut. It gets its last coat of oil.',
  Shipped: 'It is shipped. There is nothing left to do.',
}

/** The answer to a question about an order, from the data of the desk. */
export function answer(desk: Desk, order: OrderRecord, question: string): string {
  const text = question.toLowerCase()
  if (/when|date|deliver|ship|monday/.test(text))
    return isWorkday(order.delivery)
      ? `It goes out on ${shortDay(order.delivery)}.`
      : `The date is ${shortDay(order.delivery)}, and we do not deliver on that day. Select a weekday.`
  if (/stock|board|wood|oak|buy/.test(text)) {
    const board = desk.stock.find(({ wood }) => wood === order.wood)!
    return `We have ${board.boards} ${order.wood.toLowerCase()} boards, and it needs ${board.need}.`
  }
  if (/price|total|cost|how much|\$/.test(text)) return `The total is ${order.price}.`
  if (/who|customer/.test(text)) return `It is for ${order.customer}.`
  if (order.id === 1042 && order.status === 'Cutting' && /cut|left|next|status/.test(text))
    return 'Two legs and the breadboard ends. The top is glued and in clamps until 15:00.'
  if (/next|status|left|cut/.test(text)) return WORK[order.status]!
  return 'I can tell you what is left to cut, the date, the stock, the price and the customer.'
}

/** A provider that streams the scripted answer, word by word. */
function script(desk: Desk, order: OrderRecord, fast: () => boolean): Provider {
  return {
    name: 'script',
    async *stream(request) {
      const last = [...request.messages].reverse().find(message => message.role === 'user')
      const part = last?.content.find(content => content.type === 'text')
      const words = answer(desk, order, part?.type === 'text' ? part.text : '').split(/(?<= )/)
      for (const text of words) {
        if (!fast()) await new Promise(done => setTimeout(done, 45))
        yield { type: 'text-delta', text }
      }
      yield { type: 'finish', reason: 'stop' }
    },
  }
}

export interface Talk {
  session: ChatSession
  ready: Promise<void>
}

/** A chat about one order. Its first question is in it when it starts. */
export function talkAbout(desk: Desk, order: OrderRecord): Talk {
  let isFirst = true
  const id = `order-${order.id}`
  const connection = new LocalConnection({
    session: id,
    agent: 'desk',
    user: 'jo',
    agentFor: () =>
      new LoopAgent({
        name: 'desk',
        model: 'script',
        price: null,
        provider: script(desk, order, () => isFirst || calm.matches),
        tools: [],
      }),
  })
  const session = new ChatSession({
    id,
    user: { id: 'jo', name: 'Jo Gray' },
    agents: [{ id: 'desk', name: 'Desk assistant' }],
    connection,
  }).start()
  const ready = session
    .send(questionFor(order))
    .then(() => connection.settled())
    .then(() => void (isFirst = false))
  return { session, ready }
}

export const hasCuts = (order: OrderRecord): boolean =>
  order.status !== 'Finishing' && order.status !== 'Shipped' && partsOf(order).length > 0
