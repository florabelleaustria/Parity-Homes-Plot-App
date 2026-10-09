import { useSurveyStore } from '@/store/useSurveyStore'
import { cn } from '@/lib/utils'

function OrientationPreview({ layout, mirrored }: { layout: string; mirrored: boolean }) {
  // REAR at top, STREET at bottom, notches cut from rear corners
  if (layout === 'l-wall') {
    if (!mirrored) {
      // Standard: notch at upper-RIGHT (deeper side on left)
      return (
        <svg viewBox="0 0 60 90" className="w-full h-full">
          <path d="M5,5 L35,5 L35,30 L55,30 L55,82 L5,82 Z" fill="#E2E7D8" stroke="#4D5641" strokeWidth="2.5" />
          <text x="22" y="20" textAnchor="middle" fontSize="6" fill="#4D5641" fontWeight="600">REAR</text>
          <text x="30" y="89" textAnchor="middle" fontSize="5.5" fill="#A69C90">STREET</text>
        </svg>
      )
    }
    // Mirrored: notch at upper-LEFT (deeper side on right)
    return (
      <svg viewBox="0 0 60 90" className="w-full h-full">
        <path d="M25,5 L55,5 L55,82 L5,82 L5,30 L25,30 Z" fill="#E2E7D8" stroke="#4D5641" strokeWidth="2.5" />
        <text x="40" y="20" textAnchor="middle" fontSize="6" fill="#4D5641" fontWeight="600">REAR</text>
        <text x="30" y="89" textAnchor="middle" fontSize="5.5" fill="#A69C90">STREET</text>
      </svg>
    )
  }
  // p-wall: full-depth spine wall + narrow rear wing (tick = wing depth / notch split)
  if (!mirrored) {
    // Standard: spine on the LEFT, steps on the right
    return (
      <svg viewBox="0 0 60 100" className="w-full h-full">
        <path d="M5,5 L36,5 L36,46 L55,46 L55,95 L5,95 Z" fill="#E2E7D8" stroke="#4D5641" strokeWidth="2.5" />
        <line x1="33" y1="30" x2="40" y2="30" stroke="#4D5641" strokeWidth="1.5" />
        <text x="20" y="19" textAnchor="middle" fontSize="6" fill="#4D5641" fontWeight="600">REAR</text>
        <text x="30" y="99" textAnchor="middle" fontSize="5.5" fill="#A69C90">STREET</text>
      </svg>
    )
  }
  // Mirrored: spine on the RIGHT, steps on the left
  return (
    <svg viewBox="0 0 60 100" className="w-full h-full">
      <path d="M55,5 L24,5 L24,46 L5,46 L5,95 L55,95 Z" fill="#E2E7D8" stroke="#4D5641" strokeWidth="2.5" />
      <line x1="20" y1="30" x2="27" y2="30" stroke="#4D5641" strokeWidth="1.5" />
      <text x="40" y="19" textAnchor="middle" fontSize="6" fill="#4D5641" fontWeight="600">REAR</text>
      <text x="30" y="99" textAnchor="middle" fontSize="5.5" fill="#A69C90">STREET</text>
    </svg>
  )
}

export function Step2Orientation() {
  const { activeFloorData, setMirrored } = useSurveyStore()
  const floor = activeFloorData()
  if (!floor) return null

  // Just records the choice — the surveyor presses Next (footer) to advance.
  const choose = (mirrored: boolean) => setMirrored(mirrored)

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Orientation</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          Is the rear step-out on the left or right when facing the street?
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {[false, true].map(mirrored => (
          <button
            key={String(mirrored)}
            onClick={() => choose(mirrored)}
            className={cn(
              'flex flex-col items-center gap-3 p-5 rounded-2xl border-2 transition-all',
              floor.mirrored === mirrored
                ? 'border-plot-500 bg-plot-50 shadow-sm'
                : 'border-neutral-200 bg-white hover:border-plot-300 hover:bg-plot-50/50',
            )}
          >
            <div className="w-20 h-28">
              <OrientationPreview layout={floor.layout} mirrored={mirrored} />
            </div>
            <div className="text-center">
              <div className={cn('text-sm font-semibold', floor.mirrored === mirrored ? 'text-plot-700' : 'text-neutral-800')}>
                {mirrored ? 'Mirrored' : 'Standard'}
              </div>
              <div className="text-xs text-neutral-500 mt-0.5">
                {mirrored ? 'Step-out on the left rear' : 'Step-out on the right rear'}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}
