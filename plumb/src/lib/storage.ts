import type { Survey } from '@/types/survey'

// v2: footprint moved to survey level + basement / variable floors.
const KEY = 'plumb_surveys_v2'

export function loadSurveys(): Survey[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as Survey[]
    // guard against partially-shaped records
    return parsed.filter(s => s && s.openings && s.layout)
  } catch {
    return []
  }
}

export function saveSurveys(surveys: Survey[]): void {
  localStorage.setItem(KEY, JSON.stringify(surveys))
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
const TRASH_KEY = 'plumb_trash_v1'
export const TRASH_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

export interface TrashedSurvey {
  survey: Survey
  deletedAt: string
}

/** Whole days left before a trashed project is purged (at least 1 while it's still kept). */
export function trashDaysLeft(t: TrashedSurvey, now = Date.now()): number {
  return Math.max(1, Math.ceil((Date.parse(t.deletedAt) + TRASH_DAYS * DAY_MS - now) / DAY_MS))
}

export function saveTrash(trash: TrashedSurvey[]): void {
  localStorage.setItem(TRASH_KEY, JSON.stringify(trash))
}

/** Loads the bin, dropping anything past TRASH_DAYS (and saving the purge). */
export function loadTrash(): TrashedSurvey[] {
  try {
    const raw = localStorage.getItem(TRASH_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as TrashedSurvey[]
    const cutoff = Date.now() - TRASH_DAYS * DAY_MS
    const kept = parsed.filter(t => t?.survey?.id && Date.parse(t.deletedAt) > cutoff)
    if (kept.length !== parsed.length) saveTrash(kept)
    return kept
  } catch {
    return []
  }
}
