// Repo on Supabase. RLS scopes every query to the signed-in user; see supabase/migrations.
import type { SupabaseClient } from '@supabase/supabase-js'
import { parseSpec, type AppSpec } from '../core/spec'
import type { RecordData, Row } from '../core/engine'
import { assertSpec, ConflictError, UNREACHABLE, type Repo, type Source, type Tool, type Version } from './repo'
import { t } from '../core/i18n'

// PostgREST caps a response (1000 rows by default), so long lists are read in pages.
const PAGE = 500
const TOOL_COLUMNS = 'id, active_revision, updated_at, active:app_versions!apps_active_fk(spec), records!records_app_fk(count)'

interface DbError {
  code?: string
  message?: string
}

export function toRepoError(error: DbError): Error {
  const code = error.code ?? ''
  const message = error.message ?? ''
  if (code === 'PT409') return new ConflictError()
  const text =
    code === 'P0002' || code === '23503' ? t('Araç bulunamadı', 'Tool not found')
    : code === '42501' || code.startsWith('PGRST3') ? t('Oturumun doğrulanamadı. Yeniden giriş yap.', 'Your session could not be verified. Sign in again.')
    : code === '23514' ? t('Veri sunucu sınırlarını aşıyor veya geçersiz', 'The data exceeds the server limits or is not valid')
    : /fetch|network|load failed/i.test(message) ? UNREACHABLE
    : `${t('Sunucu hatası', 'Server error')}${code ? ` (${code})` : ''}. ${t('Tekrar dene.', 'Try again.')}`
  return new Error(text, { cause: error })
}

function unwrap<T>({ data, error }: { data: T; error: DbError | null }): T {
  if (error) throw toRepoError(error)
  return data
}

async function readAll<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: DbError | null }>): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const batch = unwrap(await page(rows.length, rows.length + PAGE - 1)) as T[]
    rows.push(...batch)
    if (batch.length < PAGE) return rows
  }
}

function readSpec(input: unknown): AppSpec {
  const parsed = parseSpec(input)
  if (!parsed.ok) throw new Error(t('Sunucudaki araç tanımı geçersiz', 'The tool definition on the server is not valid'), { cause: parsed.errors })
  return parsed.spec
}

interface ToolRow {
  id: string
  active_revision: number
  updated_at: string
  active: { spec: unknown } | null
  records: { count: number }[]
}

export function toTool(row: ToolRow): Tool {
  return {
    id: row.id,
    spec: readSpec(row.active?.spec),
    revision: row.active_revision,
    updatedAt: row.updated_at,
    recordCount: row.records[0]?.count ?? 0,
  }
}

export function createSupabaseRepo(client: SupabaseClient): Repo {
  const getTool = async (id: string): Promise<Tool | null> => {
    const row = unwrap(await client.from('apps').select(TOOL_COLUMNS).eq('id', id).maybeSingle())
    return row ? toTool(row as unknown as ToolRow) : null
  }
  const mustGet = async (id: string): Promise<Tool> => {
    const tool = await getTool(id)
    if (!tool) throw new Error(t('Araç bulunamadı', 'Tool not found'))
    return tool
  }

  return {
    async listTools() {
      const rows = await readAll<ToolRow>((from, to) =>
        client.from('apps').select(TOOL_COLUMNS).order('updated_at', { ascending: false }).order('id').range(from, to),
      )
      return rows.map(toTool)
    },
    getTool,
    async createTool(id: string, spec: AppSpec, source: Source) {
      unwrap(await client.rpc('create_app', { p_app_id: id, p_spec: assertSpec(spec), p_source: source }))
      return mustGet(id)
    },
    async commitVersion(toolId, expectedRevision, spec, source) {
      const current = await mustGet(toolId)
      if (current.revision !== expectedRevision) throw new ConflictError()
      // The database checks the revision again under a row lock.
      unwrap(
        await client.rpc('commit_version', {
          p_app_id: toolId,
          p_expected_revision: expectedRevision,
          p_spec: assertSpec(spec, current.spec),
          p_source: source,
        }),
      )
      return mustGet(toolId)
    },
    async listVersions(toolId) {
      const rows = await readAll<{ revision: number; spec: unknown; source: Source; created_at: string }>((from, to) =>
        client.from('app_versions').select('revision, spec, source, created_at').eq('app_id', toolId)
          .order('revision', { ascending: false }).range(from, to),
      )
      return rows.map((v): Version => ({ revision: v.revision, spec: readSpec(v.spec), source: v.source, createdAt: v.created_at }))
    },
    async listRecords(toolId) {
      const rows = await readAll<{ id: string; data: RecordData }>((from, to) =>
        client.from('records').select('id, data').eq('app_id', toolId).order('created_at').order('id').range(from, to),
      )
      return rows.map((r): Row => ({ id: r.id, data: r.data }))
    },
    async saveRecord(toolId, row) {
      unwrap(await client.from('records').upsert({ app_id: toolId, id: row.id, data: row.data }, { onConflict: 'app_id,id' }))
    },
    async deleteRecord(toolId, rowId) {
      unwrap(await client.from('records').delete().eq('app_id', toolId).eq('id', rowId))
    },
    async deleteTool(toolId) {
      unwrap(await client.from('apps').delete().eq('id', toolId))
    },
  }
}
