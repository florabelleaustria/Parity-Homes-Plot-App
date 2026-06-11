import { create } from 'zustand'
import type {
  Survey, FloorKey, FloorData, Opening, OutlineDimensions, Layout, OpeningSide,
  ChimneyData, VestibuleData, StaircaseData, FloorInteriorFeatures, StepNote, FtIn,
} from '@/types/survey'
import { createSurvey, floorData, floorKeysFor, emptyInteriorFeatures, ftInToInches, inchesToFtIn } from '@/types/survey'
import { loadSurveys, saveSurvey, deleteSurvey } from '@/lib/storage'

interface SurveyStore {
  surveys: Survey[]
  activeSurveyId: string | null
  activeFloor: FloorKey
  activeStep: number
  page: 'landing' | 'dashboard' | 'survey' | 'complete'

  goLanding: () => void
  goDashboard: () => void
  goHome: () => void
  newSurvey: () => void
  openSurvey: (id: string) => void
  viewSurvey: (id: string) => void
  renameSurvey: (id: string, address: string) => void
  removeSurvey: (id: string) => void
  setStep: (step: number) => void
  setFloor: (floor: FloorKey) => void
  nextStep: () => void
  prevStep: () => void
  completeSurvey: () => void

  setAddress: (address: string) => void
  setLayout: (layout: Layout) => void
  setMirrored: (mirrored: boolean) => void
  setOutline: (outline: Partial<OutlineDimensions>) => void
  setFrontOpeningSide: (side: OpeningSide) => void
  setFrontDoorSide: (side: OpeningSide) => void
  setRearDoorSide: (side: OpeningSide) => void
  setRearOpeningConfig: (config: string) => void
  setFloorCount: (count: 2 | 3) => void
  setHasBasement: (has: boolean) => void

  addOpening: (opening: Omit<Opening, 'id'>) => void
  updateOpening: (id: string, patch: Partial<Omit<Opening, 'id'>>) => void
  removeOpening: (id: string) => void
  copyOpeningsFromFloor: (sourceFloor: FloorKey) => void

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
  setNotes: (notes: string) => void
  setStepNote: (key: string, patch: Partial<StepNote>) => void
  setCeilingHeight: (floor: FloorKey, v: FtIn) => void
  setExteriorPhoto: (view: 'facade' | 'rear' | 'side', dataUrl: string | undefined) => void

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
    surveys: loadSurveys().map(s => ({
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
    activeSurveyId: null,
    activeFloor: 'f1',
    activeStep: 1,
    page: 'landing',

    goLanding:   () => set({ page: 'landing',   activeSurveyId: null, activeFloor: 'f1', activeStep: 1 }),
    goDashboard: () => set({ page: 'dashboard', activeSurveyId: null, activeFloor: 'f1', activeStep: 1 }),
    // "Save & Exit" returns to the project list (dashboard)
    goHome:      () => set({ page: 'dashboard', activeSurveyId: null, activeFloor: 'f1', activeStep: 1 }),
    completeSurvey: () => set({ page: 'complete' }),

    newSurvey: () => {
      const survey = createSurvey()
      const surveys = saveSurvey(survey, get().surveys)
      set({ surveys, activeSurveyId: survey.id, activeFloor: 'f1', activeStep: 1, page: 'survey' })
    },

    openSurvey: (id) => set({ activeSurveyId: id, activeFloor: 'f1', activeStep: 1, page: 'survey' }),
    viewSurvey: (id) => set({ activeSurveyId: id, page: 'complete' }),
    renameSurvey: (id, address) => {
      const st = get()
      const survey = st.surveys.find(sv => sv.id === id)
      if (!survey) return
      set({ surveys: saveSurvey({ ...survey, address, updatedAt: new Date().toISOString() }, st.surveys) })
    },

    removeSurvey: (id) => {
      const surveys = deleteSurvey(id, get().surveys)
      const activeSurveyId = get().activeSurveyId === id ? null : get().activeSurveyId
      set({ surveys, activeSurveyId, page: activeSurveyId ? 'survey' : 'dashboard' })
    },

    setStep: (step) => set({ activeStep: step }),
    setFloor: (floor) => set({ activeFloor: floor, activeStep: floor === 'f1' ? 1 : 7 }),
    nextStep: () => set(s => ({ activeStep: Math.min(s.activeStep + 1, 8) })),
    prevStep: () => set(s => ({ activeStep: Math.max(s.activeStep - 1, 1) })),

    setAddress: (address) => mutate(s => ({ ...s, address })),
    setLayout: (layout) => mutate(s => ({ ...s, layout, mirrored: layout === 'flatback' ? false : s.mirrored })),
    setMirrored: (mirrored) => mutate(s => ({ ...s, mirrored })),
    setOutline: (patch) => mutate(s => ({ ...s, outline: { ...s.outline, ...patch } })),
    setFrontOpeningSide: (side) => mutate(s => ({ ...s, frontOpeningSide: side })),

    setFrontDoorSide: (side) => {
      const st = get()
      const survey = st.surveys.find(sv => sv.id === st.activeSurveyId)
      if (!survey) return

      const W = Math.max(ftInToInches(survey.outline.width), 132)  // min 11ft
      const vestW = 36                       // default vestibule width
      const doorW = 30, winW = 30, gap = 12
      // Front entry door sits centred WITHIN the vestibule and swings inward
      // into it (matches the reference "D1" entry door).
      const doorOff = side === 'left'
        ? (vestW - doorW) / 2                 // 3in from the left party wall
        : W - vestW + (vestW - doorW) / 2     // mirror on the right

      let win1Off: number, win2Off: number
      if (side === 'left') {
        // windows on the right half, clear of the vestibule
        win1Off = W - 14 - winW - gap - winW
        win2Off = W - 14 - winW
      } else {
        win1Off = 14
        win2Off = 14 + winW + gap
      }

      const mkId = () => crypto.randomUUID()
      const toFI = inchesToFtIn

      const newOpenings = { ...survey.openings }
      for (const key of floorKeysFor(survey)) {
        const others = (survey.openings[key] ?? []).filter(o => o.wall !== 'front')
        const win1 = { id: mkId(), wall: 'front' as const, type: 'window' as const, offsetFromEdge: toFI(win1Off), width: toFI(winW), sillHeight: toFI(36), headerHeight: toFI(84) }
        const win2 = { id: mkId(), wall: 'front' as const, type: 'window' as const, offsetFromEdge: toFI(win2Off), width: toFI(winW), sillHeight: toFI(36), headerHeight: toFI(84) }
        if (key === 'f1') {
          // hinge on the party-wall side, swing inward (into the vestibule)
          const door = { id: mkId(), wall: 'front' as const, type: 'door' as const, offsetFromEdge: toFI(doorOff), width: toFI(doorW), sillHeight: toFI(0), headerHeight: toFI(84), hingeRight: side === 'right', swingOut: false }
          newOpenings[key] = [...others, door, win1, win2]
        } else {
          newOpenings[key] = [...others, win1, win2]
        }
      }

      // Auto-place a default vestibule on the front-door corner (F1 only) so it
      // appears immediately on the plan. Side follows the door; keep existing
      // dimensions if the user already set them.
      const f1Feat = survey.interiorFeatures?.f1 ?? emptyInteriorFeatures()
      const prevVest = f1Feat.vestibule
      const newInterior = {
        ...survey.interiorFeatures,
        f1: {
          ...f1Feat,
          vestibule: {
            side,
            width: prevVest?.width ?? toFI(36),
            depth: prevVest?.depth ?? toFI(48),
          },
        },
      }

      const updated = { ...survey, frontOpeningSide: side, openings: newOpenings, interiorFeatures: newInterior, updatedAt: new Date().toISOString() }
      set({ surveys: st.surveys.map(sv => sv.id === updated.id ? updated : sv) })
    },

    setRearDoorSide: (side) => {
      const st = get()
      const survey = st.surveys.find(sv => sv.id === st.activeSurveyId)
      if (!survey) return

      const W = Math.max(ftInToInches(survey.outline.width), 132)
      const doorW = 36, winW = 30, margin = 12

      let doorOff: number, winOff: number
      if (side === 'left') {
        doorOff = margin
        winOff  = W - margin - winW
      } else {
        winOff  = margin
        doorOff = W - margin - doorW
      }

      const mkId = () => crypto.randomUUID()
      const toFI = inchesToFtIn

      const newOpenings = { ...survey.openings }
      for (const key of floorKeysFor(survey)) {
        const others = (survey.openings[key] ?? []).filter(o => o.wall !== 'rear')
        const win = { id: mkId(), wall: 'rear' as const, type: 'window' as const, offsetFromEdge: toFI(winOff), width: toFI(winW), sillHeight: toFI(36), headerHeight: toFI(84) }
        if (key === 'f1') {
          const door = { id: mkId(), wall: 'rear' as const, type: 'door' as const, offsetFromEdge: toFI(doorOff), width: toFI(doorW), sillHeight: toFI(0), headerHeight: toFI(84), hingeRight: side === 'right', swingOut: true }
          newOpenings[key] = [...others, door, win]
        } else {
          newOpenings[key] = [...others, { ...win, id: mkId() }]
        }
      }

      const updated = { ...survey, rearOpeningConfig: side, openings: newOpenings, updatedAt: new Date().toISOString() }
      set({ surveys: st.surveys.map(sv => sv.id === updated.id ? updated : sv) })
    },
    setRearOpeningConfig: (config) => mutate(s => ({ ...s, rearOpeningConfig: config })),
    setFloorCount: (count) => mutate(s => ({ ...s, floorCount: count })),
    setHasBasement: (has) => mutate(s => ({ ...s, hasBasement: has })),

    addOpening: (opening) =>
      mutateOpenings(list => [...list, { ...opening, id: crypto.randomUUID() }]),
    updateOpening: (id, patch) =>
      mutateOpenings(list => list.map(o => o.id === id ? { ...o, ...patch } : o)),
    removeOpening: (id) =>
      mutateOpenings(list => list.filter(o => o.id !== id)),
    copyOpeningsFromFloor: (sourceFloor) => {
      const st = get()
      const survey = st.surveys.find(s => s.id === st.activeSurveyId)
      if (!survey) return
      // Upper floors have no exterior doors — convert all doors to windows
      const copied = (survey.openings[sourceFloor] ?? []).map(o => ({
        ...o,
        id: crypto.randomUUID(),
        type: 'window' as const,   // doors → windows on upper floors
      }))
      mutate(s => ({ ...s, openings: { ...s.openings, [st.activeFloor]: copied } }))
    },

    addChimney: (c) =>
      mutateInterior(f => ({ ...f, chimneys: [...f.chimneys, { ...c, id: crypto.randomUUID() }] })),
    updateChimney: (id, patch) =>
      mutateInterior(f => ({ ...f, chimneys: f.chimneys.map(c => c.id === id ? { ...c, ...patch } : c) })),
    removeChimney: (id) =>
      mutateInterior(f => ({ ...f, chimneys: f.chimneys.filter(c => c.id !== id) })),
    setVestibule: (v) => mutateInterior(f => ({ ...f, vestibule: v })),
    setNoChimneys:   (val) => mutateInterior(f => ({ ...f, noChimneys: val })),
    setNoStaircases: (val) => mutateInterior(f => ({ ...f, noStaircases: val })),
    addStaircase: (s) => mutateInterior(f => ({
      ...f,
      staircases: [...(f.staircases ?? []), { id: crypto.randomUUID(), ...s }],
    })),
    updateStaircase: (id, patch) => mutateInterior(f => ({
      ...f,
      staircases: (f.staircases ?? []).map(s => s.id === id ? { ...s, ...patch } : s),
    })),
    removeStaircase: (id) => mutateInterior(f => ({
      ...f,
      staircases: (f.staircases ?? []).filter(s => s.id !== id),
    })),
    setNotes: (notes) => mutate(s => ({ ...s, notes })),
    setCeilingHeight: (floor, v) =>
      mutate(s => ({ ...s, ceilingHeights: { ...(s.ceilingHeights ?? {}), [floor]: v } })),
    setExteriorPhoto: (view, dataUrl) =>
      mutate(s => ({ ...s, exteriorPhotos: { ...(s.exteriorPhotos ?? {}), [view]: dataUrl } })),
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
