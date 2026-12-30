// Contract between the app and the forge-generate Edge Function.
import type { AppSpec } from '../core/spec'

export type GenerateRequest = (
  | { task: 'create'; prompt: string }
  | { task: 'edit'; prompt: string; spec: AppSpec }
  | { task: 'sketch'; prompt?: string; imageBase64: string; mimeType: 'image/jpeg' }
) & {
  /** Language of the labels the model writes. Turkish when absent. */
  lang?: 'en'
}

export type GenerateResult =
  | { kind: 'spec'; spec: AppSpec; model: string; ms: number; uncertain: string[] }
  | { kind: 'clarify'; question: string; options: string[] }
  | { kind: 'unsupported'; message: string }

export type Generate = (request: GenerateRequest, signal?: AbortSignal) => Promise<GenerateResult>
