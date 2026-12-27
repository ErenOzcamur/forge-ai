import { useEffect, useRef, useState } from 'react'
import type { Generate, GenerateRequest, GenerateResult } from '../data/ai-types'
import { message } from './kit'

export const AI_MISSING = 'Yapay zekâ bu sürümde yapılandırılmamış. Kayıtlı araçlar ve elle oluşturma çalışır.'

/** One request at a time. A cancelled or superseded answer is never applied. */
export function useGenerate(generate: Generate | null) {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const current = useRef<AbortController | null>(null)
  useEffect(() => () => {
    current.current?.abort()
    current.current = null
  }, [])

  const cancel = () => {
    current.current?.abort()
    current.current = null
    setBusy(null)
  }
  const run = async (request: GenerateRequest): Promise<GenerateResult | null> => {
    if (!generate) {
      setError(AI_MISSING)
      return null
    }
    if (current.current) return null
    const controller = new AbortController()
    current.current = controller
    setError(null)
    setBusy(request.task === 'sketch' ? 'Çizim gönderildi, yanıt bekleniyor' : 'İstek gönderildi, yanıt bekleniyor')
    try {
      const result = await generate(request, controller.signal)
      return current.current === controller ? result : null
    } catch (failure) {
      if (current.current === controller) setError(message(failure))
      return null
    } finally {
      if (current.current === controller) {
        current.current = null
        setBusy(null)
      }
    }
  }
  return { busy, error, run, cancel, setError }
}
