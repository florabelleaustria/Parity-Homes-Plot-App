import { useState } from 'react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { SideOpeningsEditor } from '@/components/SideOpeningsEditor'
import { PhotoStrip } from '@/components/PhotoStrip'
import { photoList } from '@/types/survey'

/**
 * Side openings on the rear bump-out (F1 only, before the chimney step).
 * Two questions — "are there side openings?" then "keep them?" — and if both
 * yes, the surveyor taps each window or door onto the bump-out's side walls
 * with its size and gaps (reflected to the 2nd floor). Answering no to either
 * proceeds straight to the chimney.
 */
export function Step11SideOpenings() {
  const { activeFloorData, activeSurvey, activeFloor, activeStep, setSideOpenings, setStepNote } = useSurveyStore()
  const fd = activeFloorData()
  const survey = activeSurvey()

  const [phase, setPhase] = useState<'q1' | 'q2' | 'show' | 'no'>(
    survey?.sideOpenings === true ? 'show' : survey?.sideOpenings === false ? 'no' : 'q1'
  )

  if (!fd || !survey) return null
  // Flatback has no bump-out — its only side openings are on a full side wall
  // that isn't shared (end of row, detached).
  const flat = survey.layout === 'flatback'
  const noteKey = `${activeFloor}-${activeStep}`
  const stepNote = survey.stepNotes?.[noteKey] ?? { note: '' }
  const note = stepNote.note

  const YesNo = ({ onYes, onNo }: { onYes: () => void; onNo: () => void }) => (
    <div className="flex gap-3">
      <button onClick={onYes}
        className="flex-1 py-4 rounded-2xl text-base font-semibold border-2 border-neutral-200 bg-white text-neutral-700 hover:border-plot-400 hover:bg-plot-50 hover:text-plot-700 transition-all">
        Yes
      </button>
      <button onClick={onNo}
        className="flex-1 py-4 rounded-2xl text-base font-semibold border-2 border-neutral-200 bg-white text-neutral-700 hover:border-plot-400 hover:bg-plot-50 hover:text-plot-700 transition-all">
        No
      </button>
    </div>
  )

  // ── Q1 ────────────────────────────────────────────────────────────
  if (phase === 'q1') {
    return (
      <div className="flex flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900">Side Openings</h2>
          <p className="text-sm text-neutral-500 mt-0.5">
            {flat
              ? 'Are there any existing side openings — windows or doors on a side wall (end of row, detached)?'
              : 'Are there any existing side openings on the rear bump-out?'}
          </p>
        </div>
        <YesNo
          onYes={() => setPhase('q2')}
          onNo={() => { setSideOpenings(false); setPhase('no') }}
        />
      </div>
    )
  }

  // ── Q2 ────────────────────────────────────────────────────────────
  if (phase === 'q2') {
    return (
      <div className="flex flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900">Side Openings</h2>
          <p className="text-sm text-neutral-500 mt-0.5">
            Are we going to keep the existing side openings?
          </p>
          <button onClick={() => setPhase('q1')}
            className="self-start text-xs text-neutral-400 underline mt-0.5">
            Back
          </button>
        </div>
        <YesNo
          onYes={() => { setSideOpenings(true); setPhase('show') }}
          onNo={() => { setSideOpenings(false); setPhase('no') }}
        />
      </div>
    )
  }

  // ── NO ────────────────────────────────────────────────────────────
  if (phase === 'no') {
    return (
      <div className="flex flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900">Side Openings</h2>
          <p className="text-sm text-neutral-500 mt-0.5">
            No side openings on this floor.
          </p>
          <button onClick={() => setPhase('q1')}
            className="self-start text-xs text-neutral-400 underline mt-0.5">
            Change answer
          </button>
        </div>
      </div>
    )
  }

  // ── SHOW ──────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Side Openings</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          {flat
            ? 'Windows and doors on a full side wall. Turn on the side that has them, then place them. They carry up to every floor.'
            : "Windows and doors on the rear bump-out's side walls (they carry up to the 2nd floor) or on a full side wall (carries up to every floor)."}
        </p>
        <button onClick={() => setPhase('q1')}
          className="self-start text-xs text-neutral-400 underline mt-0.5">
          Change answer
        </button>
      </div>

      <SideOpeningsEditor fd={fd} />

      {/* On-site photos (any number) */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4">
        <label className="text-sm font-semibold text-neutral-700 mb-2 block">Photos</label>
        <PhotoStrip photos={photoList(stepNote)} label="Add photo"
          onChange={photos => setStepNote(noteKey, { ...stepNote, photoUrls: photos, photoUrl: undefined })} />
      </div>

      {/* Additional notes */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4">
        <label className="text-sm font-semibold text-neutral-700">Additional notes</label>
        <textarea
          value={note}
          onChange={e => setStepNote(noteKey, { ...stepNote, note: e.target.value })}
          placeholder="Anything else worth recording about the side openings…"
          rows={3}
          className="w-full mt-2 border border-neutral-300 rounded-xl px-3 py-2.5 text-sm text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-plot-300 focus:border-plot-400 transition-all bg-white resize-none"
        />
      </div>
    </div>
  )
}
