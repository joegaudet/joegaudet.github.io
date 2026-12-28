import { createBackend } from '../lib/backend.ts'
import { prepare } from '../lib/ready.gts'
import Approvals, { prepareWrite } from '../lib/approvals.gts'

const { first, Ready } = prepare(async () => prepareWrite(await createBackend(), false))
await first

<template><Ready @body={{Approvals}} /></template>
