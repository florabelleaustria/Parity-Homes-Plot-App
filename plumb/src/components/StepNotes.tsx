import { useState, useRef } from 'react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { MessageSquare, Camera, ChevronDown, ChevronUp } from 'lucide-react'
import { cn } from '@/lib/utils'

async function compressPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      const maxSide = 800
      let { width, height } = img
      if (width > maxSide || height > maxSide) {
        if (width > height) {
          height = Math.round(height * maxSide / width)
          width = maxSide
        } else {
          width = Math.round(width * maxSide / height)
          height = maxSide
        }
      }
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) { reject(new Error('No canvas context')); return }
      ctx.drawImage(img, 0, 0, width, height)
      resolve(canvas.toDataURL('image/jpeg', 0.75))
    }
    img.onerror = reject
    img.src = url
  })
}

export function StepNotes() {
  const { activeFloor, activeStep, activeSurvey, setStepNote } = useSurveyStore()
  const [open, setOpen] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const key = `${activeFloor}-${activeStep}`
  const survey = activeSurvey()
  const stepNote = survey?.stepNotes?.[key]
  const hasContent = !!(stepNote?.note || stepNote?.photoUrl)

  const handleNoteChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setStepNote(key, { note: e.target.value })
  }

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const dataUrl = await compressPhoto(file)
      setStepNote(key, { photoUrl: dataUrl })
    } catch (err) {
      console.error('Photo compression failed', err)
    }
    // Reset input so the same file can be re-selected
    e.target.value = ''
  }

  const removePhoto = () => {
    setStepNote(key, { photoUrl: undefined })
  }

  return (
    <div className="border border-neutral-200 rounded-xl overflow-hidden bg-white mt-4">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium text-neutral-700 hover:bg-neutral-50 transition-colors"
      >
        <span className="flex items-center gap-2">
          <MessageSquare size={15} className="text-neutral-400" />
          Notes &amp; Photo
          {hasContent && (
            <span className="w-2 h-2 rounded-full bg-plot-500 inline-block" />
          )}
        </span>
        {open ? <ChevronUp size={15} className="text-neutral-400" /> : <ChevronDown size={15} className="text-neutral-400" />}
      </button>

      {open && (
        <div className="px-4 pb-4 flex flex-col gap-3 border-t border-neutral-100">
          <textarea
            value={stepNote?.note ?? ''}
            onChange={handleNoteChange}
            placeholder="Add notes for this step…"
            rows={3}
            className="w-full mt-3 border border-neutral-300 rounded-xl px-3 py-2.5 text-sm text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-plot-300 focus:border-plot-400 transition-all bg-white resize-none"
          />

          {stepNote?.photoUrl ? (
            <div className="relative">
              <img
                src={stepNote.photoUrl}
                alt="Step photo"
                className="w-full rounded-lg object-cover max-h-48"
              />
              <button
                onClick={removePhoto}
                className="absolute top-2 right-2 bg-black/50 text-white text-xs px-2 py-1 rounded-lg hover:bg-black/70 transition-colors"
              >
                Remove
              </button>
            </div>
          ) : (
            <button
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                'flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border-2 border-dashed border-neutral-300 text-neutral-500 hover:border-plot-400 hover:text-plot-600 transition-colors w-full justify-center',
              )}
            >
              <Camera size={16} />
              Add Photo
            </button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handlePhotoChange}
          />
        </div>
      )}
    </div>
  )
}
