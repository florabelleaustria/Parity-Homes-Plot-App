import { useRef } from 'react'
import { Camera, Images } from 'lucide-react'

interface Props {
  /** Receives the picked/captured image files. */
  onFiles: (files: File[]) => void
  /** Allow picking several at once from the gallery (camera is always one shot). */
  multiple?: boolean
  /** Optional line above the buttons, e.g. "Add staircase photo". */
  label?: string
}

/**
 * Two ways to add a photo: open the camera, or choose from the phone's
 * gallery. `capture` forces the camera on mobile, so the gallery input
 * deliberately omits it — a single input can't offer both reliably.
 */
export function PhotoPicker({ onFiles, multiple = true, label }: Props) {
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''   // let the same file be picked again
    if (files.length) onFiles(files)
  }

  const btn = 'flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border-2 border-dashed border-neutral-300 text-neutral-600 hover:border-plot-400 hover:text-plot-600 transition-colors text-sm font-semibold'

  return (
    <div className="flex flex-col gap-1.5">
      {label && <span className="text-xs text-neutral-500">{label}</span>}
      <div className="flex gap-2">
        <button type="button" onClick={() => cameraRef.current?.click()} className={btn}>
          <Camera size={16} /> Take photo
        </button>
        <button type="button" onClick={() => galleryRef.current?.click()} className={btn}>
          <Images size={16} /> Gallery
        </button>
      </div>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={pick} />
      <input ref={galleryRef} type="file" accept="image/*" multiple={multiple} className="hidden" onChange={pick} />
    </div>
  )
}
