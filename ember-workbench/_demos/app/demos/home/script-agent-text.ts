// The first question of the chat of an order. It has no imports, so the first paint stays small.
export const questionFor = (order: { id: number }): string =>
  order.id === 1042 ? 'What is left to cut for 1042?' : `What is next for ${order.id}?`
