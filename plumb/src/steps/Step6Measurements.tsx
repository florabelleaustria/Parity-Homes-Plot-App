import { useSurveyStore } from '@/store/useSurveyStore'
import { InteractiveFloorPlan } from '@/components/InteractiveFloorPlan'
import { FtInInput } from '@/components/FtInInput'
import { FLOOR_LABEL, floorKeysFor, ftInToInches } from '@/types/survey'
import type { Opening, WallSide, OpeningType } from '@/types/survey'
import { Copy, Trash2, DoorOpen, AppWindow } from 'lucide-react'
import { cn } from '@/lib/utils'

const WALL_LABEL: Record<string, string> = {
  front: 'Front wall', rear: 'Rear wall',
  left: 'Left wall', right: 'Right wall',
}
function wallLabel(side: WallSide): string {
  return WALL_LABEL[side] ?? (side.startsWith('step-') ? `Step wall (${side.slice(5)})` : side)
}

export function Step6Measurements() {
  const { activeFloorData, addOpening, updateOpening, removeOpening, activeFloor, activeSurvey, copyOpeningsFromFloor } = useSurveyStore()
  const floor = activeFloorData()
  const survey = activeSurvey()
  if (!floor || !survey) return null

  const isF1 = activeFloor === 'f1'
  const keys = floorKeysFor(survey)
  const floorIdx = keys.indexOf(activeFloor)
  const floorBelow = floorIdx > 0 ? keys[floorIdx - 1] : null
  const floorBelowOpenings = floorBelow ? (survey.openings[floorBelow] ?? []) : []

  // Sort openings by wall + offset for stable display order
  const sortedOpenings = [...floor.openings].sort((a, b) => {
    if (a.wall !== b.wall) return a.wall.localeCompare(b.wall)
    return ftInToInches(a.offsetFromEdge) - ftInToInches(b.offsetFromEdge)
  })

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Doors &amp; Windows</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          Tap a wall to add. Edit any measurement directly in the list.
        </p>
      </div>

      {!isF1 && floorBelow && floorBelowOpenings.length > 0 && (
        <button
          onClick={() => copyOpeningsFromFloor(floorBelow)}
          className="flex items-center gap-2 w-full py-2.5 border-2 border-dashed border-neutral-300 text-neutral-600 rounded-xl text-sm font-medium hover:bg-neutral-50 transition-colors"
        >
          <Copy size={14} />
          <span>Copy window layout from {FLOOR_LABEL[floorBelow]}</span>
          <span className="ml-auto text-xs text-neutral-400">(doors → windows)</span>
        </button>
      )}

      <InteractiveFloorPlan
        mode="openings"
        floor={floor}
        floorLabel={FLOOR_LABEL[activeFloor]}
        onAddOpening={addOpening}
        onUpdateOpening={updateOpening}
        onRemoveOpening={removeOpening}
      />

      {/* Always-editable openings list */}
      {sortedOpenings.length > 0 ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-neutral-900">
              {sortedOpenings.length} opening{sortedOpenings.length !== 1 ? 's' : ''}
            </p>
            <p className="text-xs text-neutral-400">All measurements editable</p>
          </div>

          {sortedOpenings.map(op => (
            <OpeningCard
              key={op.id}
              op={op}
              onUpdate={patch => updateOpening(op.id, patch)}
              onRemove={() => removeOpening(op.id)}
            />
          ))}
        </div>
      ) : (
        <div className="border border-dashed border-neutral-300 rounded-xl px-4 py-6 text-center">
          <p className="text-sm text-neutral-400">No openings yet — tap any wall on the plan above to add a door or window.</p>
        </div>
      )}
    </div>
  )
}

// ── single opening card ────────────────────────────────────────────

function OpeningCard({
  op, onUpdate, onRemove,
}: {
  op: Opening
  onUpdate: (patch: Partial<Omit<Opening, 'id'>>) => void
  onRemove: () => void
}) {
  const isDoor = op.type === 'door'

  return (
    <div className="bg-white border border-neutral-200 rounded-xl p-3 flex flex-col gap-2.5">
      {/* Top row: type toggle + wall label + delete */}
      <div className="flex items-center gap-2">
        <TypeToggle value={op.type} onChange={t => onUpdate({ type: t })} />
        <span className="text-xs text-neutral-500 ml-1">{wallLabel(op.wall)}</span>
        <button
          onClick={onRemove}
          className="ml-auto p-1 text-neutral-400 hover:text-red-500 transition-colors"
          aria-label="Remove opening"
        >
          <Trash2 size={14} />
        </button>
      </div>

      {/* Measurement inputs */}
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <FtInInput compact label="From edge" value={op.offsetFromEdge} onChange={v => onUpdate({ offsetFromEdge: v })} />
        <FtInInput compact label="Width" value={op.width} onChange={v => onUpdate({ width: v })} />
      </div>

      {/* Door orientation row */}
      {isDoor && (
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            onClick={() => onUpdate({ hingeRight: !op.hingeRight })}
            className={cn(
              'text-xs font-medium py-1.5 rounded-lg border transition-all',
              op.hingeRight
                ? 'border-plot-400 bg-plot-50 text-plot-700'
                : 'border-neutral-200 bg-white text-neutral-500 hover:border-plot-300'
            )}
          >
            Hinge: {op.hingeRight ? 'Right' : 'Left'}
          </button>
          <button
            onClick={() => onUpdate({ swingOut: !op.swingOut })}
            className={cn(
              'text-xs font-medium py-1.5 rounded-lg border transition-all',
              op.swingOut
                ? 'border-plot-400 bg-plot-50 text-plot-700'
                : 'border-neutral-200 bg-white text-neutral-500 hover:border-plot-300'
            )}
          >
            Swing: {op.swingOut ? 'Out' : 'In'}
          </button>
        </div>
      )}
    </div>
  )
}

function TypeToggle({ value, onChange }: { value: OpeningType; onChange: (t: OpeningType) => void }) {
  return (
    <div className="inline-flex bg-neutral-100 rounded-lg p-0.5">
      <button
        onClick={() => onChange('door')}
        className={cn(
          'flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-all',
          value === 'door' ? 'bg-white text-plot-700 shadow-sm' : 'text-neutral-500 hover:text-neutral-700'
        )}
      >
        <DoorOpen size={12} />
        Door
      </button>
      <button
        onClick={() => onChange('window')}
        className={cn(
          'flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-all',
          value === 'window' ? 'bg-white text-slate-700 shadow-sm' : 'text-neutral-500 hover:text-neutral-700'
        )}
      >
        <AppWindow size={12} />
        Window
      </button>
    </div>
  )
}
