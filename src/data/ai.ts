// Client side of forge-generate. Errors carry a Turkish message ready to show.
import { FunctionsFetchError, FunctionsHttpError, type SupabaseClient } from '@supabase/supabase-js'
import { checkEdit, parseSpec } from '../core/spec'
import type { Generate, GenerateRequest, GenerateResult } from './ai-types'

export const TIMEOUT_MS = { text: 25_000, image: 40_000 }

const MESSAGES = {
  unauthenticated: 'Üretim için giriş yapman gerekiyor.',
  rate_limited: 'Çok hızlı gittin. Bir dakikada en fazla 4 üretim yapılabilir.',
  quota: 'Ücretsiz yapay zekâ kotası doldu. Daha sonra dene veya aracı elle oluştur.',
  network: 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.',
  not_configured: 'Yapay zekâ henüz yapılandırılmamış.',
  timeout: 'Yanıt zamanında gelmedi. Tekrar dene.',
  too_large: 'İstek çok büyük. Metni kısalt veya daha küçük bir görsel seç.',
  invalid_request: 'İstek geçersiz. Metni veya görseli kontrol et.',
  invalid_output: 'Yapay zekâ geçerli bir araç üretemedi. İsteğini biraz daha açık yaz.',
  model_failed: 'Yapay zekâ şu an yanıt veremiyor. Biraz sonra tekrar dene.',
  internal: 'Sunucuda bir hata oluştu. Tekrar dene.',
}
export type AiErrorCode = keyof typeof MESSAGES

export class AiError extends Error {
  constructor(readonly code: AiErrorCode, cause?: unknown) {
    super(MESSAGES[code], { cause })
  }
}

export async function toAiError(error: unknown): Promise<AiError> {
  if (error instanceof FunctionsFetchError) return new AiError('network', error)
  if (!(error instanceof FunctionsHttpError)) return new AiError('internal', error)
  const response = error.context as Response
  // A gateway error has no JSON body; the status alone decides then.
  const body = await response.json().catch(() => null)
  const code = body?.error
  if (typeof code === 'string' && Object.hasOwn(MESSAGES, code)) return new AiError(code as AiErrorCode, error)
  if (response.status === 401) return new AiError('unauthenticated', error)
  if (response.status === 404) return new AiError('not_configured', error)
  return new AiError(response.status === 504 || response.status === 546 ? 'timeout' : 'internal', error)
}

export function checkResult(data: unknown, request: GenerateRequest): GenerateResult {
  const result = data as GenerateResult | null
  if (result?.kind === 'clarify' && typeof result.question === 'string' && Array.isArray(result.options)) return result
  if (result?.kind === 'unsupported' && typeof result.message === 'string') return result
  if (result?.kind === 'spec') {
    const parsed = parseSpec(result.spec)
    if (parsed.ok && !(request.task === 'edit' && checkEdit(request.spec, parsed.spec).length)) {
      return { ...result, spec: parsed.spec, uncertain: result.uncertain ?? [] }
    }
  }
  throw new AiError('invalid_output')
}

export function createGenerate(client: SupabaseClient): Generate {
  return async (request, signal) => {
    const session = await client.auth.getSession()
    if (!session.data.session) throw new AiError('unauthenticated', session.error)
    signal?.throwIfAborted()

    const timeout = AbortSignal.timeout(request.task === 'sketch' ? TIMEOUT_MS.image : TIMEOUT_MS.text)
    const { data, error } = await client.functions.invoke('forge-generate', {
      body: request,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
    signal?.throwIfAborted() // cancelled by the caller: surface as AbortError, not as a failure
    if (timeout.aborted) throw new AiError('timeout', error)
    if (error) throw await toAiError(error)
    return checkResult(data, request)
  }
}
