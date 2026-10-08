import { useSurveyStore } from '@/store/useSurveyStore'
import { HeightFields } from '@/components/HeightFields'
import { FloorPhotos } from '@/components/FloorPhotos'
import { FLOOR_LABEL } from '@/types/survey'
import type { FloorKey } from '@/types/survey'

// Physical stack, bottom → top — used to name what sits above this floor.
const STACK: FloorKey[] = ['basement', 'f1', 'f2', 'f3']

/**
 * Last screen of every floor: its height (the surveyor first picks floor to
 * floor, floor to ceiling, or not applicable) and general photos of the floor
 * before it's finished. The topmost floor is measured up to the roof.
 */
export function StepFloorHeight() {
  const { activeFloor, activeSurvey } = useSurveyStore()
  const survey = activeSurvey()
  if (!survey) return null

  // Only floors the survey actually has, in physical order.
  const present = STACK.filter(k => k === 'f1' || k === 'f2'
    || (k === 'basement' && survey.hasBasement)
    || (k === 'f3' && survey.floorCount === 3))
  const idx = present.indexOf(activeFloor)
  const above = idx >= 0 && idx < present.length - 1 ? present[idx + 1] : null
  const aboveLabel = above ? `${FLOOR_LABEL[above]} finish floor` : 'the roof'

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Height &amp; Floor Photos</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          Record the {FLOOR_LABEL[activeFloor].toLowerCase()} height, then add photos of the floor before finishing it.
        </p>
      </div>

      <HeightFields floor={activeFloor} aboveLabel={aboveLabel} />
      <FloorPhotos floor={activeFloor} />
    </div>
  )
}
