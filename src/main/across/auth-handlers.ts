import crypto from 'node:crypto'
import { ipcMain } from 'electron'
import { v4 as uuidv4 } from 'uuid'
import { getInitPromise, getDatabase } from '../knowledge-base/index'
import { store } from '../store-node'
import { getLogger } from '../util'

const log = getLogger('across:auth-handlers')

async function db() {
  await getInitPromise()
  return getDatabase()
}

// ─── Crypto helpers (scrypt — NIST-approved KDF) ─────────────────────────────

function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex')
    crypto.scrypt(password, salt, 64, (err, derived) => {
      if (err) reject(err)
      else resolve(`${salt}:${derived.toString('hex')}`)
    })
  })
}

function verifyPassword(password: string, stored: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const [salt, hash] = stored.split(':')
    if (!salt || !hash) return resolve(false)
    crypto.scrypt(password, salt, 64, (err, derived) => {
      if (err) reject(err)
      else resolve(derived.toString('hex') === hash)
    })
  })
}

// ─── Session ──────────────────────────────────────────────────────────────────

let currentUserId: string | null = null

export interface UserRecord {
  id: string
  username: string
  displayName: string
  createdAt: string
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

export function registerAuthHandlers() {
  ipcMain.handle('auth:register', async (_event, args: { username: string; password: string; displayName?: string }) => {
    try {
      const { username, password, displayName = '' } = args
      if (!username?.trim() || !password) throw new Error('Username and password are required')

      const database = await db()

      const existing = await database.execute({
        sql: 'SELECT id FROM users WHERE username = ?',
        args: [username.trim().toLowerCase()],
      })
      if (existing.rows.length > 0) throw new Error('Username already taken')

      const id = uuidv4()
      const passwordHash = await hashPassword(password)

      await database.execute({
        sql: 'INSERT INTO users (id, username, password_hash, display_name) VALUES (?, ?, ?, ?)',
        args: [id, username.trim().toLowerCase(), passwordHash, displayName.trim() || username.trim()],
      })

      currentUserId = id
      store.set('acrossCurrentUserId', id)
      log.info(`[Auth] Registered user: ${username}`)
      return { id, username: username.trim().toLowerCase(), displayName: displayName.trim() || username.trim() } as UserRecord
    } catch (error) {
      log.error('[Auth] register failed', error)
      throw error
    }
  })

  ipcMain.handle('auth:login', async (_event, args: { username: string; password: string }) => {
    try {
      const { username, password } = args
      if (!username?.trim() || !password) throw new Error('Username and password are required')

      const database = await db()
      const rs = await database.execute({
        sql: 'SELECT id, username, password_hash, display_name, created_at FROM users WHERE username = ?',
        args: [username.trim().toLowerCase()],
      })

      const row = rs.rows[0]
      if (!row) throw new Error('Invalid username or password')

      const valid = await verifyPassword(password, row.password_hash as string)
      if (!valid) throw new Error('Invalid username or password')

      currentUserId = row.id as string
      store.set('acrossCurrentUserId', currentUserId)
      log.info(`[Auth] User logged in: ${username}`)
      return {
        id: row.id,
        username: row.username,
        displayName: row.display_name,
        createdAt: row.created_at,
      } as UserRecord
    } catch (error) {
      log.error('[Auth] login failed', error)
      throw error
    }
  })

  ipcMain.handle('auth:logout', async () => {
    currentUserId = null
    store.set('acrossCurrentUserId', null)
    log.info('[Auth] User logged out')
    return { ok: true }
  })

  ipcMain.handle('auth:current', async () => {
    // Restore from persisted store if the in-memory session was lost (app restart)
    if (!currentUserId) {
      const stored = store.get('acrossCurrentUserId', null)
      if (stored) currentUserId = stored
    }
    if (!currentUserId) return null
    try {
      const database = await db()
      const rs = await database.execute({
        sql: 'SELECT id, username, display_name, created_at FROM users WHERE id = ?',
        args: [currentUserId],
      })
      const row = rs.rows[0]
      if (!row) {
        currentUserId = null
        return null
      }
      return {
        id: row.id,
        username: row.username,
        displayName: row.display_name,
        createdAt: row.created_at,
      } as UserRecord
    } catch (error) {
      log.error('[Auth] current failed', error)
      return null
    }
  })
}
