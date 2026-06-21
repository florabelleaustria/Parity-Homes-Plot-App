import { useRef } from 'react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FtInInput } from '@/components/FtInInput'
import { floorKeysFor, FLOOR_LABEL, emptyFtIn } from '@/types/survey'
import type { FloorKey } from '@/types/survey'
import { Camera, X, Paperclip } from 'lucide-react'

const PHOTO_VIEWS = [
  { key: 'facade' as const, label: 'Facade',    desc: 'Front street-facing view' },
  { key: 'rear'   as const, label: 'Rear',      desc: 'Rear of the building' },
  { key: 'side'   as const, label: 'Side',      desc: 'Side elevation (if applicable)' },
]

function compressPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = e => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const maxSize = 1200
        const ratio = Math.min(maxSize / img.width, maxSize / img.height, 1)
        canvas.width  = Math.round(img.width  * ratio)
        canvas.height = Math.round(img.height * ratio)
        canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.8))
      }
      img.onerror = reject
      img.src = e.target!.result as string
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

export function StepFinal() {
  const { activeSurvey, setCeilingHeight, setExteriorPhoto, addAttachment, removeAttachment, setFinalComments } = useSurveyStore()
  const survey = activeSurvey()
  const fileRefs = useRef<Partial<Record<string, HTMLInputElement | null>>>({})
  const attachRef = useRef<HTMLInputElement | null>(null)

  if (!survey) return null

  const floorKeys   = floorKeysFor(survey)
  const heights     = survey.ceilingHeights   ?? {}
  const photos      = survey.exteriorPhotos   ?? {}
  const attachments = survey.attachments      ?? []

  const handlePhoto = async (view: 'facade' | 'rear' | 'side', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      setExteriorPhoto(view, await compressPhoto(file))
    } catch { /* ignore compression errors */ }
    e.target.value = ''
  }

  const handleAttachments = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    for (const file of files) {
      try { addAttachment(await compressPhoto(file)) }
      catch { /* ignore compression errors */ }
    }
    e.target.value = ''
  }

  return (
    <div className="flex flex-col gap-7">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Final Details</h2>
        <p className="text-sm text-neutral-500 mt-0.5">Ceiling heights and exterior photos before finishing.</p>
      </div>

      {/* ── Ceiling heights ──────────────────────────────────────── */}
      <div>
        <h3 className="text-sm font-semibold text-neutral-800 mb-3">Ceiling Heights</h3>
        <div className="flex flex-col gap-2.5">
          {floorKeys.map((k: FloorKey) => (
            <div key={k} className="flex items-center gap-3 bg-white border border-neutral-200 rounded-xl px-4 py-3">
              <span className="text-sm font-medium text-neutral-700 flex-1">{FLOOR_LABEL[k]}</span>
              <FtInInput
                compact
                value={heights[k] ?? emptyFtIn()}
                onChange={v => setCeilingHeight(k, v)}
              />
            </div>
          ))}
        </div>
      </div>

      {/* ── Exterior photos ──────────────────────────────────────── */}
      <div>
        <h3 className="text-sm font-semibold text-neutral-800 mb-1">Exterior Photos</h3>
        <p className="text-xs text-neutral-400 mb-3">
          Upload photos of facade, rear, and side where applicable.
        </p>
        <div className="flex flex-col gap-3">
          {PHOTO_VIEWS.map(({ key, label, desc }) => (
            <div key={key} className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
              {photos[key] ? (
                <div className="relative">
                  <img src={photos[key]} alt={label} className="w-full max-h-52 object-cover" />
                  {/* Overlay controls */}
                  <div className="absolute top-2 right-2 flex gap-1.5">
                    <button
                      onClick={() => fileRefs.current[key]?.click()}
                      className="flex items-center gap-1 bg-black/55 text-white text-xs font-medium px-2.5 py-1 rounded-lg"
                    >
                      <Camera size={12} /> Replace
                    </button>
                    <button
                      onClick={() => setExteriorPhoto(key, undefined)}
                      className="bg-black/55 text-white p-1 rounded-lg"
                    >
                      <X size={14} />
                    </button>
                  </div>
                  <div className="px-3 py-2 border-t border-neutral-100">
                    <p className="text-xs font-semibold text-neutral-700">{label}</p>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => fileRefs.current[key]?.click()}
                  className="w-full flex items-center gap-3 px-4 py-4 text-left hover:bg-neutral-50 transition-colors"
                >
                  <div className="w-10 h-10 rounded-xl bg-neutral-100 flex items-center justify-center flex-shrink-0">
                    <Camera size={18} className="text-neutral-400" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-neutral-800">{label}</p>
                    <p className="text-xs text-neutral-400">{desc}</p>
                  </div>
                </button>
              )}
              <input
                ref={el => { fileRefs.current[key] = el }}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={e => handlePhoto(key, e)}
              />
            </div>
          ))}
        </div>
      </div>

      {/* ── Additional attachments (optional) ────────────────────── */}
      <div>
        <h3 className="text-sm font-semibold text-neutral-800 mb-1">Additional Attachments <span className="font-normal text-neutral-400">(optional)</span></h3>
        <p className="text-xs text-neutral-400 mb-3">
          Any extra photos worth keeping — interior shots, details, anything else.
        </p>
        {attachments.length > 0 && (
          <div className="grid grid-cols-3 gap-2 mb-3">
            {attachments.map((src, i) => (
              <div key={i} className="relative rounded-xl overflow-hidden border border-neutral-200">
                <img src={src} alt={`Attachment ${i + 1}`} className="w-full h-24 object-cover" />
                <button
                  onClick={() => removeAttachment(i)}
                  className="absolute top-1 right-1 bg-black/55 text-white p-1 rounded-lg"
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
        <button
          onClick={() => attachRef.current?.click()}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border-2 border-dashed border-neutral-300 text-neutral-500 hover:border-plot-400 hover:text-plot-600 transition-colors"
        >
          <Paperclip size={16} />
          <span className="text-sm font-semibold">Add attachment</span>
        </button>
        <input
          ref={attachRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={handleAttachments}
        />
      </div>

      {/* ── Further comments (optional) ──────────────────────────── */}
      <div>
        <h3 className="text-sm font-semibold text-neutral-800 mb-1">Further Comments <span className="font-normal text-neutral-400">(optional)</span></h3>
        <p className="text-xs text-neutral-400 mb-3">
          Anything else worth noting about the property before exporting.
        </p>
        <textarea
          value={survey.finalComments ?? ''}
          onChange={e => setFinalComments(e.target.value)}
          placeholder="Further comments…"
          rows={4}
          className="w-full border border-neutral-300 rounded-xl px-3 py-2.5 text-sm text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-plot-300 focus:border-plot-400 transition-all bg-white resize-none"
        />
      </div>
    </div>
  )
}
