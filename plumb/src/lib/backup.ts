import type { Survey } from '@/types/survey'
import { SURVEY_VERSION } from '@/types/survey'

// Recovery files: a plain JSON copy of one or more surveys (photos included,
// they're already data URLs). Kept outside the browser so a cleared cache,
// a lost phone, or an accidental delete can be undone with "Restore".

interface BackupFile {
  app: 'plot'
  version: number
  exportedAt: string
  surveys: Survey[]
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)

export function downloadBackup(surveys: Survey[], name?: string): void {
  const file: BackupFile = { app: 'plot', version: SURVEY_VERSION, exportedAt: new Date().toISOString(), surveys }
  const blob = new Blob([JSON.stringify(file)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const day = new Date().toISOString().slice(0, 10)
  const a = document.createElement('a')
  a.href = url
  a.download = `parity-survey-backup-${slug(name || 'all-projects') || 'survey'}-${day}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

const isSurvey = (s: unknown): s is Survey =>
  !!s && typeof s === 'object' && typeof (s as Survey).id === 'string'
  && !!(s as Survey).layout && !!(s as Survey).openings

/** Reads a backup file (or a bare survey / survey array). Throws if nothing usable is inside. */
export function parseBackup(text: string): Survey[] {
  const data: unknown = JSON.parse(text)
  const list: unknown[] = Array.isArray(data) ? data
    : data && typeof data === 'object' && Array.isArray((data as BackupFile).surveys) ? (data as BackupFile).surveys
    : [data]
  const surveys = list.filter(isSurvey)
  if (!surveys.length) throw new Error('No surveys found in this file')
  return surveys
}
