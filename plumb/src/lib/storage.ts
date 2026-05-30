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

export function deleteSurvey(id: string, surveys: Survey[]): Survey[] {
  const next = surveys.filter(s => s.id !== id)
  saveSurveys(next)
  return next
}
