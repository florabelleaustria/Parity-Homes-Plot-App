import type { Survey, FloorKey } from '@/types/survey'
import { floorKeysFor, FLOOR_LABEL } from '@/types/survey'

export interface SurveySection { label: string; floor: FloorKey; step: number }

/**
 * Every section a finished survey can be re-opened at, in app order. Step
 * numbers match SurveyPage: F1 opens on its first floor step (Orient, or
 * Outline for flatback), other floors on their plan overview (6), Final
 * Details is 11, CHAP Site Verification 12.
 */
export function surveySections(survey: Survey): SurveySection[] {
  return [
    { label: 'General Info', floor: 'f1', step: 1 },
    ...floorKeysFor(survey).map(k => ({
      label: FLOOR_LABEL[k],
      floor: k,
      step: k === 'f1' ? (survey.layout === 'flatback' ? 3 : 2) : 6,
    })),
    { label: 'CHAP Site Verification', floor: 'f1', step: 12 },
    { label: 'Final Details', floor: 'f1', step: 11 },
  ]
}

/** Finished = "Finish Survey" was pressed (older surveys: every floor marked done). */
export function isFinished(survey: Survey): boolean {
  return !!survey.completedAt || floorKeysFor(survey).every(k => survey.floorLocked?.[k])
}
