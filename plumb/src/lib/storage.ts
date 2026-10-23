import type { Survey } from '@/types/survey'

// Projects live in IndexedDB on the device (room for the whole team's
// projects, photos included — localStorage tops out around 5 MB). The app
// keeps everything in memory and writes changes through in the background.
// The cloud copy is handled separately by lib/sync.ts.

const DB_NAME = 'plot'
const DB_VERSION = 1
const SURVEYS = 'surveys'   // one record per project, keyed by id
const KV = 'kv'             // small named values: trash, sync state

// v2: footprint moved to survey level + basement / variable floors.
// Older builds kept everything here; it's read once to move it into IndexedDB.
const LEGACY_KEY = 'plumb_surveys_v2'
const LEGACY_TRASH_KEY = 'plumb_trash_v1'

let dbPromise: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(SURVEYS)) db.createObjectStore(SURVEYS)
      if (!db.objectStoreNames.contains(KV)) db.createObjectStore(KV)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return dbPromise
}

const done = (tx: IDBTransaction) => new Promise<void>((resolve, reject) => {
  tx.oncomplete = () => resolve()
  tx.onerror = tx.onabort = () => reject(tx.error)
})

const result = <T>(req: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  req.onsuccess = () => resolve(req.result)
  req.onerror = () => reject(req.error)
})

export async function kvGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb()
  return result(db.transaction(KV).objectStore(KV).get(key)) as Promise<T | undefined>
}

export async function kvSet(key: string, value: unknown): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(KV, 'readwrite')
  tx.objectStore(KV).put(value, key)
  await done(tx)
}

// guard against partially-shaped records
const isSurvey = (s: Survey | undefined): s is Survey => !!(s && s.openings && s.layout)

function readLegacy<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) as T[] : []
  } catch {
    return []
  }
}

/** Loads every project and the bin. The first run moves old localStorage data across. */
export async function loadAll(): Promise<{ surveys: Survey[]; trash: TrashedSurvey[] }> {
  const db = await openDb()
  const migrated = await kvGet<boolean>('migrated')
  if (!migrated) {
    // The old localStorage copy is left in place as a fallback; it is never read again.
    const surveys = readLegacy<Survey>(LEGACY_KEY).filter(isSurvey)
    const trash = readLegacy<TrashedSurvey>(LEGACY_TRASH_KEY)
    const tx = db.transaction([SURVEYS, KV], 'readwrite')
    for (const s of surveys) tx.objectStore(SURVEYS).put(s, s.id)
    tx.objectStore(KV).put(trash, 'trash')
    tx.objectStore(KV).put(true, 'migrated')
    await done(tx)
  }
  const all = (await result(db.transaction(SURVEYS).objectStore(SURVEYS).getAll()) as Survey[]).filter(isSurvey)
  for (const s of all) written.set(s.id, s)
  const surveys = all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  return { surveys, trash: purgeTrash(await kvGet<TrashedSurvey[]>('trash') ?? []) }
}

// ── Write-through ──
// Updates are immutable, so a project whose object is unchanged since the last
// write is skipped: typing in one project rewrites only that project.
const written = new Map<string, Survey>()
let pendingSurveys: Survey[] | null = null
let pendingTrash: TrashedSurvey[] | null = null
let timer: ReturnType<typeof setTimeout> | undefined

async function flush(): Promise<void> {
  clearTimeout(timer)
  timer = undefined
  const surveys = pendingSurveys, trash = pendingTrash
  pendingSurveys = pendingTrash = null
  if (!surveys && !trash) return
  const db = await openDb()
  const tx = db.transaction([SURVEYS, KV], 'readwrite')
  if (surveys) {
    const ids = new Set(surveys.map(s => s.id))
    for (const id of [...written.keys()]) {
      if (!ids.has(id)) { tx.objectStore(SURVEYS).delete(id); written.delete(id) }
    }
    for (const s of surveys) {
      if (written.get(s.id) !== s) { tx.objectStore(SURVEYS).put(s, s.id); written.set(s.id, s) }
    }
  }
  if (trash) tx.objectStore(KV).put(trash, 'trash')
  await done(tx).catch(err => console.error('Saving projects failed', err))
}

const schedule = () => { timer ??= setTimeout(flush, 250) }

// Don't lose the last keystrokes when the app is closed or backgrounded.
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => { void flush() })
  document.addEventListener('visibilitychange', () => { if (document.hidden) void flush() })
}

export function saveSurveys(surveys: Survey[]): void {
  pendingSurveys = surveys
  schedule()
}

export function saveSurvey(survey: Survey, surveys: Survey[]): Survey[] {
  const idx = surveys.findIndex(s => s.id === survey.id)
  const updated = survey.updatedAt ? survey : { ...survey, updatedAt: new Date().toISOString() }
  if (idx >= 0) {
    const next = [...surveys]
    next[idx] = updated
    saveSurveys(next)
    return next
  }
  const next = [updated, ...surveys]
  saveSurveys(next)
  return next
}

// ── Recently deleted ──
// Deleting a project moves it here; it can be restored for TRASH_DAYS, then
// it is purged the next time the app loads.
export const TRASH_DAYS = 30
export const DAY_MS = 24 * 60 * 60 * 1000

export interface TrashedSurvey {
  survey: Survey
  deletedAt: string
}

/** Whole days left before a trashed project is purged (at least 1 while it's still kept). */
export function trashDaysLeft(t: TrashedSurvey, now = Date.now()): number {
  return Math.max(1, Math.ceil((Date.parse(t.deletedAt) + TRASH_DAYS * DAY_MS - now) / DAY_MS))
}

export function saveTrash(trash: TrashedSurvey[]): void {
  pendingTrash = trash
  schedule()
}

/** Drops anything past TRASH_DAYS from the bin (and saves the purge). */
function purgeTrash(trash: TrashedSurvey[]): TrashedSurvey[] {
  const cutoff = Date.now() - TRASH_DAYS * DAY_MS
  const kept = trash.filter(t => t?.survey?.id && Date.parse(t.deletedAt) > cutoff)
  if (kept.length !== trash.length) saveTrash(kept)
  return kept
}
