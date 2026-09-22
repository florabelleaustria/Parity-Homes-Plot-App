import { useRef } from 'react'
import { Camera, Ruler, X } from 'lucide-react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FtInInput } from '@/components/FtInInput'
import { compressPhoto } from '@/lib/photo'
import { defaultOpeningDims } from '@/types/survey'
import { DEFAULT_VEST_W, DEFAULT_VEST_D } from '@/lib/openingPresets'
import { inchesToFtIn } from '@/types/survey'
import type { FtIn, OpeningDims } from '@/types/survey'

interface Props {
  which: 'front' | 'rear'
  /** Rendered between the opening dimensions and the facade photo (e.g. the gap chips). */
  interlude?: React.ReactNode
  /** Extra dimension row(s) placed right after the door (e.g. the front transom). */
  afterDoor?: React.ReactNode
}

/**
 * Below the door picker: measured opening dimensions, a facade photo, and a
 * free-notes field. Shared by the Front-Door (step 4) and Rear-Door (step 5)
 * screens.
 */
export function OpeningDetails({ which, interlude, afterDoor }: Props) {
  const { activeSurvey, activeFloor, activeStep, setOpeningDim, setVestibuleDim, setExteriorPhoto, setStepNote } = useSurveyStore()
  const survey = activeSurvey()
  const fileRef = useRef<HTMLInputElement>(null)
  if (!survey) return null

  const dims: OpeningDims = survey.openingDims ?? defaultOpeningDims()
  const vestibule = survey.interiorFeatures?.f1?.vestibule
  const vestW = vestibule?.width ?? inchesToFtIn(DEFAULT_VEST_W)
  const vestD = vestibule?.depth ?? inchesToFtIn(DEFAULT_VEST_D)
  const doorKind = which === 'front' ? 'frontDoor' : 'rearDoor'
  const winKind  = which === 'front' ? 'frontWindow' : 'rearWindow'
  const photoView: 'facade' | 'rear' = which === 'front' ? 'facade' : 'rear'
  const facadeLabel = which === 'front' ? 'front facade' : 'rear facade'

  const photoUrl = survey.exteriorPhotos?.[photoView]
  const noteKey = `${activeFloor}-${activeStep}`
  const note = survey.stepNotes?.[noteKey]?.note ?? ''

  const onPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try { setExteriorPhoto(photoView, await compressPhoto(file)) }
    catch (err) { console.error('Photo failed', err) }
    e.target.value = ''
  }

  // Front wall is measured height-first (door → transom → windows), matching
  // how the surveyor reads the facade.
  const dimRow = (label: string, kind: typeof doorKind | typeof winKind) => {
    const width = <FtInInput key="w" label="Width" value={dims[kind].width} onChange={(v: FtIn) => setOpeningDim(kind, 'width', v)} compact />
    const height = <FtInInput key="h" label="Height" value={dims[kind].height} onChange={(v: FtIn) => setOpeningDim(kind, 'height', v)} compact />
    return (
      <div className="flex flex-col gap-2 py-2.5">
        <span className="text-sm font-semibold text-neutral-700">{label}</span>
        <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
          {which === 'front' ? [height, width] : [width, height]}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Opening dimensions */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4">
        <div className="flex items-center gap-2 mb-1">
          <Ruler size={15} className="text-plot-500" />
          <h3 className="text-sm font-semibold text-neutral-900">Enter opening dimensions</h3>
        </div>
        <div className="divide-y divide-neutral-100">
          {dimRow(which === 'front' ? 'Front door' : 'Rear door', doorKind)}
          {afterDoor}
          {dimRow(which === 'front' ? 'Front windows' : 'Rear windows', winKind)}
        </div>
      </div>

      {/* Vestibule — its own card, right after the opening dimensions */}
      {which === 'front' && (
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <div className="flex items-center gap-2 mb-1">
            <Ruler size={15} className="text-plot-500" />
            <h3 className="text-sm font-semibold text-neutral-900">Enter vestibule dimensions <span className="font-normal text-neutral-400">(inside)</span></h3>
          </div>
          <div className="flex flex-wrap items-end gap-x-4 gap-y-2 py-2.5">
            <FtInInput label="Width" value={vestW} onChange={(v: FtIn) => setVestibuleDim('width', v)} compact />
            <FtInInput label="Depth" value={vestD} onChange={(v: FtIn) => setVestibuleDim('depth', v)} compact />
          </div>
        </div>
      )}

      {/* Interlude — door/window gaps come before the photo & notes */}
      {interlude}

      {/* Facade photo */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4">
        {photoUrl ? (
          <div className="relative">
            <img src={photoUrl} alt={facadeLabel} className="w-full rounded-xl object-cover max-h-56" />
            <button
              onClick={() => setExteriorPhoto(photoView, undefined)}
              className="absolute top-2 right-2 flex items-center gap-1 bg-black/55 text-white text-xs font-medium px-2.5 py-1 rounded-lg hover:bg-black/75 transition-colors"
            >
              <X size={12} /> Remove
            </button>
            <p className="mt-2 text-xs text-neutral-500 text-center capitalize">{facadeLabel} photo</p>
          </div>
        ) : (
          <button
            onClick={() => fileRef.current?.click()}
            className="w-full flex flex-col items-center justify-center gap-2 py-6 rounded-xl border-2 border-dashed border-neutral-300 text-neutral-500 hover:border-plot-400 hover:text-plot-600 transition-colors"
          >
            <Camera size={26} />
            <span className="text-sm font-semibold">Attach {facadeLabel} photo</span>
            <span className="text-xs text-neutral-400">Tap to take or choose a picture</span>
          </button>
        )}
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhoto} />
      </div>

      {/* Additional notes */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4">
        <label className="text-sm font-semibold text-neutral-700">Additional notes</label>
        <textarea
          value={note}
          onChange={e => setStepNote(noteKey, { note: e.target.value })}
          placeholder="Anything else worth recording for this wall…"
          rows={3}
          className="w-full mt-2 border border-neutral-300 rounded-xl px-3 py-2.5 text-sm text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-plot-300 focus:border-plot-400 transition-all bg-white resize-none"
        />
      </div>
    </div>
  )
}
