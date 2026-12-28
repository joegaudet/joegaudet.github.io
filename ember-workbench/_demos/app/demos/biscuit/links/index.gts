import { createBackend } from '../lib/backend.ts'
import { prepare } from '../lib/ready.gts'
import Change from './change.gts'

const { first, Ready } = prepare(() => createBackend())
await first

<template><Ready @body={{Change}} /></template>
