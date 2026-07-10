import { useRef } from 'react'
import { Camera, X } from 'lucide-react'
import { compressPhoto } from '@/lib/photo'

interface Props {
  /** Current photos (data URLs). */
  photos: string[]
  /** Called with the full new list whenever photos are added or removed. */
  onChange: (photos: string[]) => void
  /** Button label when empty (e.g. "Add staircase photo"). */
  label?: string
}

/**
 * Reusable multi-photo capture strip — take/choose ANY number of photos, shown
 * as a thumbnail grid with per-photo remove. Used by every step that captures
 * on-site photos (chimney, staircase, partitions, side openings, …) so they all
 * behave the same and always allow multiple.
 */
export function PhotoStrip({ photos, onChange, label = 'Add photos' }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    const added: string[] = []
    for (const f of files) {
      try { added.push(await compressPhoto(f)) } catch { /* ignore */ }
    }
    if (added.length) onChange([...photos, ...added])
    e.target.value = ''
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
      <button onClick={() => inputRef.current?.click()}
        className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl border-2 border-dashed border-neutral-300 text-neutral-500 hover:border-plot-400 hover:text-plot-600 transition-colors text-sm font-medium">
        <Camera size={16} /> {photos.length ? 'Add more photos' : label}
      </button>
      <input ref={inputRef} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={onPick} />
    </div>
  )
}
