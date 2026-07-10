import { useState, useRef } from 'react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { OpeningGapPlan } from '@/components/OpeningGapPlan'
import { FtInInput } from '@/components/FtInInput'
import { sideOpeningWallSide } from '@/lib/openingPresets'
import { defaultSideWindow } from '@/types/survey'
import { compressPhoto } from '@/lib/photo'
import { Camera, X } from 'lucide-react'

/**
 * Side openings on the rear bump-out (F1 only, before the chimney step).
 * Two questions — "are there side openings?" then "keep them?" — and if both
 * yes, two windows are placed evenly on the bump-out's side wall (reflected to
 * the upper floors). Answering no to either proceeds straight to the chimney.
 */
export function Step11SideOpenings() {
  const { activeFloorData, activeSurvey, activeFloor, activeStep, setSideOpenings, setSideWindow, setStepNote } = useSurveyStore()
  const fd = activeFloorData()
  const survey = activeSurvey()
  const photoInputRef = useRef<HTMLInputElement>(null)

  const [phase, setPhase] = useState<'q1' | 'q2' | 'show' | 'no'>(
    survey?.sideOpenings === true ? 'show' : survey?.sideOpenings === false ? 'no' : 'q1'
  )

  if (!fd || !survey) return null
  const noteKey = `${activeFloor}-${activeStep}`
  const stepNote = survey.stepNotes?.[noteKey] ?? { note: '' }
  const note = stepNote.note
  const photoUrl = stepNote.photoUrl

  const onPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      try { setStepNote(noteKey, { ...stepNote, photoUrl: await compressPhoto(file) }) }
      catch (err) { console.error('Photo failed', err) }
    }
    e.target.value = ''
  }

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
            Are there any existing side openings on the rear bump-out?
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
          Two windows on the rear bump-out's side wall. They carry through to the
          2nd floor.
        </p>
        <button onClick={() => setPhase('q1')}
          className="self-start text-xs text-neutral-400 underline mt-0.5">
          Change answer
        </button>
      </div>

      {/* Side window dimensions */}
      {(() => {
        const sw = survey.sideWindow ?? defaultSideWindow()
        return (
          <div className="rounded-2xl border border-neutral-200 bg-white p-4 flex flex-col gap-3">
            <h3 className="text-sm font-semibold text-neutral-900">Side window size</h3>
            <div className="grid grid-cols-2 gap-2">
              <FtInInput compact label="Width" value={sw.width} onChange={v => setSideWindow({ width: v })} />
              <FtInInput compact label="Height" value={sw.height} onChange={v => setSideWindow({ height: v })} />
            </div>
          </div>
        )
      })()}

      {/* Tap-to-record window gaps on the side wall (same as the front/rear steps) */}
      {(() => {
        const sideWall = sideOpeningWallSide(fd)
        const sideOps = fd.openings.filter(o => o.wall === sideWall)
        if (!sideOps.length) return null
        return (
          <div className="rounded-2xl border border-neutral-200 bg-white p-4">
            <h3 className="text-sm font-semibold text-neutral-900">Window gaps</h3>
            <p className="text-xs text-neutral-500 mt-0.5 mb-3">
              Tap a chip to record the gap between the windows and out to each corner.
            </p>
            <OpeningGapPlan fd={fd} openings={sideOps} maxSegments={2} />
          </div>
        )
      })()}

      {/* On-site photo */}
      {photoUrl ? (
        <div className="relative">
          <img src={photoUrl} alt="Side openings" className="w-full rounded-xl object-cover max-h-48" />
          <button onClick={() => setStepNote(noteKey, { ...stepNote, photoUrl: undefined })}
            className="absolute top-2 right-2 flex items-center gap-1 bg-black/55 text-white text-xs font-medium px-2.5 py-1 rounded-lg hover:bg-black/75 transition-colors">
            <X size={12} /> Remove
          </button>
        </div>
      ) : (
        <button onClick={() => photoInputRef.current?.click()}
          className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl border-2 border-dashed border-neutral-300 text-neutral-500 hover:border-plot-400 hover:text-plot-600 transition-colors text-sm font-medium">
          <Camera size={16} /> Add photo
        </button>
      )}
      <input ref={photoInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhoto} />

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
