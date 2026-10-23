import { uid } from '@/lib/utils'
import { create } from 'zustand'
import type {
  Survey, FloorKey, FloorData, Opening, OutlineDimensions, Layout, OpeningSide,
  ChimneyData, VestibuleData, StaircaseData, PartitionData, FloorInteriorFeatures, StepNote, FtIn,
  OpeningDims, SideOpeningItem, BasementRearDoor, BasementWindowDim, TransomFlags, ThirdFloorFootprint,
  TransomKey, OpeningDim, BasementType, HeightMode,
} from '@/types/survey'
import { createSurvey, sideItemsFor, basementWindowsFor, ftInToInches, floorData, floorKeysFor, emptyInteriorFeatures, defaultOpeningDims, defaultBasementWindow, defaultTransomDim } from '@/types/survey'
import { loadAll, saveSurvey, saveSurveys, saveTrash } from '@/lib/storage'
import type { TrashedSurvey } from '@/lib/storage'
import { resolveLWallOutline } from '@/lib/geometry'
import { buildAllFloorOpenings, frontVestibule, openingDimsOf, upperWindowDimsFor } from '@/lib/openingPresets'

// ── Opening regeneration (shared by the door-side and dimension actions) ──
// Rebuild every floor's openings from the current front/rear sides + dims so
// they stay aligned in elevation (F1 doors → F2/F3 windows, basement front-only).
function regenAll(survey: Survey, dims: OpeningDims): Survey {
  return { ...survey, openings: keepOpeningIds(survey, buildAllFloorOpenings(survey, dims)) }
}

/**
 * Rebuilt openings take the ids of the openings they replace (same wall, same
 * place in order along it), so gap measurements — keyed by opening ids —
 * survive a rebuild. Tapped side openings keep their own ids.
 */
function keepOpeningIds(survey: Survey, next: Record<FloorKey, Opening[]>): Record<FloorKey, Opening[]> {
  const sideIds = new Set((Object.keys(next) as FloorKey[]).flatMap(k => sideItemsFor(survey, k).map(it => it.id)))
  const along = (list: Opening[], wall: string) => list
    .filter(o => o.wall === wall)
    .sort((a, b) => ftInToInches(a.offsetFromEdge) - ftInToInches(b.offsetFromEdge))
  const out = { ...next }
  for (const key of Object.keys(next) as FloorKey[]) {
    const prev = survey.openings?.[key] ?? []
    const ids = new Map<Opening, string>()
    for (const wall of new Set(next[key].map(o => o.wall))) {
      const old = along(prev, wall).filter(o => !sideIds.has(o.id))
      along(next[key], wall).filter(o => !sideIds.has(o.id)).forEach((o, i) => { if (old[i]) ids.set(o, old[i].id) })
    }
    out[key] = next[key].map(o => ids.has(o) ? { ...o, id: ids.get(o)! } : o)
  }
  return out
}

function regenFront(survey: Survey, side: OpeningSide, dims: OpeningDims): Survey {
  // Auto-place a default vestibule on the front-door corner (F1 only); side
  // follows the door, keep existing dimensions if the user already set them.
  const f1Feat = survey.interiorFeatures?.f1 ?? emptyInteriorFeatures()
  const withSide: Survey = {
    ...survey,
    frontOpeningSide: side,
    frontDoorSet: true,
    // No Yes/No question any more — the front door's transom is always measured.
    transoms: { ...survey.transoms, frontDoor: true },
    transomDims: { ...survey.transomDims, frontDoor: survey.transomDims?.frontDoor ?? defaultTransomDim() },
    interiorFeatures: {
      ...survey.interiorFeatures,
      f1: { ...f1Feat, vestibule: frontVestibule(side, f1Feat.vestibule) },
    },
  }
  return regenAll(withSide, dims)
}

function regenRear(survey: Survey, side: OpeningSide, dims: OpeningDims): Survey {
  // Reaching the rear-door step is what unlocks rear-wall openings (see
  // buildAllFloorOpenings) — the front-door step never shows them.
  return regenAll({ ...survey, rearOpeningConfig: side, rearDoorSet: true }, dims)
}

interface SurveyStore {
  /** False until the saved projects have been read from the device. */
  hydrated: boolean
  hydrate: () => Promise<void>
  surveys: Survey[]
  /** Recently deleted projects, kept for TRASH_DAYS. */
  trash: TrashedSurvey[]
  activeSurveyId: string | null
  activeFloor: FloorKey
  activeStep: number
  page: 'landing' | 'dashboard' | 'survey' | 'complete'
  /** Open the summary and immediately show the print (PDF) dialog. */
  pendingPrint: boolean
  exportPdf: (id: string) => void
  clearPendingPrint: () => void
  /** Which half of CHAP Site Verification is showing (screen state, not saved). */
  chapElevation: 'front' | 'rear'
  setChapElevation: (e: 'front' | 'rear') => void

  goLanding: () => void
  goDashboard: () => void
  goHome: () => void
  newSurvey: () => void
  openSurvey: (id: string) => void
  editSurveyAt: (id: string, floor: FloorKey, step: number) => void
  viewSurvey: (id: string) => void
  renameSurvey: (id: string, address: string) => void
  /** Move projects to Recently deleted. False if the device had no room to keep them. */
  removeSurvey: (id: string) => boolean
  removeSurveys: (ids: string[]) => boolean
  restoreFromTrash: (ids: string[]) => boolean
  deleteForever: (ids: string[]) => void
  restoreSurveys: (list: Survey[]) => { added: number; skipped: number }
  setStep: (step: number) => void
  setFloor: (floor: FloorKey) => void
  nextStep: () => void
  prevStep: () => void
  completeSurvey: () => void

  setAddress: (address: string) => void
  setSurveyorName: (name: string) => void
  setTransom: (patch: Partial<TransomFlags>) => void
  setTransomDim: (key: TransomKey, dim: OpeningDim) => void
  setBasementType: (type: BasementType | undefined) => void
  setThirdFloorFootprint: (footprint: ThirdFloorFootprint) => void
  setThirdFloorRoofDeck: (has: boolean) => void
  setLayout: (layout: Layout) => void
  setMirrored: (mirrored: boolean) => void
  setOutline: (outline: Partial<OutlineDimensions>) => void
  setFrontOpeningSide: (side: OpeningSide) => void
  setFrontDoorSide: (side: OpeningSide) => void
  setRearDoorSide: (side: OpeningSide) => void
  setRearWallStable: (stable: boolean) => void
  toggleRebuildWall: (side: string) => void
  setSideOpenings: (keep: boolean) => void
  /** Replace the tapped side openings (in order along each wall). */
  setSideOpeningItems: (items: SideOpeningItem[]) => void
  /** Which full side walls are open (not party walls) for side openings. */
  setBasementRearWindows: (keep: boolean) => void
  setBasementFrontDoor: (width: FtIn | undefined) => void
  setBasementFrontDoorHeight: (height: FtIn) => void
  setBasementRearDoor: (door: BasementRearDoor | undefined) => void
  setBasementWindow: (patch: Partial<BasementWindowDim>) => void
  setBasementRearWindow: (patch: Partial<BasementWindowDim>) => void
  /** Basement window width: follow the 1st floor (same) or type it. */
  setBasementSameWidth: (wall: 'front' | 'rear', same: boolean) => void
  /** 2nd / 3rd floor window width: follow the 1st floor (same) or type it. */
  setUpperSameWidth: (floor: 'f2' | 'f3', wall: 'front' | 'rear', same: boolean) => void
  setOpeningDim: (kind: keyof OpeningDims, field: 'width' | 'height' | 'sill', value: FtIn) => void
  setUpperWindowDim: (floor: 'f2' | 'f3', wall: 'front' | 'rear', field: 'width' | 'height' | 'sill', value: FtIn) => void
  setVestibuleDim: (field: 'width' | 'depth', value: FtIn) => void
  setRearOpeningConfig: (config: string) => void
  setFloorCount: (count: 2 | 3) => void
  setHasBasement: (has: boolean) => void

  addOpening: (opening: Omit<Opening, 'id'>) => void
  updateOpening: (id: string, patch: Partial<Omit<Opening, 'id'>>) => void
  removeOpening: (id: string) => void
  copyOpeningsFromFloor: (sourceFloor: FloorKey) => void
  setGapAnnotation: (segmentKey: string, val: FtIn) => void

  // interior features (per active floor)
  addChimney: (c: Omit<ChimneyData, 'id'>) => void
  updateChimney: (id: string, patch: Partial<Omit<ChimneyData, 'id'>>) => void
  removeChimney: (id: string) => void
  setVestibule: (v: VestibuleData | undefined) => void
  setNoChimneys:   (val: boolean) => void
  setNoStaircases: (val: boolean) => void
  addStaircase:    (s: Omit<StaircaseData, 'id'>) => void
  updateStaircase: (id: string, patch: Partial<Omit<StaircaseData, 'id'>>) => void
  removeStaircase: (id: string) => void
  setNoPartitions: (val: boolean) => void
  addPartition:    (p: Omit<PartitionData, 'id'>) => void
  updatePartition: (id: string, patch: Partial<Omit<PartitionData, 'id'>>) => void
  removePartition: (id: string) => void
  setNotes: (notes: string) => void
  setFloorLocked: (floor: FloorKey, locked: boolean) => void
  setStepNote: (key: string, patch: Partial<StepNote>) => void
  setCeilingHeight: (floor: FloorKey, v: FtIn) => void
  setHeightMode: (floor: FloorKey, mode: HeightMode) => void
  setHeightNote: (floor: FloorKey, text: string) => void
  setFloorPhotos: (floor: FloorKey, photos: string[]) => void
  setExteriorPhoto: (view: 'facade' | 'rear' | 'side', dataUrl: string | undefined) => void
  setWallPhotos: (wall: 'front' | 'rear', photos: string[]) => void
  setAttachments: (photos: string[]) => void
  addAttachment: (dataUrl: string) => void
  removeAttachment: (index: number) => void
  setFinalComments: (text: string) => void
  setChapAnswer: (key: string, value: string | undefined) => void

  activeSurvey: () => Survey | undefined
  activeFloorData: () => FloorData | undefined
}

export const useSurveyStore = create<SurveyStore>((set, get) => {
  const mutate = (fn: (s: Survey) => Survey) => {
    const st = get()
    const survey = st.surveys.find(sv => sv.id === st.activeSurveyId)
    if (!survey) return
    const updated = { ...fn(survey), updatedAt: new Date().toISOString() }
    set({ surveys: saveSurvey(updated, st.surveys) })
  }

  // Opening a survey rebuilds its openings from its current settings, so a
  // change to how openings are generated reaches every step (and the PDF), not
  // just the step that rebuilt them. Ids carry over; the modified date stays.
  const refreshed = (id: string): Survey[] => {
    const { surveys } = get()
    const s = surveys.find(sv => sv.id === id)
    return s ? saveSurvey(regenAll(s, openingDimsOf(s)), surveys) : surveys
  }

  const mutateOpenings = (fn: (list: Opening[]) => Opening[]) => {
    const floor = get().activeFloor
    mutate(s => ({ ...s, openings: { ...s.openings, [floor]: fn(s.openings[floor] ?? []) } }))
  }

  const mutateInterior = (fn: (f: FloorInteriorFeatures) => FloorInteriorFeatures) => {
    const floor = get().activeFloor
    mutate(s => ({
      ...s,
      interiorFeatures: {
        ...s.interiorFeatures,
        [floor]: fn(s.interiorFeatures?.[floor] ?? emptyInteriorFeatures()),
      },
    }))
  }

  return {
    hydrated: false,
    hydrate: async () => {
      const { surveys, trash } = await loadAll()
      set({
        hydrated: true,
        trash,
        surveys: surveys.map(s => ({
          ...s,
          interiorFeatures: Object.fromEntries(
            Object.entries(s.interiorFeatures ?? {}).map(([k, f]) => [k, {
              ...(f as object),
              // Drop chimneys stored in old wall-based format (they had no xPct/yPct)
              chimneys: ((f as { chimneys?: unknown[] }).chimneys ?? [])
                .filter((c: unknown) => typeof (c as { xPct?: number }).xPct === 'number'),
            }])
          ) as typeof s.interiorFeatures,
        })),
      })
    },
    surveys: [],
    trash: [],
    activeSurveyId: null,
    activeFloor: 'f1',
    activeStep: 1,
    page: 'landing',

    goLanding:   () => set({ page: 'landing',   activeSurveyId: null, activeFloor: 'f1', activeStep: 1 }),
    goDashboard: () => set({ page: 'dashboard', activeSurveyId: null, activeFloor: 'f1', activeStep: 1 }),
    // "Save & Exit" returns to the project list (dashboard)
    goHome:      () => set({ page: 'dashboard', activeSurveyId: null, activeFloor: 'f1', activeStep: 1 }),
    completeSurvey: () => {
      mutate(s => ({ ...s, completedAt: s.completedAt ?? new Date().toISOString() }))
      set({ page: 'complete' })
    },
    pendingPrint: false,
    exportPdf: (id) => set({ surveys: refreshed(id), activeSurveyId: id, page: 'complete', pendingPrint: true }),
    clearPendingPrint: () => set({ pendingPrint: false }),
    chapElevation: 'front',
    setChapElevation: (chapElevation) => set({ chapElevation }),

    newSurvey: () => {
      const survey = createSurvey()
      const surveys = saveSurvey(survey, get().surveys)
      set({ surveys, activeSurveyId: survey.id, activeFloor: 'f1', activeStep: 1, page: 'survey' })
    },

    openSurvey: (id) => set({ surveys: refreshed(id), activeSurveyId: id, activeFloor: 'f1', activeStep: 1, page: 'survey' }),
    editSurveyAt: (id, floor, step) => set({ surveys: refreshed(id), activeSurveyId: id, activeFloor: floor, activeStep: step, page: 'survey' }),
    viewSurvey: (id) => set({ surveys: refreshed(id), activeSurveyId: id, page: 'complete' }),
    renameSurvey: (id, address) => {
      const st = get()
      const survey = st.surveys.find(sv => sv.id === id)
      if (!survey) return
      set({ surveys: saveSurvey({ ...survey, address, updatedAt: new Date().toISOString() }, st.surveys) })
    },

    removeSurvey: (id) => {
      if (!get().removeSurveys([id])) return false
      set({ page: get().activeSurveyId ? 'survey' : 'dashboard' })
      return true
    },

    // Restore from a backup file. A survey still present unchanged is skipped;
    // one that has changed since the backup comes back as a separate
    // "(restored)" copy, so a restore never overwrites newer work.
    restoreSurveys: (list) => {
      let surveys = get().surveys
      let added = 0, skipped = 0
      for (const s of list) {
        const existing = surveys.find(e => e.id === s.id)
        if (existing && JSON.stringify(existing) === JSON.stringify(s)) { skipped++; continue }
        const copy = existing
          ? { ...s, id: uid(), address: `${s.address || 'Untitled property'} (restored)` }
          : s
        surveys = saveSurvey(copy, surveys)
        added++
      }
      set({ surveys })
      return { added, skipped }
    },

    // Deleting moves projects to the bin.
    removeSurveys: (ids) => {
      const st = get()
      const drop = new Set(ids)
      const deletedAt = new Date().toISOString()
      const surveys = st.surveys.filter(s => !drop.has(s.id))
      const trash = [...st.surveys.filter(s => drop.has(s.id)).map(survey => ({ survey, deletedAt })), ...st.trash]
      saveSurveys(surveys)
      saveTrash(trash)
      const activeSurveyId = st.activeSurveyId && drop.has(st.activeSurveyId) ? null : st.activeSurveyId
      set({ surveys, trash, activeSurveyId })
      return true
    },

    // A restored project keeps its id unless a backup restore has since
    // brought the same project back — then it returns as a separate copy.
    restoreFromTrash: (ids) => {
      const st = get()
      const pick = new Set(ids)
      const trash = st.trash.filter(t => !pick.has(t.survey.id))
      let surveys = st.surveys
      for (const { survey } of st.trash.filter(t => pick.has(t.survey.id))) {
        const s = surveys.some(e => e.id === survey.id) ? { ...survey, id: uid() } : survey
        surveys = [s, ...surveys]
      }
      saveTrash(trash)
      saveSurveys(surveys)
      set({ surveys, trash })
      return true
    },

    deleteForever: (ids) => {
      const drop = new Set(ids)
      const trash = get().trash.filter(t => !drop.has(t.survey.id))
      saveTrash(trash)
      set({ trash })
    },

    setStep: (step) => set({ activeStep: step }),
    // Non-F1 floors open on a plan overview (step 6) before the Chimney step (7).
    // (Step 6 is Side Openings on F1, the floor-plan intro on upper floors.)
    setFloor: (floor) => set({ activeFloor: floor, activeStep: floor === 'f1' ? 1 : 6 }),
    nextStep: () => set(s => ({ activeStep: Math.min(s.activeStep + 1, 10) })),
    prevStep: () => set(s => ({ activeStep: Math.max(s.activeStep - 1, 1) })),

    setAddress: (address) => mutate(s => ({ ...s, address })),
    setSurveyorName: (name) => mutate(s => ({ ...s, surveyorName: name })),
    setTransom: (patch) => mutate(s => ({ ...s, transoms: { ...s.transoms, ...patch } })),
    setTransomDim: (key, dim) => mutate(s => ({ ...s, transomDims: { ...s.transomDims, [key]: dim } })),
    setBasementType: (type) => mutate(s => {
      // English = a front door + window; Standard = two front windows (no door).
      const basementFrontDoor = type === 'english' ? (s.basementFrontDoor ?? { ft: 3, in: 0 })
        : type === 'standard' ? undefined : s.basementFrontDoor
      const next: Survey = { ...s, basementType: type, hasBasement: !!type, basementFrontDoor }
      return regenAll(next, openingDimsOf(next))
    }),
    setThirdFloorFootprint: (footprint) =>
      mutate(s => regenAll({ ...s, thirdFloorFootprint: footprint }, openingDimsOf(s))),
    setThirdFloorRoofDeck: (has) => mutate(s => ({ ...s, thirdFloorRoofDeck: has })),
    setLayout: (layout) => mutate(s => ({ ...s, layout, mirrored: layout === 'flatback' ? false : s.mirrored })),
    setMirrored: (mirrored) => mutate(s => ({ ...s, mirrored })),
    setOutline: (patch) => mutate(s => {
      const outline = { ...s.outline, ...patch }
      // L-wall: fill in whichever edge follows from the two just measured.
      return { ...s, outline: s.layout === 'l-wall' ? resolveLWallOutline(outline, Object.keys(patch)[0]) : outline }
    }),
    setFrontOpeningSide: (side) => mutate(s => ({ ...s, frontOpeningSide: side })),

    setFrontDoorSide: (side) => mutate(s => regenFront(s, side, openingDimsOf(s))),

    setRearDoorSide: (side) => mutate(s => regenRear(s, side, openingDimsOf(s))),
    setRearWallStable: (stable) => mutate(s => ({ ...s, rearWallStable: stable })),
    toggleRebuildWall: (side) => mutate(s => {
      const cur = s.rebuildWalls ?? []
      return { ...s, rebuildWalls: cur.includes(side) ? cur.filter(w => w !== side) : [...cur, side] }
    }),

    // Side openings are per floor (the 1st floor keeps its original fields).
    // Keeping them starts an empty tap-to-place list — nothing is drawn until
    // the surveyor places it.
    setSideOpenings: (keep) => {
      const floor = get().activeFloor
      mutate(s => regenAll(floor === 'f1'
        ? { ...s, sideOpenings: keep }
        : { ...s, floorSideOpenings: { ...s.floorSideOpenings, [floor]: keep } }, openingDimsOf(s)))
    },

    setSideOpeningItems: (items) => {
      const floor = get().activeFloor
      mutate(s => regenAll(floor === 'f1'
        ? { ...s, sideOpeningItems: items }
        : { ...s, floorSideOpeningItems: { ...s.floorSideOpeningItems, [floor]: items } }, openingDimsOf(s)))
    },

    setBasementRearWindows: (keep) => mutate(s => regenAll({ ...s, basementRearWindows: keep }, openingDimsOf(s))),
    setBasementFrontDoor: (width) => mutate(s => regenAll({ ...s, basementFrontDoor: width }, openingDimsOf(s))),
    setBasementFrontDoorHeight: (height) => mutate(s => regenAll({ ...s, basementFrontDoorHeight: height }, openingDimsOf(s))),
    setBasementRearDoor: (door) => mutate(s => regenAll({ ...s, basementRearDoor: door }, openingDimsOf(s))),
    setBasementWindow: (patch) => mutate(s => regenAll(
      { ...s, basementWindow: { ...defaultBasementWindow(), ...s.basementWindow, ...patch } }, openingDimsOf(s))),
    setBasementRearWindow: (patch) => mutate(s => regenAll(
      { ...s, basementRearWindow: { ...basementWindowsFor(s).rear, ...s.basementRearWindow, ...patch } }, openingDimsOf(s))),
    // Typing a width starts from the 1st floor's, so nothing jumps.
    setBasementSameWidth: (wall, same) => mutate(s => {
      const cur = basementWindowsFor(s)[wall]
      const key = wall === 'front' ? 'basementWindow' : 'basementRearWindow'
      return regenAll({ ...s, [key]: { ...cur }, basementCustomWidth: { ...s.basementCustomWidth, [wall]: !same } }, openingDimsOf(s))
    }),
    setUpperSameWidth: (floor, wall, same) => mutate(s => {
      const cur = upperWindowDimsFor(s, floor)[wall]
      const u = s.upperWindowDims?.[floor]
      const upper = { ...s.upperWindowDims, [floor]: { ...u, [wall]: { ...cur }, customWidth: { ...u?.customWidth, [wall]: !same } } }
      return regenAll({ ...s, upperWindowDims: upper }, openingDimsOf(s))
    }),

    setOpeningDim: (kind, field, value) => mutate(s => {
      const dims: OpeningDims = { ...(s.openingDims ?? defaultOpeningDims()) }
      dims[kind] = { ...dims[kind], [field]: value }
      let next: Survey = { ...s, openingDims: dims }
      // Regenerate the affected wall so the plan reflects the new size.
      if (kind === 'frontDoor' || kind === 'frontWindow') next = regenFront(next, next.frontOpeningSide, dims)
      else next = regenRear(next, (next.rearOpeningConfig as OpeningSide) ?? 'left', dims)
      return next
    }),

    // A 2nd/3rd-floor window size that differs from the 1st floor. The first
    // edit copies the 1st-floor size for that wall, then changes one field.
    setUpperWindowDim: (floor, wall, field, value) => mutate(s => {
      const cur = upperWindowDimsFor(s, floor)[wall]
      const upper = { ...s.upperWindowDims, [floor]: { ...s.upperWindowDims?.[floor], [wall]: { ...cur, [field]: value } } }
      return regenAll({ ...s, upperWindowDims: upper }, openingDimsOf(s))
    }),

    setVestibuleDim: (field, value) => mutate(s => {
      const f1 = s.interiorFeatures?.f1 ?? emptyInteriorFeatures()
      const prevV = f1.vestibule ?? frontVestibule(s.frontOpeningSide)
      const vestibule = { ...prevV, [field]: value }
      const next: Survey = { ...s, interiorFeatures: { ...s.interiorFeatures, f1: { ...f1, vestibule } } }
      // Re-centre the front door / windows in the new vestibule width.
      return regenFront(next, next.frontOpeningSide, openingDimsOf(next))
    }),

    setRearOpeningConfig: (config) => mutate(s => ({ ...s, rearOpeningConfig: config })),
    setFloorCount: (count) => mutate(s => ({ ...s, floorCount: count })),
    setHasBasement: (has) => mutate(s => ({ ...s, hasBasement: has })),

    addOpening: (opening) =>
      mutateOpenings(list => [...list, { ...opening, id: uid() }]),
    updateOpening: (id, patch) =>
      mutateOpenings(list => list.map(o => o.id === id ? { ...o, ...patch } : o)),
    removeOpening: (id) =>
      mutateOpenings(list => list.filter(o => o.id !== id)),
    setGapAnnotation: (segmentKey, val) => {
      const floor = get().activeFloor
      mutate(s => ({
        ...s,
        gapAnnotations: {
          ...s.gapAnnotations,
          [floor]: { ...(s.gapAnnotations?.[floor] ?? {}), [segmentKey]: val },
        },
      }))
    },
    copyOpeningsFromFloor: (sourceFloor) => {
      const st = get()
      const survey = st.surveys.find(s => s.id === st.activeSurveyId)
      if (!survey) return
      // Upper floors have no exterior doors — convert all doors to windows
      const copied = (survey.openings[sourceFloor] ?? []).map(o => ({
        ...o,
        id: uid(),
        type: 'window' as const,   // doors → windows on upper floors
      }))
      mutate(s => ({ ...s, openings: { ...s.openings, [st.activeFloor]: copied } }))
    },

    addChimney: (c) =>
      mutateInterior(f => ({ ...f, chimneys: [...f.chimneys, { ...c, id: uid() }] })),
    updateChimney: (id, patch) =>
      mutateInterior(f => ({ ...f, chimneys: f.chimneys.map(c => c.id === id ? { ...c, ...patch } : c) })),
    removeChimney: (id) =>
      mutateInterior(f => ({ ...f, chimneys: f.chimneys.filter(c => c.id !== id) })),
    setVestibule: (v) => mutateInterior(f => ({ ...f, vestibule: v })),
    setNoChimneys:   (val) => mutateInterior(f => ({ ...f, noChimneys: val })),
    setNoStaircases: (val) => mutateInterior(f => ({ ...f, noStaircases: val })),
    addStaircase: (s) => mutateInterior(f => ({
      ...f,
      staircases: [...(f.staircases ?? []), { id: uid(), ...s }],
    })),
    updateStaircase: (id, patch) => mutateInterior(f => ({
      ...f,
      staircases: (f.staircases ?? []).map(s => s.id === id ? { ...s, ...patch } : s),
    })),
    removeStaircase: (id) => mutateInterior(f => ({
      ...f,
      staircases: (f.staircases ?? []).filter(s => s.id !== id),
    })),
    setNoPartitions: (val) => mutateInterior(f => ({ ...f, noPartitions: val })),
    addPartition: (p) => mutateInterior(f => ({
      ...f,
      partitions: [...(f.partitions ?? []), { ...p, id: uid() }],
    })),
    updatePartition: (id, patch) => mutateInterior(f => ({
      ...f,
      partitions: (f.partitions ?? []).map(p => p.id === id ? { ...p, ...patch } : p),
    })),
    removePartition: (id) => mutateInterior(f => ({
      ...f,
      partitions: (f.partitions ?? []).filter(p => p.id !== id),
    })),
    setNotes: (notes) => mutate(s => ({ ...s, notes })),
    setFloorLocked: (floor, locked) => mutate(s => ({ ...s, floorLocked: { ...s.floorLocked, [floor]: locked } })),
    setCeilingHeight: (floor, v) =>
      mutate(s => ({ ...s, ceilingHeights: { ...(s.ceilingHeights ?? {}), [floor]: v } })),
    setHeightMode: (floor, mode) =>
      mutate(s => ({ ...s, heightModes: { ...(s.heightModes ?? {}), [floor]: mode } })),
    setHeightNote: (floor, text) =>
      mutate(s => ({ ...s, heightNotes: { ...(s.heightNotes ?? {}), [floor]: text } })),
    setFloorPhotos: (floor, photos) =>
      mutate(s => ({ ...s, floorPhotos: { ...(s.floorPhotos ?? {}), [floor]: photos } })),
    setExteriorPhoto: (view, dataUrl) =>
      mutate(s => ({ ...s, exteriorPhotos: { ...(s.exteriorPhotos ?? {}), [view]: dataUrl } })),
    // Replaces the old single facade/rear photo (it moves into this list).
    setWallPhotos: (wall, photos) => mutate(s => ({
      ...s,
      wallPhotos: { ...s.wallPhotos, [wall]: photos },
      exteriorPhotos: { ...s.exteriorPhotos, [wall === 'front' ? 'facade' : 'rear']: undefined },
    })),
    setAttachments: (photos) => mutate(s => ({ ...s, attachments: photos })),
    addAttachment: (dataUrl) =>
      mutate(s => ({ ...s, attachments: [...(s.attachments ?? []), dataUrl] })),
    removeAttachment: (index) =>
      mutate(s => ({ ...s, attachments: (s.attachments ?? []).filter((_, i) => i !== index) })),
    setFinalComments: (text) => mutate(s => ({ ...s, finalComments: text })),
    setChapAnswer: (key, value) => mutate(s => {
      const next = { ...(s.chapAnswers ?? {}) }
      if (value === undefined || value === '') delete next[key]; else next[key] = value
      return { ...s, chapAnswers: next }
    }),
    setStepNote: (key, patch) => mutate(s => ({
      ...s,
      stepNotes: {
        ...s.stepNotes,
        [key]: { ...s.stepNotes?.[key], note: '', ...s.stepNotes?.[key], ...patch },
      },
    })),

    activeSurvey: () => {
      const s = get()
      return s.surveys.find(sv => sv.id === s.activeSurveyId)
    },

    activeFloorData: () => {
      const s = get()
      const survey = s.surveys.find(sv => sv.id === s.activeSurveyId)
      if (!survey) return undefined
      const key = floorKeysFor(survey).includes(s.activeFloor) ? s.activeFloor : 'f1'
      return floorData(survey, key)
    },
  }
})
