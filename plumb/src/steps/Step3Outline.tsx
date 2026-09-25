import { useSurveyStore } from '@/store/useSurveyStore'
import { InteractiveFloorPlan } from '@/components/InteractiveFloorPlan'
import type { FtIn } from '@/types/survey'
import { FLOOR_LABEL } from '@/types/survey'

export function Step3Outline() {
  const { activeFloorData, setOutline, activeFloor } = useSurveyStore()
  const floor = activeFloorData()
  if (!floor) return null

  const handleDimChange = (key: string, v: FtIn) => {
    setOutline({ [key]: v } as Parameters<typeof setOutline>[0])
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Building Outline</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          Tap the dimension labels to enter measurements.
          {floor.layout === 'l-wall' && ' Enter the walls you could measure — any two along the rear or side fill in the third.'}
        </p>
      </div>

      <InteractiveFloorPlan
        mode="outline"
        floor={floor}
        floorLabel={FLOOR_LABEL[activeFloor]}
        onDimChange={handleDimChange}
      />

      <p className="text-xs text-neutral-400 text-center">
        Interior wall face to wall face
      </p>
    </div>
  )
}
