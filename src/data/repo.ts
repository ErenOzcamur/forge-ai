// Storage contract. LocalRepo (this device) and the Supabase repo both satisfy it.
import { checkEdit, parseSpec, type AppSpec } from '../core/spec'
import type { RecordData, Row } from '../core/engine'
import { t } from '../core/i18n'

export const UNREACHABLE = t('Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.', 'The server could not be reached. Check your internet connection.')

export type Source = 'text' | 'sketch' | 'manual' | 'restore'

export interface Tool {
  id: string
  spec: AppSpec
  revision: number
  updatedAt: string
  recordCount: number
}

export interface Version {
  revision: number
  spec: AppSpec
  source: Source
  createdAt: string
}

export interface Repo {
  listTools(): Promise<Tool[]>
  getTool(id: string): Promise<Tool | null>
  /** Idempotent on `id`: a retry returns the tool already created. */
  createTool(id: string, spec: AppSpec, source: Source): Promise<Tool>
  /** Fails with ConflictError when `expectedRevision` is no longer the active one. */
  commitVersion(toolId: string, expectedRevision: number, spec: AppSpec, source: Source): Promise<Tool>
  listVersions(toolId: string): Promise<Version[]>
  listRecords(toolId: string): Promise<Row[]>
  /** Upsert keyed by the client-generated row id. */
  saveRecord(toolId: string, row: Row): Promise<void>
  deleteRecord(toolId: string, rowId: string): Promise<void>
  deleteTool(toolId: string): Promise<void>
}

export class ConflictError extends Error {
  constructor() {
    super(t('Bu araç başka bir yerde değişti. Yenileyip tekrar dene.', 'This tool was changed somewhere else. Reload and try again.'))
  }
}

export function assertSpec(spec: AppSpec, previous?: AppSpec): AppSpec {
  const parsed = parseSpec(spec)
  if (!parsed.ok) throw new Error(parsed.errors.join(', '))
  const errors = previous ? checkEdit(previous, parsed.spec) : []
  if (errors.length) throw new Error(errors.join(', '))
  return parsed.spec
}

interface Stored {
  versions: Version[]
  records: Record<string, RecordData>
  updatedAt: string
}
type Db = Record<string, Stored>

export interface KeyValue {
  getItem(key: string): string | null
  /** May return a promise that resolves once the value is safely stored. */
  setItem(key: string, value: string): unknown
}

const KEY = 'forge.local.v1'

/** Keeps everything in the device's storage. Used when no server is configured. */
export function createLocalRepo(storage: KeyValue): Repo {
  const read = (): Db => {
    const text = storage.getItem(KEY)
    if (!text) return {}
    try {
      return JSON.parse(text) as Db
    } catch {
      // Refuse to continue: writing now would replace the damaged data with nothing.
      throw new Error(t('Cihazdaki kayıt dosyası okunamadı', 'The saved data on this device could not be read'))
    }
  }
  // getItem must already see the new value when setItem returns; the await is only for durability.
  const write = async (db: Db) => {
    await storage.setItem(KEY, JSON.stringify(db))
  }
  const now = () => new Date().toISOString()

  const toTool = (id: string, stored: Stored): Tool => {
    const active = stored.versions.at(-1)!
    return { id, spec: active.spec, revision: active.revision, updatedAt: stored.updatedAt, recordCount: Object.keys(stored.records).length }
  }
  const must = (db: Db, id: string): Stored => {
    const stored = db[id]
    if (!stored) throw new Error(t('Araç bulunamadı', 'Tool not found'))
    return stored
  }
  const update = async (id: string, change: (stored: Stored) => Partial<Stored>): Promise<Stored> => {
    const db = read()
    const stored = must(db, id)
    const next = { ...stored, ...change(stored), updatedAt: now() }
    await write({ ...db, [id]: next })
    return next
  }

  return {
    async listTools() {
      return Object.entries(read())
        .map(([id, stored]) => toTool(id, stored))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    },
    async getTool(id) {
      const stored = read()[id]
      return stored ? toTool(id, stored) : null
    },
    async createTool(id, spec, source) {
      const db = read()
      if (db[id]) return toTool(id, db[id])
      const stored = { versions: [{ revision: 1, spec: assertSpec(spec), source, createdAt: now() }], records: {}, updatedAt: now() }
      await write({ ...db, [id]: stored })
      return toTool(id, stored)
    },
    async commitVersion(toolId, expectedRevision, spec, source) {
      const stored = await update(toolId, ({ versions }) => {
        const active = versions.at(-1)!
        if (active.revision !== expectedRevision) throw new ConflictError()
        const next = { revision: active.revision + 1, spec: assertSpec(spec, active.spec), source, createdAt: now() }
        return { versions: [...versions, next] }
      })
      return toTool(toolId, stored)
    },
    async listVersions(toolId) {
      return [...must(read(), toolId).versions].reverse()
    },
    async listRecords(toolId) {
      return Object.entries(must(read(), toolId).records).map(([id, data]) => ({ id, data }))
    },
    async saveRecord(toolId, row) {
      await update(toolId, ({ records }) => ({ records: { ...records, [row.id]: row.data } }))
    },
    async deleteRecord(toolId, rowId) {
      await update(toolId, ({ records }) => ({ records: Object.fromEntries(Object.entries(records).filter(([id]) => id !== rowId)) }))
    },
    async deleteTool(toolId) {
      const db = read()
      await write(Object.fromEntries(Object.entries(db).filter(([id]) => id !== toolId)))
    },
  }
}
