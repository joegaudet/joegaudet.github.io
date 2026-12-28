// The first thing on the Biscuit site: four connections, a pull request that a Slack message
// mentions, and a write of an agent that waits for a person.
import { createBackend } from './lib/backend.ts'
import { prepare } from './lib/ready.gts'
import Desk from './desk.gts'

const { first, Ready } = prepare(async () => {
  const backend = await createBackend({
    agent: 'release-bot',
    seeds: [
      { connector: 'github', status: 'live', resource: 'pull requests', records: 214 },
      { connector: 'slack', status: 'live', resource: 'channels', records: 38 },
      { connector: 'linear', status: 'backfill', resource: 'issues', records: 1204 },
      { connector: 'notion', status: 'needs-reauth' },
    ],
  })
  const [pull, message] = await Promise.all([
    backend.service.client.records.get({
      connector: 'github',
      type: 'pull_request',
      id: 'acme/app#42',
    }),
    backend.service.client.query({ connectors: ['slack'], type: 'message' }),
  ])
  await Promise.all([
    backend.service.connectorList.reload(),
    backend.service.connectionList.reload(),
  ])
  return {
    ...backend,
    pull: pull!,
    message: message.records[0]!,
    approval: await backend.ask('Shipped.'),
  }
})
await first

<template><Ready @body={{Desk}} /></template>
