import { createClient } from '@supabase/supabase-js'
import { create } from 'zustand'
import type { Survey } from '@/types/survey'
import { useSurveyStore } from '@/store/useSurveyStore'
import { kvGet, kvSet, saveSurveys, saveTrash, TRASH_DAYS, DAY_MS } from '@/lib/storage'
import type { TrashedSurvey } from '@/lib/storage'

// Team sync: every device sees every project. The device copy (IndexedDB) is
// what the app works on, so it keeps working offline; this module pushes local
// changes to Supabase and pulls everyone else's, whenever there's a connection.
//
// One cloud row per project: { id, data, updated_at, deleted_at }.
//   live      deleted_at null
//   in bin    deleted_at = when it was deleted
//   purged    deleted_at older than TRASH_DAYS ("delete forever" sets 1970)
// updated_at is the time of the project's latest change (edit, delete or
// purge) and works as its version. Each device remembers the version it last
// agreed with the cloud, so it can tell who changed what since: only one side
// changed → that side wins; both changed → the later change wins, except that
// a project with data is never lost to a "delete forever".
//
// Photos are uploaded once each to the 'photos' bucket under a hash of their
// content, and the row's JSON carries "plot-photo:<hash>" in their place.

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_KEY
const supabase = url && key
  ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
  : null

export type SyncStatus = 'off' | 'syncing' | 'synced' | 'offline' | 'error'
export const useSyncStatus = create<{ status: SyncStatus }>(() => ({ status: supabase ? 'syncing' : 'off' }))
const setStatus = (status: SyncStatus) => useSyncStatus.setState({ status })

type Kind = 'live' | 'trash' | 'purged'
interface Row { id: string; updated_at: string; deleted_at: string | null }
interface FullRow extends Row { data: unknown }
interface Local { kind: Kind; rev: string; survey?: Survey }
interface SyncState {
  synced: Record<string, string>   // id → version last agreed with the cloud
  purged: Record<string, string>   // id → when it was deleted forever on this device
}

const PURGED_AT = '1970-01-01T00:00:00.000Z'
const PHOTO_REF = 'plot-photo:'
const iso = (t: string) => new Date(t).toISOString()
const rowKind = (r: Row): Kind => r.deleted_at == null ? 'live'
  : Date.parse(r.deleted_at) < Date.now() - TRASH_DAYS * DAY_MS ? 'purged' : 'trash'

let state: SyncState = { synced: {}, purged: {} }
let uploaded = new Set<string>()
let applying = false   // set while writing pulled changes, so they aren't pushed back

function localIndex(): Map<string, Local> {
  const { surveys, trash } = useSurveyStore.getState()
  const m = new Map<string, Local>()
  for (const [id, at] of Object.entries(state.purged)) m.set(id, { kind: 'purged', rev: at })
  for (const t of trash) m.set(t.survey.id, { kind: 'trash', rev: iso(t.deletedAt), survey: t.survey })
  for (const s of surveys) m.set(s.id, { kind: 'live', rev: iso(s.updatedAt), survey: s })
  return m
}

// ── Photos ──
const hashOf = new Map<string, string>()   // data URL → hash
const photoOf = new Map<string, string>()  // hash → data URL
const isDataUrl = (s: string) => s.startsWith('data:') && s.length > 200

function mapStrings(v: unknown, fn: (s: string) => string): unknown {
  if (typeof v === 'string') return fn(v)
  if (Array.isArray(v)) return v.map(x => mapStrings(x, fn))
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, mapStrings(x, fn)]))
  return v
}

function stringsIn(v: unknown, test: (s: string) => boolean, out = new Set<string>()): Set<string> {
  mapStrings(v, s => { if (test(s)) out.add(s); return s })
  return out
}

// cyrb53. Plain JS on purpose: crypto.subtle is missing over plain http
// (phones testing against the dev server on the LAN).
function cyrb53(str: string, seed: number): string {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0')
}

function hashPhoto(dataUrl: string): string {
  const known = hashOf.get(dataUrl)
  if (known) return known
  // Two seeds + the length: ~106 bits, plenty for a team's photos.
  const hash = cyrb53(dataUrl, 1) + cyrb53(dataUrl, 2) + dataUrl.length.toString(16)
  hashOf.set(dataUrl, hash)
  photoOf.set(hash, dataUrl)
  return hash
}

async function toCloud(survey: Survey): Promise<unknown> {
  for (const dataUrl of stringsIn(survey, isDataUrl)) {
    const hash = hashPhoto(dataUrl)
    if (uploaded.has(hash)) continue
    const blob = await (await fetch(dataUrl)).blob()
    const { error } = await supabase!.storage.from('photos').upload(hash, blob, { contentType: blob.type, upsert: false })
    if (error && !/exists|duplicate/i.test(error.message)) throw error
    uploaded.add(hash)
  }
  return mapStrings(survey, s => isDataUrl(s) ? PHOTO_REF + hashOf.get(s) : s)
}

const readDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const r = new FileReader()
  r.onload = () => resolve(r.result as string)
  r.onerror = () => reject(r.error)
  r.readAsDataURL(blob)
})

async function fromCloud(data: unknown): Promise<Survey> {
  const refs = stringsIn(data, s => s.startsWith(PHOTO_REF))
  if ([...refs].some(r => !photoOf.has(r.slice(PHOTO_REF.length)))) {
    // Most photos of an updated project are already on this device.
    const { surveys, trash } = useSurveyStore.getState()
    for (const s of stringsIn([surveys, trash], isDataUrl)) hashPhoto(s)
  }
  for (const ref of refs) {
    const hash = ref.slice(PHOTO_REF.length)
    if (photoOf.has(hash)) continue
    const { data: blob, error } = await supabase!.storage.from('photos').download(hash)
    if (error) throw error
    const dataUrl = await readDataUrl(blob)
    photoOf.set(hash, dataUrl)
    hashOf.set(dataUrl, hash)
    uploaded.add(hash)
  }
  return mapStrings(data, s => s.startsWith(PHOTO_REF) ? photoOf.get(s.slice(PHOTO_REF.length))! : s) as Survey
}

// ── One sync pass ──
interface Change { id: string; kind: Kind; rev: string; expect?: string; survey?: Survey; deletedAt?: string }

async function pass(): Promise<void> {
  const { data: rows, error } = await supabase!.from('surveys').select('id,updated_at,deleted_at')
  if (error) throw error
  const cloud = new Map((rows as Row[]).map(r => [r.id, r]))
  const local = localIndex()
  const pull: Row[] = []
  const push: [string, Local][] = []

  for (const id of new Set([...local.keys(), ...cloud.keys()])) {
    const l = local.get(id), r = cloud.get(id)
    const L = l?.rev, C = r && iso(r.updated_at), B = state.synced[id]
    if (L === C) { if (C) state.synced[id] = C; continue }
    if (!r) { if (l!.kind !== 'purged') push.push([id, l!]); continue }
    const cloudKind = rowKind(r)
    if (!l) { if (cloudKind !== 'purged') pull.push(r); else state.synced[id] = C!; continue }
    const takeCloud = C === B ? false
      : L === B ? true
      : l.kind === 'live' && cloudKind === 'purged' ? false
      : cloudKind === 'live' && l.kind === 'purged' ? true
      : Date.parse(C!) > Date.parse(L!)
    if (takeCloud) pull.push(r)
    else push.push([id, l])
  }

  if (pull.length || push.length) setStatus('syncing')

  // Pull: fetch the projects that changed elsewhere, then apply them in one go.
  const changes: Change[] = []
  const purgedRows = pull.filter(r => rowKind(r) === 'purged')
  for (const r of purgedRows) changes.push({ id: r.id, kind: 'purged', rev: iso(r.updated_at), expect: local.get(r.id)?.rev })
  const wanted = pull.filter(r => rowKind(r) !== 'purged').map(r => r.id)
  for (let i = 0; i < wanted.length; i += 20) {
    const { data, error } = await supabase!.from('surveys').select('id,data,updated_at,deleted_at').in('id', wanted.slice(i, i + 20))
    if (error) throw error
    for (const r of data as FullRow[]) {
      try {
        changes.push({
          id: r.id, kind: rowKind(r), rev: iso(r.updated_at), expect: local.get(r.id)?.rev,
          survey: await fromCloud(r.data), deletedAt: r.deleted_at ? iso(r.deleted_at) : undefined,
        })
      } catch (err) {
        console.warn('Skipping project until its photos can be downloaded', r.id, err)
      }
    }
  }
  if (changes.length) apply(changes)

  // Push: upload this device's changes.
  for (let i = 0; i < push.length; i += 10) {
    const batch = push.slice(i, i + 10)
    const out = await Promise.all(batch.map(async ([id, l]) => l.kind === 'purged'
      ? { id, data: { purged: true }, updated_at: l.rev, deleted_at: PURGED_AT }
      : { id, data: await toCloud(l.survey!), updated_at: l.rev, deleted_at: l.kind === 'trash' ? l.rev : null }))
    const { error } = await supabase!.from('surveys').upsert(out, { onConflict: 'id' })
    if (error) throw error
    for (const [id, l] of batch) state.synced[id] = l.rev
  }

  await kvSet('sync', state)
  await kvSet('uploadedPhotos', [...uploaded])
}

/** Writes pulled projects into the app, skipping any edited here while they downloaded. */
function apply(changes: Change[]) {
  const st = useSurveyStore.getState()
  const now = localIndex()
  let surveys = st.surveys
  let trash: TrashedSurvey[] = st.trash
  for (const c of changes) {
    if (now.get(c.id)?.rev !== c.expect) continue
    const at = surveys.findIndex(s => s.id === c.id)
    trash = trash.filter(t => t.survey.id !== c.id)
    delete state.purged[c.id]
    if (c.kind === 'live') {
      // Replace in place so the list doesn't jump around.
      surveys = at >= 0 ? surveys.map((s, i) => i === at ? c.survey! : s) : [c.survey!, ...surveys]
    } else {
      surveys = surveys.filter(s => s.id !== c.id)
      if (c.kind === 'trash') trash = [{ survey: c.survey!, deletedAt: c.deletedAt! }, ...trash]
      else state.purged[c.id] = c.rev
    }
    state.synced[c.id] = c.rev
  }
  const gone = st.activeSurveyId && !surveys.some(s => s.id === st.activeSurveyId)
  applying = true
  saveSurveys(surveys)
  saveTrash(trash)
  useSurveyStore.setState(gone
    ? { surveys, trash, activeSurveyId: null, page: 'dashboard' }
    : { surveys, trash })
  applying = false
}

// ── Scheduling ──
let running = false
let again = false
let timer: ReturnType<typeof setTimeout> | undefined

export async function syncNow(): Promise<void> {
  if (!supabase) return
  if (running) { again = true; return }
  if (!navigator.onLine) { setStatus('offline'); return }
  running = true
  try {
    do { again = false; await pass() } while (again)
    setStatus('synced')
  } catch (err) {
    console.warn('Sync failed', err)
    setStatus(navigator.onLine ? 'error' : 'offline')
  } finally {
    running = false
  }
}

function scheduleSync(delay: number) {
  clearTimeout(timer)
  timer = setTimeout(() => { void syncNow() }, delay)
}

/** Starts syncing once the device's projects are loaded. */
export async function startSync(): Promise<void> {
  if (!supabase) return
  state = { synced: {}, purged: {}, ...await kvGet<SyncState>('sync') }
  uploaded = new Set(await kvGet<string[]>('uploadedPhotos') ?? [])

  useSurveyStore.subscribe((st, prev) => {
    if (applying || !st.hydrated || (st.surveys === prev.surveys && st.trash === prev.trash)) return
    const alive = new Set([...st.surveys.map(s => s.id), ...st.trash.map(t => t.survey.id)])
    // Gone from the bin without coming back to the list = deleted forever.
    const at = new Date().toISOString()
    for (const t of prev.trash) if (!alive.has(t.survey.id)) state.purged[t.survey.id] = at
    for (const id of alive) delete state.purged[id]
    scheduleSync(3000)   // after a pause in typing
  })

  supabase.channel('surveys')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'surveys' }, () => scheduleSync(800))
    .subscribe()
  window.addEventListener('online', () => scheduleSync(0))
  window.addEventListener('offline', () => setStatus('offline'))
  document.addEventListener('visibilitychange', () => { if (!document.hidden) scheduleSync(0) })
  setInterval(() => { if (!document.hidden) scheduleSync(0) }, 60_000)
  await syncNow()
}
