import { describe, expect, test } from 'vitest'
import { withSpecCache } from '../src/data/offline'
import { UNREACHABLE, type Repo, type Tool } from '../src/data/repo'

const tool = { id: 't', spec: { title: 'Notlar' } } as unknown as Tool
const storage = () => {
  const map = new Map<string, string>()
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) }
}
const serverOf = (answers: (Tool[] | Error)[]) => ({
  listTools: async () => {
    const next = answers.shift()!
    if (next instanceof Error) throw next
    return next
  },
}) as unknown as Repo

describe('saved tools without a network', () => {
  test('an unreachable server falls back to the last list, even if the phone says it is online', async () => {
    const repo = withSpecCache(serverOf([[tool], new Error(UNREACHABLE)]), storage(), 'u')
    await repo.listTools()
    expect(await repo.listTools()).toEqual([tool])
  })
  test('any other server error is still shown', async () => {
    const repo = withSpecCache(serverOf([[tool], new Error('Oturumun doğrulanamadı.')]), storage(), 'u')
    await repo.listTools()
    await expect(repo.listTools()).rejects.toThrow('doğrulanamadı')
  })
})
