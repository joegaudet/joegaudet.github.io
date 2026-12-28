import { createBackend } from '../lib/backend.ts'
import { prepare } from '../lib/ready.gts'
import Integrations from './integrations.gts'

const { first, Ready } = prepare(async () => {
  const backend = await createBackend()
  await Promise.all([
    backend.service.connectorList.reload(),
    backend.service.connectionList.reload(),
  ])
  return backend
})
await first

<template><Ready @body={{Integrations}} /></template>
