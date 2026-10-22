import { uid } from '@/lib/utils'
import type { Opening, OpeningSide, OpeningDims, OpeningDim, Survey, VestibuleData, FloorData, FloorKey, SideOpeningItem, WallSide } from '@/types/survey'
import { ftInToInches, inchesToFtIn, defaultOpeningDims, basementWindowsFor, floorKeysFor, windowSillIn, floorData, sideOpeningsAnswer, sideItemsFor } from '@/types/survey'
import { getShapePoints } from '@/lib/geometry'
import { buildWalls, type WallSeg } from '@/lib/planUtils'

// Single source of truth for the standard front/rear opening presets so the
// store action and the step-4/5 preview thumbnails always draw the same thing.

const toFI = inchesToFtIn
const mkId = () => uid()

export const DEFAULT_VEST_W = 48   // vestibule width along the front wall (in) — wide enough that the entry door clears the side wall
export const DEFAULT_VEST_D = 48   // vestibule depth inward (in)

const GAP = 12
const WIN_SILL = 36                // window sill height off the floor (in)

/** Plan interior width in inches (min 11ft so presets never collapse). */
export function planWidthIn(survey: Survey): number {
  return Math.max(ftInToInches(survey.outline.width), 132)
}

/** Vestibule width in inches as currently stored on F1 (falls back to the default). */
export function vestWidthIn(survey: Survey): number {
  const v = survey.interiorFeatures?.f1?.vestibule
  return v ? ftInToInches(v.width) : DEFAULT_VEST_W
}

function dimsOf(survey: Survey): OpeningDims {
  return survey.openingDims ?? defaultOpeningDims()
}
export { dimsOf as openingDimsOf }

/** A 2nd/3rd floor's front + rear window sizes — each wall follows the 1st
 *  floor until the surveyor enters a different size for that floor. */
export function upperWindowDimsFor(survey: Survey, key: 'f2' | 'f3'): { front: OpeningDim; rear: OpeningDim } {
  const d = dimsOf(survey)
  const u = survey.upperWindowDims?.[key]
  // The width stays the 1st floor's unless this floor typed its own.
  const pick = (own: OpeningDim | undefined, base: OpeningDim, custom?: boolean): OpeningDim =>
    ({ ...(own ?? base), width: custom && own ? own.width : base.width })
  return { front: pick(u?.front, d.frontWindow, u?.customWidth?.front), rear: pick(u?.rear, d.rearWindow, u?.customWidth?.rear) }
}

/** Resize a window to a measured size, keeping its centre where it was. */
function sized(o: Opening, d: OpeningDim): Opening {
  const w = ftInToInches(d.width), sill = windowSillIn(d)
  const centre = ftInToInches(o.offsetFromEdge) + ftInToInches(o.width) / 2
  return { ...o, offsetFromEdge: toFI(Math.max(0, centre - w / 2)), width: toFI(w),
    sillHeight: toFI(sill), headerHeight: toFI(sill + ftInToInches(d.height)) }
}

/**
 * Front wall preset: an entry door centred inside the vestibule (swinging
 * inward) plus two windows spread evenly across the rest of the wall.
 * Doors only on F1.
 */
/**
 * Front entry door width (inches), clamped to the vestibule's footprint.
 * Single source of truth — also used to size the vestibule's interior door
 * symbol so both doors read as the exact same size.
 */
export function frontDoorWidthIn(dims: OpeningDims, vestW: number): number {
  return Math.min(ftInToInches(dims.frontDoor.width), vestW - 12)
}

export function frontOpenings(W: number, side: OpeningSide, includeDoor: boolean, dims: OpeningDims, vestW = DEFAULT_VEST_W): Opening[] {
  const winW  = ftInToInches(dims.frontWindow.width)
  const doorH = ftInToInches(dims.frontDoor.height)
  const winH  = ftInToInches(dims.frontWindow.height)
  // Keep at least a 6in wall stub on each side so the door never jams the corner.
  const doorW = frontDoorWidthIn(dims, vestW)

  // Door centred in the vestibule so it keeps a clean stub of wall in the corner.
  const doorOff = side === 'left'
    ? (vestW - doorW) / 2
    : W - vestW + (vestW - doorW) / 2

  // Two windows spread evenly across the front wall NOT taken by the vestibule.
  const regionStart = side === 'left' ? vestW : 0
  const regionEnd   = side === 'left' ? W : W - vestW
  const span = regionEnd - regionStart
  // Clamp the window width so two windows + three even gaps always fit the
  // available span — keeps them from clustering or overflowing a narrow wall.
  const winWEff = Math.max(18, Math.min(winW, (span - 3 * GAP) / 2))
  const winGap = (span - 2 * winWEff) / 3
  const win1Off = regionStart + winGap
  const win2Off = regionStart + 2 * winGap + winWEff

  const sill = windowSillIn(dims.frontWindow)
  const mkWin = (off: number): Opening => ({
    id: mkId(), wall: 'front', type: 'window',
    offsetFromEdge: toFI(off), width: toFI(winWEff),
    sillHeight: toFI(sill), headerHeight: toFI(sill + winH),
  })
  const win1 = mkWin(win1Off), win2 = mkWin(win2Off)

  if (!includeDoor) return [win1, win2]

  const door: Opening = {
    id: mkId(), wall: 'front', type: 'door',
    offsetFromEdge: toFI(doorOff), width: toFI(doorW),
    sillHeight: toFI(0), headerHeight: toFI(doorH),
    hingeRight: side === 'right', swingOut: false,
  }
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

/** A basement door opening (sill 0; header defaults to 6'8"). */
function bDoorOpening(wall: WallSide, offIn: number, widthIn: number, hingeRight: boolean, headerIn = 80): Opening {
  return {
    id: mkId(), wall, type: 'door',
    offsetFromEdge: toFI(offIn), width: toFI(widthIn),
    sillHeight: toFI(0), headerHeight: toFI(headerIn),
    hingeRight, swingOut: false,
  }
}

/**
 * Basement openings:
 *  · Front — two windows aligned to F1; if there's a front door it replaces the
 *    left/middle window (door swings left), leaving one window on the right.
 *  · Rear — optional two aligned windows; an optional back door (left/right),
 *    placed clear of those windows and clear of the corners.
 * Window size comes from the basement window dims.
 */
function basementOpenings(
  survey: Survey, _dims: OpeningDims, W: number, bFront: Opening[], bRear: Opening[],
): Opening[] {
  const bw = basementWindowsFor(survey)
  const size = (wall: WallSide) => wall === 'front' ? bw.front : bw.rear
  const winW = ftInToInches(bw.front.width)
  const rearW = ftInToInches(bw.rear.width)
  const walls = buildWalls(getShapePoints(survey.layout, survey.mirrored, survey.outline))
  const rearLen = walls.find(w => w.side === 'rear')?.len ?? W
  const centerOf = (o: Opening) => ftInToInches(o.offsetFromEdge) + ftInToInches(o.width) / 2
  const mkWin = (wall: WallSide, center: number, w: number): Opening => ({
    id: mkId(), wall, type: 'window',
    offsetFromEdge: toFI(Math.max(0, center - w / 2)), width: toFI(w),
    sillHeight: toFI(WIN_SILL), headerHeight: toFI(WIN_SILL + ftInToInches(size(wall).height)),
  })

  const out: Opening[] = []

  // FRONT — aligned to the window columns of the floor above (3 evenly-spaced).
  // English basement: a door under the MIDDLE column + one window beside it.
  // Standard basement: two windows under the outer columns.
  const isEnglish = survey.basementType === 'english'
    || (survey.basementType !== 'standard' && !!survey.basementFrontDoor)
  const frontDoorW = ftInToInches(survey.basementFrontDoor ?? { ft: 3, in: 0 })
  const frontDoorH = ftInToInches(survey.basementFrontDoorHeight ?? { ft: 6, in: 8 })
  const frontLen = walls.find(w => w.side === 'front')?.len ?? W
  const upperCenters = evenSpaced(toWindows(bFront), frontLen).map(centerOf).sort((a, b) => a - b)
  const midIdx = Math.floor(upperCenters.length / 2)
  const midCenter = upperCenters[midIdx] ?? W / 2
  // Basement windows line up directly under the 1st floor's two front windows
  // (same centres), not under the evenly re-spaced upper-floor columns.
  const f1WinCenters = bFront.filter(o => o.type === 'window').map(centerOf).sort((a, b) => a - b)
  const f1DoorC = bFront.find(o => o.type === 'door')
  if (isEnglish) {
    out.push(bDoorOpening('front', Math.max(0, midCenter - frontDoorW / 2), frontDoorW, false, frontDoorH))
    // one window beside the door — under the 1st-floor window farthest from the entry
    const doorC = f1DoorC ? centerOf(f1DoorC) : midCenter
    const winC = [...f1WinCenters].sort((a, b) => Math.abs(b - doorC) - Math.abs(a - doorC))[0]
      ?? upperCenters.filter((_, i) => i !== midIdx).pop()
    if (winC !== undefined) out.push(mkWin('front', winC, winW))
  } else {
    // two windows, one under each 1st-floor front window
    const cols = f1WinCenters.length ? f1WinCenters
      : upperCenters.length >= 3 ? upperCenters.filter((_, i) => i !== midIdx) : upperCenters
    for (const c of cols) out.push(mkWin('front', c, winW))
  }

  // REAR — windows aligned to F1 (incl. the indent/step-wall window). A back
  // door takes the 1st-floor opening on its side; every other 1st-floor rear
  // opening keeps a window — so a flatback / p-wall reads door + 2 windows, lined up.
  const rearWallWins = bRear.filter(o => o.wall === 'rear')
  const indentWins   = bRear.filter(o => o.wall !== 'rear')   // step-wall (indent) windows
  const rearCenters = rearWallWins.map(centerOf).sort((a, b) => a - b)
  // Never wider than the 1st-floor opening above it, so a tight wall can't overlap.
  const widthAt = (c: number) => Math.min(rearW, ...rearWallWins.filter(o => centerOf(o) === c).map(o => ftInToInches(o.width)))
  const rd = survey.basementRearDoor
  if (rd) {
    const dW = ftInToInches(rd.width)
    const dH = ftInToInches(rd.height ?? { ft: 6, in: 8 })
    if (rearCenters.length >= 2) {
      const doorC = rd.side === 'left' ? rearCenters[0] : rearCenters[rearCenters.length - 1]
      out.push(rd.side === 'left'
        ? bDoorOpening('rear', Math.max(6, doorC - dW / 2), dW, false, dH)                   // back-left
        : bDoorOpening('rear', Math.min(rearLen - dW - 6, doorC - dW / 2), dW, true, dH))    // back-right swings the other way
      for (const c of rearCenters) if (c !== doorC) out.push(mkWin('rear', c, widthAt(c)))
    } else if (rearCenters.length === 1) {
      // Only one rear-wall window position — keep it, put the door clear on the chosen side.
      const c = rearCenters[0]
      const off = rd.side === 'left' ? 6 : Math.max(0, rearLen - dW - 6)
      out.push(bDoorOpening('rear', off, dW, rd.side === 'right', dH))
      out.push(mkWin('rear', c, widthAt(c)))
    } else {
      const off = rd.side === 'left' ? 6 : Math.max(0, rearLen - dW - 6)         // corner margin, no overlap
      out.push(bDoorOpening('rear', off, dW, rd.side === 'right', dH))
    }
  } else {
    for (const c of rearCenters) out.push(mkWin('rear', c, widthAt(c)))
  }
  // The indent (step) wall mirrors F1's indent window when rear windows are kept.
  for (const iw of indentWins) out.push(mkWin(iw.wall, centerOf(iw), rearW))
  return out
}

/**
 * Convert door openings to windows at the same position. Upper floors and the
 * basement get a window wherever the first floor has a door, so openings line
 * up vertically in elevation. Fresh ids so floors never share identities.
 */
function toWindows(openings: Opening[]): Opening[] {
  return openings.map(o => o.type === 'door'
    ? { ...o, id: mkId(), type: 'window' as const, sillHeight: toFI(WIN_SILL) }
    : { ...o, id: mkId() })
}

/**
 * Re-space a wall's windows so the bare-wall gaps between them (and out to each
 * corner) are equal. Upper floors use this so the row of windows reads as evenly
 * spaced instead of inheriting the ground floor's door position near a corner.
 */
function evenSpaced(windows: Opening[], wallLen: number): Opening[] {
  const n = windows.length
  if (!n) return windows
  const sorted = [...windows].sort((a, b) => ftInToInches(a.offsetFromEdge) - ftInToInches(b.offsetFromEdge))
  const widths = sorted.map(o => Math.min(ftInToInches(o.width), wallLen))
  const gap = (wallLen - widths.reduce((a, b) => a + b, 0)) / (n + 1)
  if (gap <= 0) return sorted   // too tight to redistribute — leave as drawn
  let pos = gap
  return sorted.map((o, i) => {
    const placed = { ...o, offsetFromEdge: toFI(pos) }
    pos += widths[i] + gap
    return placed
  })
}

/**
 * Upper-floor windows (F2/F3): the F1 front/rear openings carried up as
 * windows, re-spaced to equal gaps (the step-wall window keeps its spacing).
 * Side openings aren't carried up — each floor places its own.
 */
function upperFloorOpenings(
  f1Front: Opening[], f1Rear: Opening[], walls: WallSeg[],
  win: { front: OpeningDim; rear: OpeningDim },
): Opening[] {
  const frontLen = walls.find(w => w.side === 'front')?.len
  const rearLen  = walls.filter(w => w.side === 'rear').sort((a, b) => b.len - a.len)[0]?.len

  // Every window on a wall takes this floor's measured size (incl. the one over
  // the 1st-floor door), then the row is re-spaced evenly.
  const frontWins = toWindows(f1Front).map(o => sized(o, win.front))
  const front = frontLen ? evenSpaced(frontWins, frontLen) : frontWins
  const rearWins = toWindows(f1Rear).map(o => sized(o, win.rear))
  const rearMain = rearWins.filter(o => o.wall === 'rear')
  const rearStep = rearWins.filter(o => o.wall !== 'rear')   // indent (step-wall) window — leave it
  const rear = rearLen ? [...evenSpaced(rearMain, rearLen), ...rearStep] : rearWins

  return [...front, ...rear]
}

/**
 * Openings for every floor, derived so they align in elevation:
 *  · F1        — doors + windows as drawn.
 *  · F2 / F3   — every F1 opening as a window, but the front/rear walls re-spaced
 *               to equal gaps (no door, so the row reads evenly distributed).
 *  · Basement  — only the front openings, as windows.
 */
export function buildAllFloorOpenings(survey: Survey, dims: OpeningDims): Record<FloorKey, Opening[]> {
  const W = planWidthIn(survey)
  const vestW = vestWidthIn(survey)
  const frontSide = survey.frontOpeningSide
  const rearSide = (survey.rearOpeningConfig as OpeningSide) ?? 'left'
  const geom = { layout: survey.layout, mirrored: survey.mirrored, outline: survey.outline }
  const walls = buildWalls(getShapePoints(survey.layout, survey.mirrored, survey.outline))
  // Front/rear openings are only generated once their respective step has been
  // reached — so neither wall shows a guessed opening before the surveyor
  // actually chooses a side. Older surveys that already have openings keep them.
  const frontSet = survey.frontDoorSet ?? (survey.openings?.f1 ?? []).some(o => o.wall === 'front')
  const rearSet  = survey.rearDoorSet  ?? (survey.openings?.f1 ?? []).some(o => o.wall === 'rear')
  const f1Front = frontSet ? frontOpenings(W, frontSide, true, dims, vestW) : []
  const f1Rear  = rearSet ? rearOpenings(geom, rearSide, true, dims) : []
  // Side openings are only what the surveyor tapped onto each floor's side
  // walls — none are drawn by default, and none carry up between floors.
  const sideOf = (key: FloorKey) => {
    if (!sideOpeningsAnswer(survey, key)) return []
    const fd = floorData(survey, key)
    return sideItemOpenings(fd, sideItemsFor(survey, key))
  }
  const f1Side  = sideOf('f1')
  // Basement only mirrors the two front windows (never the front door position);
  // optionally two rear windows aligned to the F1 rear openings.
  // Basement front mirrors F1's front layout — an English basement keeps the
  // door + the windows beside it; a Standard basement keeps just the windows.
  const bFront  = f1Front
  // Rear windows mirror F1's rear openings as windows (both the rear window AND
  // the rear-door position, so a back door still leaves a window beside it) plus
  // the indent (step-wall) window.
  const bRear   = survey.basementRearWindows ? toWindows(f1Rear) : []
  const basementOps = basementOpenings(survey, dims, W, bFront, bRear)

  const result: Record<FloorKey, Opening[]> = { basement: [], f1: [], f2: [], f3: [] }
  for (const key of floorKeysFor(survey)) {
    if (key === 'f1')            result[key] = [...f1Front, ...f1Rear, ...f1Side]
    else if (key === 'basement') result[key] = basementOps
    else if (key === 'f2')       result[key] = [...upperFloorOpenings(f1Front, f1Rear, walls, upperWindowDimsFor(survey, 'f2')), ...sideOf('f2')]
    else if (survey.thirdFloorFootprint === 'flat') {
      // Flat 3rd floor: a plain full-width rectangle. The front windows carry up,
      // and the rear gets the same windows aligned directly opposite the front.
      const win = upperWindowDimsFor(survey, 'f3')
      const flatFront = evenSpaced(toWindows(f1Front).map(o => sized(o, win.front)), W)
      const flatRear  = flatFront.map(o => sized({ ...o, id: mkId(), wall: 'rear' as const }, win.rear))
      result[key] = [...flatFront, ...flatRear, ...sideOf('f3')]
    }
    else result[key] = [...upperFloorOpenings(f1Front, f1Rear, walls, upperWindowDimsFor(survey, 'f3')), ...sideOf('f3')]
  }
  return result
}

/**
 * Every side wall a surveyor can put a side opening on: the bump-out's side
 * walls (vertical step walls — on a p-wall the wing's side wall and the neck
 * wall) and the full left / right walls. The surveyor just taps the one that
 * has the opening.
 */
export function sideOpeningWalls(fd: Pick<FloorData, 'layout' | 'mirrored' | 'outline'>): WallSeg[] {
  return buildWalls(getShapePoints(fd.layout, fd.mirrored, fd.outline))
    .filter(w => (w.side.startsWith('step') && Math.abs(w.ux) < 0.05) || w.side === 'left' || w.side === 'right')
}

/** Side walls rear-most first (p-wall: the wing's side wall, then the neck wall). */
const byRear = (walls: WallSeg[]) => [...walls].sort((a, b) => Math.min(a.y1, a.y2) - Math.min(b.y1, b.y2))

/** "Rear wing side wall" / "Neck side wall" on a p-wall, "Left / Right side wall" when open. */
export function sideWallNames(walls: WallSeg[]): Map<string, string> {
  const steps = byRear(walls.filter(w => w.side.startsWith('step')))
  const names = new Map(steps.map((w, i) => [w.side,
    steps.length === 1 ? 'Bump-out side wall' : i === 0 ? 'Rear wing side wall' : i === 1 ? 'Neck side wall' : `Side wall ${i + 1}`]))
  if (walls.some(w => w.side === 'left'))  names.set('left', 'Left side wall')
  if (walls.some(w => w.side === 'right')) names.set('right', 'Right side wall')
  return names
}

/** W1, W2… / D1… numbered rear-most wall first, in order along each wall. */
export function sideOpeningTags(items: SideOpeningItem[], walls: WallSeg[]): Map<string, string> {
  const n = { window: 0, door: 0 }
  const tags = new Map<string, string>()
  for (const w of byRear(walls))
    for (const it of items.filter(i => i.wall === w.side))
      tags.set(it.id, it.type === 'door' ? `D${++n.door}` : `W${++n.window}`)
  return tags
}

/** Where a side wall's first gap is measured from — the end the wall starts at. */
export const sideWallStartCorner = (w: WallSeg) => (w.y1 < w.y2 ? 'rear corner' : 'front corner')

/** Start offset (in) of each side opening along its wall: previous end + its gap. */
export function sideItemOffsets(items: SideOpeningItem[]): Map<string, number> {
  const end = new Map<string, number>()
  const offs = new Map<string, number>()
  for (const it of items) {
    const start = (end.get(it.wall) ?? 0) + Math.max(ftInToInches(it.gap), 0)
    offs.set(it.id, start)
    end.set(it.wall, start + ftInToInches(it.width))
  }
  return offs
}

/** The tapped side openings as plan openings (doors: sill 0, head = height). */
function sideItemOpenings(fd: Pick<FloorData, 'layout' | 'mirrored' | 'outline'>, items: SideOpeningItem[]): Opening[] {
  const walls = new Set(sideOpeningWalls(fd).map(w => w.side))
  const offs = sideItemOffsets(items)
  return items.filter(it => walls.has(it.wall)).map(it => {
    const sill = it.type === 'door' ? 0 : WIN_SILL
    return {
      id: it.id, wall: it.wall, type: it.type,
      offsetFromEdge: toFI(offs.get(it.id) ?? 0), width: it.width,
      sillHeight: toFI(sill), headerHeight: toFI(sill + ftInToInches(it.height)),
    }
  })
}

/** The horizontal indent (step) wall in the rear half of a p-/l-wall plan, if any. */
function rearIndentWall(walls: WallSeg[], H: number): WallSeg | undefined {
  return walls
    .filter(w => w.side.startsWith('step') && Math.abs(w.uy) < 0.05)   // horizontal step
    .filter(w => (w.y1 + w.y2) / 2 < H * 0.6)                           // toward the rear
    .sort((a, b) => b.len - a.len)[0]
}

/**
 * Rear wall preset: a door on the chosen side with one window beside it (two
 * on a flatback or p-wall), plus — for p-/l-wall plans — windows on the indented (step)
 * wall (one on an l-wall, two on a p-wall). No vestibule.
 * Doors only on F1.
 */
export function rearOpenings(fd: Pick<FloorData, 'layout' | 'mirrored' | 'outline'>, side: OpeningSide, includeDoor: boolean, dims: OpeningDims): Opening[] {
  const shape = getShapePoints(fd.layout, fd.mirrored, fd.outline)
  const walls = buildWalls(shape)
  const rearWall = walls.filter(w => w.side === 'rear').sort((a, b) => b.len - a.len)[0]
  if (!rearWall) return []

  const doorW = ftInToInches(dims.rearDoor.width)
  const winW  = ftInToInches(dims.rearWindow.width)
  const winH  = ftInToInches(dims.rearWindow.height)
  const winSill = windowSillIn(dims.rearWindow)
  const doorH = ftInToInches(dims.rearDoor.height)
  const L = rearWall.len
  const margin = 8

  const out: Opening[] = []

  // Window(s) on the rear wall beside the door: one on an l-wall, two on a
  // flatback or p-wall — unless a narrow p-wall wing can't fit the door and
  // two 18" windows, then one.
  const fitsTwo = L >= margin * 2 + doorW + 18 * 2 + GAP * 3
  const nWin = fd.layout === 'l-wall' || !fitsTwo ? 1 : 2
  const ww = nWin === 2
    ? Math.min(winW, Math.max(18, (L - margin * 2 - doorW - GAP * 3) / 2))
    : Math.min(winW, Math.max(L * 0.3, 24))
  const dw = Math.min(doorW, L - nWin * ww - margin * 2 - (nWin === 2 ? GAP * 3 : 0))

  // Spread the window(s) evenly over the wall beside the door (not flush to the far edge).
  const doorOff = side === 'left' ? margin : L - margin - dw
  const remainStart = side === 'left' ? doorOff + dw + GAP : margin
  const remainEnd = side === 'left' ? L - margin : doorOff - GAP
  const g = (remainEnd - remainStart - nWin * ww) / (nWin + 1)
  for (let k = 0; k < nWin; k++) {
    out.push({
      id: mkId(), wall: 'rear', type: 'window',
      offsetFromEdge: toFI(remainStart + g + k * (ww + g)), width: toFI(ww),
      sillHeight: toFI(winSill), headerHeight: toFI(winSill + winH),
    })
  }

  if (includeDoor) {
    out.push({
      id: mkId(), wall: 'rear', type: 'door',
      offsetFromEdge: toFI(doorOff), width: toFI(dw),
      sillHeight: toFI(0), headerHeight: toFI(doorH),
      hingeRight: side === 'right', swingOut: false,
    })
  }

  // Windows on the indented step wall: one centred on an l-wall; two evenly
  // spaced on a p-wall (the wall where the building steps out to full width).
  const indent = rearIndentWall(walls, shape.height)
  if (indent) {
    const count = fd.layout === 'p-wall' ? 2 : 1
    const iw = Math.min(winW, count === 1 ? indent.len * 0.6 : (indent.len - 3 * GAP) / 2)
    if (iw >= 18) {
      const g = (indent.len - count * iw) / (count + 1)
      for (let k = 0; k < count; k++) {
        out.push({
          id: mkId(), wall: indent.side, type: 'window',
          offsetFromEdge: toFI(g + k * (iw + g)), width: toFI(iw),
          sillHeight: toFI(winSill), headerHeight: toFI(winSill + winH),
        })
      }
    }
  }

  return out
}
