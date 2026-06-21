import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG } from '@/components/FloorPlanSVG'
import { FtInInput } from '@/components/FtInInput'
import { defaultBasementWindow } from '@/types/survey'
import type { FtIn } from '@/types/survey'
import { cn } from '@/lib/utils'

const DEFAULT_DOOR: FtIn = { ft: 3, in: 0 }

/**
 * Basement step (no chimney/staircase/partitions). One screen of choices —
 * rear windows, a front door (replaces the middle front window), a back door
 * (left/right), and the basement window size. The plan is a static preview;
 * positions are chosen, not dragged.
 */
export function Step12BasementDoor() {
  const {
    activeFloorData, activeSurvey, activeFloor, activeStep,
    setBasementRearWindows, setBasementFrontDoor, setBasementRearDoor, setBasementWindow, setStepNote,
  } = useSurveyStore()
  const fd = activeFloorData()
  const survey = activeSurvey()
  if (!fd || !survey) return null

  const noteKey = `${activeFloor}-${activeStep}`
  const note = survey.stepNotes?.[noteKey]?.note ?? ''
  const win = survey.basementWindow ?? defaultBasementWindow()
  const rearDoor = survey.basementRearDoor

  const Choice = ({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) => (
    <button onClick={onClick}
      className={cn('flex-1 py-2.5 rounded-xl text-sm font-semibold border-2 transition-all',
        active ? 'border-plot-500 bg-plot-50 text-plot-700' : 'border-neutral-200 bg-white text-neutral-500 hover:border-plot-300')}>
      {children}
    </button>
  )

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Basement Openings</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          Basement shares the same footprint as Floor 1. Choose its openings below.
        </p>
      </div>

      {/* 1 — Front door */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-neutral-900">Is there a front door?</h3>
        <div className="flex gap-2">
          <Choice active={!survey.basementFrontDoor} onClick={() => setBasementFrontDoor(undefined)}>No</Choice>
          <Choice active={!!survey.basementFrontDoor} onClick={() => setBasementFrontDoor(survey.basementFrontDoor ?? DEFAULT_DOOR)}>Yes</Choice>
        </div>
        {survey.basementFrontDoor && (
          <p className="text-xs text-neutral-400">Sits in the middle (replaces the middle window) — one window stays on the right.</p>
        )}
      </div>

      {/* 2 — Back door */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-neutral-900">Is there a back door?</h3>
        <div className="flex gap-2">
          <Choice active={!rearDoor} onClick={() => setBasementRearDoor(undefined)}>No</Choice>
          <Choice active={rearDoor?.side === 'left'} onClick={() => setBasementRearDoor({ side: 'left', width: rearDoor?.width ?? DEFAULT_DOOR })}>Back left</Choice>
          <Choice active={rearDoor?.side === 'right'} onClick={() => setBasementRearDoor({ side: 'right', width: rearDoor?.width ?? DEFAULT_DOOR })}>Back right</Choice>
        </div>
      </div>

      {/* 3 — Back windows (aligned to the first floor) */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4">
        <h3 className="text-sm font-semibold text-neutral-900 mb-2">Are there windows at the back?</h3>
        <div className="flex gap-2">
          <Choice active={!survey.basementRearWindows} onClick={() => setBasementRearWindows(false)}>No</Choice>
          <Choice active={!!survey.basementRearWindows} onClick={() => setBasementRearWindows(true)}>Yes</Choice>
        </div>
        {survey.basementRearWindows && (
          <p className="text-xs text-neutral-400 mt-2">Aligned with the first-floor openings.</p>
        )}
      </div>

      {/* 4 — Window size */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4">
        <h3 className="text-sm font-semibold text-neutral-900 mb-2">Window size</h3>
        <div className="grid grid-cols-2 gap-2">
          <FtInInput compact label="Width" value={win.width} onChange={v => setBasementWindow({ width: v })} />
          <FtInInput compact label="Height" value={win.height} onChange={v => setBasementWindow({ height: v })} />
        </div>
      </div>

      {/* Static plan preview — fitted so it reads large without zooming */}
      <FloorPlanSVG fd={fd} fit />

      {/* Additional notes */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4">
        <label className="text-sm font-semibold text-neutral-700">Additional notes</label>
        <textarea
          value={note}
          onChange={e => setStepNote(noteKey, { note: e.target.value })}
          placeholder="Anything else worth recording about the basement…"
          rows={3}
          className="w-full mt-2 border border-neutral-300 rounded-xl px-3 py-2.5 text-sm text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-plot-300 focus:border-plot-400 transition-all bg-white resize-none"
        />
      </div>
    </div>
  )
}
