import { useSurveyStore } from '@/store/useSurveyStore'
import { PhotoStrip } from '@/components/PhotoStrip'
import { FLOOR_LABEL } from '@/types/survey'
import type { FloorKey } from '@/types/survey'

/** General photos of a whole floor, attached on its last screen (optional). */
export function FloorPhotos({ floor }: { floor: FloorKey }) {
  const { activeSurvey, setFloorPhotos } = useSurveyStore()
  const survey = activeSurvey()
  if (!survey) return null
  const name = FLOOR_LABEL[floor].toLowerCase()
  return (
    <div className="rounded-2xl border border-neutral-200 bg-white p-4 flex flex-col gap-2">
      <div>
        <h3 className="text-sm font-semibold text-neutral-900">
          {FLOOR_LABEL[floor]} photos <span className="font-normal text-neutral-400">(optional)</span>
        </h3>
        <p className="text-xs text-neutral-500 mt-0.5">Photos of what the {name} looks like — rooms, walls, floors.</p>
      </div>
      <PhotoStrip photos={survey.floorPhotos?.[floor] ?? []} label={`Add ${name} photos`}
        onChange={photos => setFloorPhotos(floor, photos)} />
    </div>
  )
}
