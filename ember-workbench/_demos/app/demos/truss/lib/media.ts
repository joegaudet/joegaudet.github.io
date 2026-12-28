// The model of the pipeline editor: the steps of a video upload, the variants of each step, and
// the budgets of one item. The numbers are sample data.
import type { Measure, Model, Plan, Rule } from './solver.ts'

export interface Variant {
  name: string
  /** Seconds. */
  time: number
  /** Dollars. */
  cost: number
  /** Gigabytes of GPU memory. */
  gpu: number
  /** How much of the quality is left after the step: 1 is all of it. */
  quality: number
}

export interface StepModel {
  id: string
  name: string
  unit: 'CPU' | 'GPU' | 'NET'
  needs: string
  rule?: string
  variants: readonly Variant[]
}

const variant = (name: string, time: number, cost: number, gpu = 0, quality = 1): Variant => ({
  name,
  time,
  cost,
  gpu,
  quality,
})

export const STEPS: readonly StepModel[] = [
  {
    id: 'ingest',
    name: 'Ingest',
    unit: 'CPU',
    needs: 'bucket.read',
    variants: [variant('s3-batch', 0.04, 0.0001)],
  },
  {
    id: 'decode',
    name: 'Decode',
    unit: 'CPU',
    needs: 'cpu.avx2',
    variants: [variant('ffmpeg-cpu', 0.18, 0.0003)],
  },
  {
    id: 'thumbnail',
    name: 'Thumbnail',
    unit: 'CPU',
    needs: 'cpu.avx2',
    variants: [variant('webp-q80', 0.05, 0.0001), variant('avif-q60', 0.11, 0.0002)],
  },
  {
    id: 'upscale',
    name: 'Upscale',
    unit: 'GPU',
    needs: 'gpu.cuda',
    rule: 'if input.height < 720 then variant != "none"',
    variants: [
      variant('none', 0, 0, 0, 0.6),
      variant('bicubic', 0.05, 0.0001, 0, 0.7),
      variant('esrgan-x2', 0.31, 0.0009, 1.6, 0.86),
      variant('esrgan-x4', 0.74, 0.0019, 2.5, 0.93),
    ],
  },
  {
    id: 'encode',
    name: 'Encode',
    unit: 'GPU',
    needs: 'gpu.nvenc',
    rule: 'variant runs on the GPU',
    variants: [
      variant('h264-cpu', 0.42, 0.0004, 0, 1),
      variant('av1-gpu', 0.12, 0.0006, 0.8, 0.98),
    ],
  },
  {
    id: 'publish',
    name: 'Publish',
    unit: 'NET',
    needs: 'cdn.write',
    variants: [variant('cdn-push', 0.16, 0.0002)],
  },
]

export const UPSCALE = 3
export const ENCODE = 4

export interface Budgets {
  time: number
  cost: number
  gpu: number
  floor: number
}

export const chosen = (plan: Plan): Variant[] =>
  STEPS.flatMap((step, i) => step.variants[plan[i]!] ?? [])

const sumOf =
  (key: 'time' | 'cost' | 'gpu'): Measure =>
  plan =>
    chosen(plan).reduce((sum, item) => sum + item[key], 0)

export const time = sumOf('time')
export const cost = sumOf('cost')
export const gpu = sumOf('gpu')
export const quality = (plan: Plan): number =>
  chosen(plan).reduce((product, item) => product * item.quality, 1)

export const ALL_RULES = ['time', 'cost', 'gpu', 'floor', 'gpu-encode', 'height'] as const

export function pipeline(budgets: Budgets): Model {
  const inside =
    (measure: Measure, most: number): Measure =>
    plan =>
      Math.max(0, measure(plan) - most)
  const rules: Rule[] = [
    { key: 'gpu', priority: 1, violation: inside(gpu, budgets.gpu) },
    { key: 'time', priority: 2, violation: inside(time, budgets.time) },
    { key: 'cost', priority: 3, violation: inside(cost, budgets.cost) },
    { key: 'floor', priority: 4, violation: plan => Math.max(0, budgets.floor - quality(plan)) },
    { key: 'gpu-encode', priority: 5, violation: plan => (plan[ENCODE] === 0 ? 1 : 0) },
    // The input of the demo has a height of 480.
    { key: 'height', priority: 6, violation: plan => (plan[UPSCALE] === 0 ? 1 : 0) },
  ]
  return {
    domains: STEPS.map(step => step.variants.map((_, i) => i)),
    rules,
    // 1 the best quality, 2 the lowest cost, 3 the shortest time.
    stages: [plan => 1 - quality(plan), cost, time],
  }
}
