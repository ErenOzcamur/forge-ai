// Last confirmed tool definitions, per account, so saved tools still open without a network.
// Records are never cached here.
import { UNREACHABLE, type KeyValue, type Repo, type Tool } from './repo'

// Android can report itself online in airplane mode or on Wi-Fi with no internet, so the failed request counts too.
const isOffline = (error: unknown) => navigator.onLine === false || (error instanceof Error && error.message === UNREACHABLE)

export interface Cache extends KeyValue {
  removeItem(key: string): void
}

const key = (userId: string) => `forge.cache.${userId}`

export const clearCache = (storage: Cache, userId: string) => storage.removeItem(key(userId))

export function withSpecCache(repo: Repo, storage: Cache, userId: string): Repo {
  const read = (): Tool[] => {
    try {
      return JSON.parse(storage.getItem(key(userId)) ?? '[]') as Tool[]
    } catch {
      return [] // A cache: the server stays the source of truth.
    }
  }
  const write = (tools: Tool[]) => {
    try {
      storage.setItem(key(userId), JSON.stringify(tools))
    } catch {
      // Storage full: the list just loaded from the server must still be shown.
    }
  }

  return {
    ...repo,
    async listTools() {
      try {
        const tools = await repo.listTools()
        write(tools)
        return tools
      } catch (error) {
        const cached = read()
        if (!isOffline(error) || !cached.length) throw error
        return cached
      }
    },
    async getTool(id) {
      try {
        return await repo.getTool(id)
      } catch (error) {
        const cached = read().find((t) => t.id === id)
        if (!isOffline(error) || !cached) throw error
        return cached
      }
    },
  }
}
