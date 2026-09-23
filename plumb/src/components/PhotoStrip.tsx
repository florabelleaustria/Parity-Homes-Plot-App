import { X } from 'lucide-react'
import { compressPhoto } from '@/lib/photo'
import { PhotoPicker } from '@/components/PhotoPicker'

/** Most photos any one spot in the survey takes. */
export const MAX_PHOTOS = 5

interface Props {
  /** Current photos (data URLs). */
  photos: string[]
  /** Called with the full new list whenever photos are added or removed. */
  onChange: (photos: string[]) => void
  /** Button label when empty (e.g. "Add staircase photo"). */
  label?: string
  /** Cap on how many photos this spot holds (default 5). */
  max?: number
}

/**
 * Reusable multi-photo capture strip — up to `max` photos (camera or gallery),
 * shown as a thumbnail grid with per-photo remove. Used by every screen that
 * captures on-site photos so they all behave the same.
 */
export function PhotoStrip({ photos, onChange, label = 'Add photos', max = MAX_PHOTOS }: Props) {
  const room = Math.max(0, max - photos.length)

  const onPick = async (files: File[]) => {
    const added: string[] = []
    for (const f of files.slice(0, room)) {   // a gallery pick past the cap keeps only what fits
      try { added.push(await compressPhoto(f)) } catch { /* ignore */ }
    }
    if (added.length) onChange([...photos, ...added])
  }

  return (
    <div className="flex flex-col gap-2">
      {photos.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {photos.map((src, i) => (
            <div key={i} className="relative rounded-xl overflow-hidden border border-neutral-200">
              <img src={src} alt={`Photo ${i + 1}`} className="w-full h-24 object-cover" />
              <button
                onClick={() => onChange(photos.filter((_, j) => j !== i))}
                className="absolute top-1 right-1 bg-black/55 text-white p-1 rounded-lg hover:bg-black/75 transition-colors"
              >
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
      {room > 0
        ? <PhotoPicker onFiles={onPick} label={`${photos.length ? 'Add more photos' : label} · ${photos.length} of ${max}`} />
        : <p className="text-xs text-neutral-500">{max} of {max} photos — remove one to add another.</p>}
    </div>
  )
}
