import { useRef } from 'react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { Camera, X } from 'lucide-react'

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
  const { activeSurvey, addAttachment, removeAttachment, setFinalComments } = useSurveyStore()
  const survey = activeSurvey()
  const photoRef = useRef<HTMLInputElement | null>(null)

  if (!survey) return null

  const photos = survey.attachments ?? []

  const handlePhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
        <p className="text-sm text-neutral-500 mt-0.5">Any further comments, then site photos, before finishing.</p>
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
      {/* ── Site & property photos (optional, bulk, no fixed slots) ── */}
      <div>
        <h3 className="text-sm font-semibold text-neutral-800 mb-1">Site Photos <span className="font-normal text-neutral-400">(optional)</span></h3>
        <p className="text-xs text-neutral-400 mb-3">
          Upload any photos of the site or property — facade, rear, side, interior, whatever's useful. Add as many as you like.
        </p>
        {photos.length > 0 && (
          <div className="grid grid-cols-3 gap-2 mb-3">
            {photos.map((src, i) => (
              <div key={i} className="relative rounded-xl overflow-hidden border border-neutral-200">
                <img src={src} alt={`Site photo ${i + 1}`} className="w-full h-24 object-cover" />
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
          onClick={() => photoRef.current?.click()}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border-2 border-dashed border-neutral-300 text-neutral-500 hover:border-plot-400 hover:text-plot-600 transition-colors"
        >
          <Camera size={16} />
          <span className="text-sm font-semibold">Add photos</span>
        </button>
        <input
          ref={photoRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={handlePhotos}
        />
      </div>

    </div>
  )
}
