// The crew of the demo. Foreman runs the turns, the tool calls and the approval, in this page. Only
// the models are scripts: each one gives a fixed answer to a kind of question. No network, no key.
import { LoopAgent, type Provider, type Tool } from '@foreman-ts/core'
import { ChatSession, LocalConnection, type ChatAgent } from '@foreman-ts/ember'

export interface Member extends ChatAgent {
  letter: string
  color: string
  source: string
}

export const CREW: Member[] = [
  { id: 'estimator', name: 'Estimator', letter: 'E', color: '#a8553a', source: 'Anthropic' },
  { id: 'buyer', name: 'Buyer', letter: 'B', color: '#2f7d6b', source: 'OpenAI' },
  { id: 'cutter', name: 'Cut planner', letter: 'C', color: '#3869c6', source: 'Ollama, on site' },
  { id: 'reviewer', name: 'Reviewer', letter: 'R', color: '#6b4a9a', source: 'MCP client' },
]

export const FIRST = 'Can we ship 1042 on Monday? Check the stock first.'
/** What the simulated microphone hears. */
export const HEARD = 'What does the oak table cost us?'

const calm = matchMedia('(prefers-reduced-motion: reduce)')

type Chunk = { text: string } | { tool: string; args: Record<string, string | number> }

/** The shop that the tools read and change. */
class Shop {
  boards = 3
  hasOrdered = false
}

/** The script of a model: what it does for a question, and after the result of its tool. */
function script(agent: string, question: string, result: string | null, shop: Shop): Chunk[] {
  const text = question.toLowerCase()
  if (agent === 'cutter') {
    if (result === null && /ship|stock|oak|board|enough|monday/.test(text))
      return [
        {
          text: shop.hasOrdered
            ? 'Let me count the boards again.'
            : 'Two legs and the breadboard ends are left. We are short two oak boards.',
        },
        { tool: 'stock.find', args: { species: 'oak' } },
      ]
    if (result !== null)
      return shop.hasOrdered ? [{ text: 'With the two boards of Saturday, we have enough.' }] : []
    return [{ text: 'I cut the legs first, then the breadboard ends. It takes four hours.' }]
  }
  if (agent === 'buyer') {
    if (result === null)
      return shop.hasOrdered
        ? [{ text: 'Two oak boards are on order. They come on Saturday.' }]
        : [
            {
              text: 'I can order two boards for Saturday. This spends money, so I need your approval.',
            },
            { tool: 'boards.order', args: { species: 'oak', count: 2, total: 312 } },
          ]
    return shop.hasOrdered
      ? [{ text: 'Ordered. The boards come on Saturday, so 1042 can ship on Monday.' }]
      : [{ text: 'I did not order the boards. Then 1042 cannot ship on Monday.' }]
  }
  if (agent === 'estimator')
    return [
      {
        text: 'The wood is $1,140, the work is $2,200 and the finish is $180. The price is $4,850.',
      },
    ]
  return [
    {
      text: shop.hasOrdered
        ? 'I read the plan. The boards come on Saturday and the oil dries in one day. It holds.'
        : 'I read the plan. It has one risk: nobody ordered the two oak boards.',
    },
  ]
}

function provider(agent: string, shop: Shop, isFast: () => boolean): Provider {
  return {
    name: 'script',
    async *stream(request, options) {
      const asked = request.messages.findLast(
        ({ role, content }) => role === 'user' && content.some(({ type }) => type === 'text'),
      )
      const part = asked?.content.find(content => content.type === 'text')
      const question = part?.type === 'text' ? part.text : ''
      // The calls of this turn come after the last message of the user and of the other agents.
      const last = request.messages.at(-1)
      // A result comes as a message of the user. The result of another agent is also in the history, so the id of a call has its agent.
      const isResult = JSON.stringify(last ?? null).includes(`"${agent}-call-`)
      let calls = 0
      for (const chunk of script(agent, question, isResult ? 'yes' : null, shop)) {
        if ('tool' in chunk) {
          yield {
            type: 'tool-call',
            id: `${agent}-call-${request.messages.length}-${++calls}`,
            name: chunk.tool,
            arguments: chunk.args,
          }
          continue
        }
        for (const text of chunk.text.split(/(?<= )/)) {
          if (!isFast()) await new Promise(done => setTimeout(done, 40))
          if (options?.signal?.aborted) throw new DOMException('Stopped', 'AbortError')
          yield { type: 'text-delta', text }
        }
      }
      yield { type: 'finish', reason: calls ? 'tool-use' : 'stop' }
    },
  }
}

export function startCrew(): { session: ChatSession; ready: Promise<void> } {
  const shop = new Shop()
  let isFirst = true
  const isFast = () => isFirst || calm.matches
  const find: Tool = {
    name: 'stock.find',
    description: 'Counts the boards in the shop.',
    inputSchema: { type: 'object', properties: { species: { type: 'string' } } },
    approval: 'auto',
    run: async () => {
      if (!isFast()) await new Promise(done => setTimeout(done, 500))
      return `${shop.boards} boards`
    },
  }
  const order: Tool = {
    name: 'boards.order',
    description: 'Orders boards. It spends money.',
    inputSchema: { type: 'object', properties: { count: { type: 'number' } } },
    approval: 'ask',
    run: () => {
      shop.hasOrdered = true
      return 'Ordered'
    },
  }
  const connection = new LocalConnection({
    session: 'order-1042',
    agent: 'cutter',
    user: 'jo',
    agentFor: (_, agent) =>
      new LoopAgent({
        name: agent,
        model: 'script',
        price: null,
        provider: provider(agent, shop, isFast),
        tools: agent === 'cutter' ? [find] : agent === 'buyer' ? [order] : [],
      }),
  })
  const session = new ChatSession({
    id: 'order-1042',
    user: { id: 'jo', name: 'Jo Gray' },
    agents: CREW,
    selected: ['cutter', 'buyer'],
    connection,
  }).start()

  // The first turns run before the first paint, until the buyer waits for a person.
  const ready = (async () => {
    // With this mode, each selected agent answers, one after the other.
    await session.setMode('round-robin')
    void session.send(FIRST)
    for (let i = 0; i < 200; i++) {
      if (session.turns.some(turn => turn.approvals.length > 0)) break
      await new Promise(done => setTimeout(done, 4))
    }
    session.selectAgents(['cutter'])
    isFirst = false
  })()
  return { session, ready }
}
