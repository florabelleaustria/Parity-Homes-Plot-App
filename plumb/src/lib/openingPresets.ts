import type { Opening, OpeningSide, Survey, VestibuleData } from '@/types/survey'
import { ftInToInches, inchesToFtIn } from '@/types/survey'

// Single source of truth for the standard front/rear opening presets so the
// store action and the step-4/5 preview thumbnails always draw the same thing.

const toFI = inchesToFtIn
const mkId = () => crypto.randomUUID()

export const DEFAULT_VEST_W = 36   // vestibule width along the front wall (in)
export const DEFAULT_VEST_D = 48   // vestibule depth inward (in)

const DOOR_W = 30, WIN_W = 30, GAP = 12, MARGIN = 14
const REAR_DOOR_W = 36

/** Plan interior width in inches (min 11ft so presets never collapse). */
export function planWidthIn(survey: Survey): number {
  return Math.max(ftInToInches(survey.outline.width), 132)
}

/**
 * Front wall preset: an entry door centred inside the vestibule (swinging
 * inward) plus two windows on the far half of the wall. Doors only on F1.
 */
export function frontOpenings(W: number, side: OpeningSide, includeDoor: boolean): Opening[] {
  const doorOff = side === 'left'
    ? (DEFAULT_VEST_W - DOOR_W) / 2                     // 3in from the left party wall
    : W - DEFAULT_VEST_W + (DEFAULT_VEST_W - DOOR_W) / 2 // mirror on the right

  let win1Off: number, win2Off: number
  if (side === 'left') {
    win1Off = W - MARGIN - WIN_W - GAP - WIN_W
    win2Off = W - MARGIN - WIN_W
  } else {
    win1Off = MARGIN
    win2Off = MARGIN + WIN_W + GAP
  }

  const win1: Opening = { id: mkId(), wall: 'front', type: 'window', offsetFromEdge: toFI(win1Off), width: toFI(WIN_W), sillHeight: toFI(36), headerHeight: toFI(84) }
  const win2: Opening = { id: mkId(), wall: 'front', type: 'window', offsetFromEdge: toFI(win2Off), width: toFI(WIN_W), sillHeight: toFI(36), headerHeight: toFI(84) }

  if (!includeDoor) return [win1, win2]

  const door: Opening = { id: mkId(), wall: 'front', type: 'door', offsetFromEdge: toFI(doorOff), width: toFI(DOOR_W), sillHeight: toFI(0), headerHeight: toFI(84), hingeRight: side === 'right', swingOut: false }
  return [door, win1, win2]
}

/** Default vestibule on the door corner; keeps user-set dimensions if present. */
export function frontVestibule(side: OpeningSide, prev?: VestibuleData): VestibuleData {
  return {
    side,
    width: prev?.width ?? toFI(DEFAULT_VEST_W),
    depth: prev?.depth ?? toFI(DEFAULT_VEST_D),
  }
}

/** Rear wall preset: a door on one side, a single window on the other. */
export function rearOpenings(W: number, side: OpeningSide, includeDoor: boolean): Opening[] {
  let doorOff: number, winOff: number
  if (side === 'left') {
    doorOff = MARGIN - 2
    winOff = W - MARGIN - WIN_W
  } else {
    winOff = MARGIN
    doorOff = W - (MARGIN - 2) - REAR_DOOR_W
  }

  const win: Opening = { id: mkId(), wall: 'rear', type: 'window', offsetFromEdge: toFI(winOff), width: toFI(WIN_W), sillHeight: toFI(36), headerHeight: toFI(84) }

  if (!includeDoor) return [win]

  const door: Opening = { id: mkId(), wall: 'rear', type: 'door', offsetFromEdge: toFI(doorOff), width: toFI(REAR_DOOR_W), sillHeight: toFI(0), headerHeight: toFI(84), hingeRight: side === 'right', swingOut: true }
  return [door, win]
}
