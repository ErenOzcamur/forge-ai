/// <reference types="node" />
// Runs against the real project in .env.local: LIVE=1 npx vitest run tests/live.test.ts
// Creates two throwaway accounts and removes the tools it makes.
import { existsSync, readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { describe, expect, test } from 'vitest'
import { createGenerate } from '../src/data/ai'
import { createSupabaseRepo } from '../src/data/supabase-repo'
import { evaluateRecord } from '../src/core/engine'

const env = existsSync('.env.local') ? readFileSync('.env.local', 'utf8') : ''
const value = (name: string) => env.match(new RegExp(`^${name}=(.+)$`, 'm'))?.[1] ?? ''

async function signUp(tag: string) {
  const client = createClient(value('VITE_SUPABASE_URL'), value('VITE_SUPABASE_PUBLISHABLE_KEY'), { auth: { persistSession: false } })
  const { error } = await client.auth.signUp({ email: `forge.test.${tag}.${Date.now()}@example.com`, password: crypto.randomUUID() })
  if (error) throw error
  return { client, repo: createSupabaseRepo(client), generate: createGenerate(client) }
}

describe.skipIf(!process.env.LIVE)('live project', () => {
  test('text to tool, records, edit by sentence, isolation, sketch', { timeout: 240_000 }, async () => {
    const a = await signUp('a')
    const id = crypto.randomUUID()

    const made = await a.generate({ task: 'create', prompt: 'Öğrenci kodu, vize ve final notu girebildiğim bir ders takipçisi yap. Notlar 0 ile 100 arasında olsun. Açık tema kullan.' })
    console.log('create', JSON.stringify(made))
    if (made.kind !== 'spec') throw new Error(made.kind)
    await a.repo.createTool(id, made.spec, 'text')
    const [code, mid, final] = made.spec.fields
    await a.repo.saveRecord(id, { id: 'r1', data: { [code!.id]: 'A01', [mid!.id]: 60, [final!.id]: 60 } })
    await a.repo.saveRecord(id, { id: 'r2', data: { [code!.id]: 'B02', [mid!.id]: 80, [final!.id]: 70 } })

    const edit = await a.generate({ task: 'edit', spec: made.spec, prompt: "Vize yüzde 40, final yüzde 60 olsun. 60'ın altındakileri işaretle ve sınıf ortalamasını ekle." })
    console.log('edit', JSON.stringify(edit))
    if (edit.kind !== 'spec') throw new Error(edit.kind)
    const updated = await a.repo.commitVersion(id, 1, edit.spec, 'text')
    expect(updated.revision).toBe(2)
    await expect(a.repo.commitVersion(id, 1, edit.spec, 'text')).rejects.toThrow()
    const rows = await a.repo.listRecords(id)
    expect(rows).toHaveLength(2)
    console.log('rows', rows.map((r) => evaluateRecord(edit.spec, r.data)).map((e) => [e.values, e.status?.label]))
    expect((await a.repo.listTools())[0]).toMatchObject({ id, recordCount: 2, revision: 2 })

    const b = await signUp('b')
    expect(await b.repo.listTools()).toEqual([])
    expect(await b.repo.getTool(id)).toBeNull()
    await expect(b.repo.saveRecord(id, { id: 'x', data: {} })).rejects.toThrow()
    await b.repo.deleteTool(id).catch(() => {})
    expect(await a.repo.listRecords(id)).toHaveLength(2)

    if (existsSync('test-results/sketch.jpg')) {
      const sketch = await b.generate({ task: 'sketch', mimeType: 'image/jpeg', imageBase64: readFileSync('test-results/sketch.jpg').toString('base64') })
      console.log('sketch', JSON.stringify(sketch))
    }

    // Labels follow the language of the interface
    const english = await b.client.functions.invoke('forge-generate', { body: { task: 'create', lang: 'en', prompt: 'Track my books: title, total pages and pages read. Show the pages left and mark finished books.' } })
    console.log('english', JSON.stringify(english.data))
    expect(english.error).toBeNull()
    expect(english.data.kind).toBe('spec')
    expect(JSON.stringify(english.data.spec)).not.toMatch(/[çğıöşüÇĞİÖŞÜ]/)

    await a.repo.deleteTool(id)
    expect(await a.repo.listTools()).toEqual([])
  })
})
