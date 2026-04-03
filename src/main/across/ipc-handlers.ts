import { ipcMain } from 'electron'
import { v4 as uuidv4 } from 'uuid'
import { getInitPromise, getDatabase } from '../knowledge-base/index'
import { getLogger } from '../util'
import type { ExecutorState } from '../../shared/across/types'

const log = getLogger('across:ipc-handlers')

async function db() {
  await getInitPromise()
  return getDatabase()
}

export function registerAcrossHandlers() {
  ipcMain.handle('across:graphs:list', async () => {
    try {
      const database = await db()
      const rs = await database.execute(
        'SELECT id, name, character_id, extension_id, created_at, updated_at FROM across_graphs ORDER BY updated_at DESC'
      )
      return rs.rows.map((row) => ({
        id: row.id,
        name: row.name,
        characterId: row.character_id,
        extensionId: row.extension_id ?? null,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }))
    } catch (error) {
      log.error('across:graphs:list failed', error)
      throw error
    }
  })

  ipcMain.handle('across:graphs:get', async (_event, id: string) => {
    try {
      const database = await db()
      const rs = await database.execute({ sql: 'SELECT * FROM across_graphs WHERE id = ?', args: [id] })
      const row = rs.rows[0]
      if (!row) return null
      return {
        id: row.id,
        name: row.name,
        characterId: row.character_id,
        extensionId: row.extension_id ?? null,
        graphJson: row.graph_json,
        flowJson: row.flow_json,
      }
    } catch (error) {
      log.error('across:graphs:get failed', error)
      throw error
    }
  })

  ipcMain.handle(
    'across:graphs:save',
    async (
      _event,
      {
        id,
        name,
        characterId,
        extensionId,
        graphJson,
        flowJson,
      }: { id?: string; name: string; characterId: string; extensionId?: string; graphJson: string; flowJson: string }
    ) => {
      try {
        const database = await db()
        const graphId = id || uuidv4()
        await database.execute({
          sql: `INSERT INTO across_graphs (id, name, character_id, extension_id, graph_json, flow_json, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(id) DO UPDATE SET
                  name = excluded.name,
                  character_id = excluded.character_id,
                  extension_id = excluded.extension_id,
                  graph_json = excluded.graph_json,
                  flow_json = excluded.flow_json,
                  updated_at = CURRENT_TIMESTAMP`,
          args: [graphId, name, characterId, extensionId ?? null, graphJson, flowJson],
        })
        return { id: graphId }
      } catch (error) {
        log.error('across:graphs:save failed', error)
        throw error
      }
    }
  )

  ipcMain.handle('across:graphs:delete', async (_event, id: string) => {
    try {
      const database = await db()
      await database.execute({ sql: 'DELETE FROM across_graphs WHERE id = ?', args: [id] })
    } catch (error) {
      log.error('across:graphs:delete failed', error)
      throw error
    }
  })

  // ─── Extensions ──────────────────────────────────────────────────────────────

  ipcMain.handle('across:extensions:list', async () => {
    try {
      const database = await db()
      const rs = await database.execute(
        'SELECT id, name, description, status, created_at, updated_at FROM across_extensions ORDER BY updated_at DESC'
      )
      return rs.rows.map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description,
        status: row.status,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }))
    } catch (error) {
      log.error('across:extensions:list failed', error)
      throw error
    }
  })

  ipcMain.handle('across:extensions:get', async (_event, id: string) => {
    try {
      const database = await db()
      const rs = await database.execute({ sql: 'SELECT * FROM across_extensions WHERE id = ?', args: [id] })
      const row = rs.rows[0]
      if (!row) return null
      return {
        id: row.id,
        name: row.name,
        description: row.description,
        worldGeneratorPrompt: row.world_generator_prompt,
        status: row.status,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }
    } catch (error) {
      log.error('across:extensions:get failed', error)
      throw error
    }
  })

  ipcMain.handle(
    'across:extensions:save',
    async (
      _event,
      {
        id,
        name,
        description = '',
        worldGeneratorPrompt = '',
        status = 'draft',
      }: { id?: string; name: string; description?: string; worldGeneratorPrompt?: string; status?: string }
    ) => {
      try {
        const database = await db()
        const extId = id || uuidv4()
        await database.execute({
          sql: `INSERT INTO across_extensions (id, name, description, world_generator_prompt, status, updated_at)
                VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(id) DO UPDATE SET
                  name = excluded.name,
                  description = excluded.description,
                  world_generator_prompt = excluded.world_generator_prompt,
                  status = excluded.status,
                  updated_at = CURRENT_TIMESTAMP`,
          args: [extId, name, description, worldGeneratorPrompt, status],
        })
        return { id: extId }
      } catch (error) {
        log.error('across:extensions:save failed', error)
        throw error
      }
    }
  )

  ipcMain.handle('across:extensions:delete', async (_event, id: string) => {
    try {
      const database = await db()
      await database.execute({ sql: 'DELETE FROM across_extensions WHERE id = ?', args: [id] })
    } catch (error) {
      log.error('across:extensions:delete failed', error)
      throw error
    }
  })

  // ─── Student Progress ─────────────────────────────────────────────────────────

  ipcMain.handle(
    'across:progress:get',
    async (_event, { studentId, extensionId }: { studentId: string; extensionId: string }) => {
      try {
        const database = await db()
        const rs = await database.execute({
          sql: 'SELECT * FROM across_student_progress WHERE student_id = ? AND extension_id = ?',
          args: [studentId, extensionId],
        })
        const row = rs.rows[0]
        if (!row) return null
        return {
          id: row.id,
          studentId: row.student_id,
          extensionId: row.extension_id,
          currentGraphId: row.current_graph_id,
          executorState: JSON.parse(row.executor_state_json as string),
          worldContext: row.world_context_json ? JSON.parse(row.world_context_json as string) : null,
          totalXp: row.total_xp,
          conceptsLearned: JSON.parse(row.concepts_learned_json as string),
          graphsCompleted: JSON.parse(row.graphs_completed_json as string),
          status: row.status,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        }
      } catch (error) {
        log.error('across:progress:get failed', error)
        throw error
      }
    }
  )

  ipcMain.handle(
    'across:progress:save',
    async (
      _event,
      {
        studentId,
        extensionId,
        currentGraphId,
        executorState,
        worldContext,
        totalXp,
        conceptsLearned,
        graphsCompleted,
        status,
      }: {
        studentId: string
        extensionId: string
        currentGraphId?: string
        executorState: ExecutorState
        worldContext?: Record<string, unknown> | null
        totalXp: number
        conceptsLearned: string[]
        graphsCompleted: string[]
        status: string
      }
    ) => {
      try {
        const database = await db()
        const progressId = uuidv4()
        await database.execute({
          sql: `INSERT INTO across_student_progress
                  (id, student_id, extension_id, current_graph_id, executor_state_json,
                   world_context_json, total_xp, concepts_learned_json, graphs_completed_json, status, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(student_id, extension_id) DO UPDATE SET
                  current_graph_id = excluded.current_graph_id,
                  executor_state_json = excluded.executor_state_json,
                  world_context_json = excluded.world_context_json,
                  total_xp = excluded.total_xp,
                  concepts_learned_json = excluded.concepts_learned_json,
                  graphs_completed_json = excluded.graphs_completed_json,
                  status = excluded.status,
                  updated_at = CURRENT_TIMESTAMP`,
          args: [
            progressId,
            studentId,
            extensionId,
            currentGraphId ?? null,
            JSON.stringify(executorState),
            worldContext ? JSON.stringify(worldContext) : null,
            totalXp,
            JSON.stringify(conceptsLearned),
            JSON.stringify(graphsCompleted),
            status,
          ],
        })
        return { ok: true }
      } catch (error) {
        log.error('across:progress:save failed', error)
        throw error
      }
    }
  )

  ipcMain.handle(
    'across:progress:reset',
    async (_event, { studentId, extensionId }: { studentId: string; extensionId: string }) => {
      try {
        const database = await db()
        await database.execute({
          sql: 'DELETE FROM across_student_progress WHERE student_id = ? AND extension_id = ?',
          args: [studentId, extensionId],
        })
        return { ok: true }
      } catch (error) {
        log.error('across:progress:reset failed', error)
        throw error
      }
    }
  )
}
