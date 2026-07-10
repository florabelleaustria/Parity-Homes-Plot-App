import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG } from '@/components/FloorPlanSVG'
import { FtInInput } from '@/components/FtInInput'
import { defaultBasementWindow, emptyFtIn } from '@/types/survey'
import type { FtIn } from '@/types/survey'
import { cn } from '@/lib/utils'

const DEFAULT_DOOR: FtIn = { ft: 3, in: 0 }

/**
 * Basement step (no chimney/staircase/partitions). The front wall is decided by
 * the basement type chosen on the General tab (English = door + a window;
 * Standard = two windows), so here we only ask about the back: an optional
 * back-door access, optional rear windows, and the basement window size.
 */
export function Step12BasementDoor() {
  const {
    activeFloorData, activeSurvey, activeFloor, activeStep,
    setBasementRearWindows, setBasementFrontDoor, setBasementFrontDoorHeight, setBasementRearDoor, setBasementWindow, setCeilingHeight, setStepNote,
  } = useSurveyStore()
  const fd = activeFloorData()
  const survey = activeSurvey()
  if (!fd || !survey) return null

  const noteKey = `${activeFloor}-${activeStep}`
  const note = survey.stepNotes?.[noteKey]?.note ?? ''
  const win = survey.basementWindow ?? defaultBasementWindow()
  const rearDoor = survey.basementRearDoor

  const frontInfo = survey.basementType === 'english'
    ? 'English basement — a door aligned to the middle window, with a window beside it.'
    : survey.basementType === 'standard'
      ? 'Standard basement — two windows on the front wall.'
      : survey.basementFrontDoor
        ? 'A door on the front wall with a window beside it.'
        : 'Two windows on the front wall.'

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

      {/* Front wall — fixed by the basement type (chosen on the General tab) */}
      <div className="rounded-2xl border border-plot-200 bg-plot-50 p-4 flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-plot-700">Front wall</h3>
        <p className="text-xs text-plot-700/80">{frontInfo}</p>
        {survey.basementType === 'english' && (
          <div className="grid grid-cols-2 gap-2">
            <FtInInput compact label="Front door width" value={survey.basementFrontDoor ?? DEFAULT_DOOR}
              onChange={v => setBasementFrontDoor(v)} />
            <FtInInput compact label="Front door height" value={survey.basementFrontDoorHeight ?? { ft: 6, in: 8 }}
              onChange={v => setBasementFrontDoorHeight(v)} />
          </div>
        )}
      </div>

      {/* Back door access */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-neutral-900">Is there an additional back-door access?</h3>
        <div className="flex gap-2">
          <Choice active={!rearDoor} onClick={() => setBasementRearDoor(undefined)}>No</Choice>
          <Choice active={rearDoor?.side === 'left'} onClick={() => setBasementRearDoor({ side: 'left', width: rearDoor?.width ?? DEFAULT_DOOR, height: rearDoor?.height })}>Back left</Choice>
          <Choice active={rearDoor?.side === 'right'} onClick={() => setBasementRearDoor({ side: 'right', width: rearDoor?.width ?? DEFAULT_DOOR, height: rearDoor?.height })}>Back right</Choice>
        </div>
        {rearDoor && (
          <div className="grid grid-cols-2 gap-2">
            <FtInInput compact label="Back door width" value={rearDoor.width}
              onChange={v => setBasementRearDoor({ ...rearDoor, width: v })} />
            <FtInInput compact label="Back door height" value={rearDoor.height ?? { ft: 6, in: 8 }}
              onChange={v => setBasementRearDoor({ ...rearDoor, height: v })} />
          </div>
        )}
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

      {/* Basement floor-to-floor height (finish floor → 1st-floor finish floor) */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4">
        <h3 className="text-sm font-semibold text-neutral-900 mb-2">Floor-to-floor height</h3>
        <p className="text-xs text-neutral-400 mb-2">Basement finish floor → 1st-floor finish floor.</p>
        <FtInInput compact label="Floor-to-floor" value={survey.ceilingHeights?.basement ?? emptyFtIn()}
          onChange={v => setCeilingHeight('basement', v)} />
      </div>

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
