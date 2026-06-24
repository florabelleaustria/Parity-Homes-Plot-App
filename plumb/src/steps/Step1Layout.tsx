import { useSurveyStore } from '@/store/useSurveyStore'
import { cn } from '@/lib/utils'
import type { Layout } from '@/types/survey'
import { MapPin, User } from 'lucide-react'

const LAYOUTS: { id: Layout; label: string; desc: string }[] = [
  { id: 'flatback', label: 'Flatback', desc: 'Rectangular footprint, straight rear wall' },
  { id: 'l-wall', label: 'L-Wall', desc: 'One rear step-out, L-shaped footprint' },
  { id: 'p-wall', label: 'P-Wall', desc: 'Two rear step-outs, complex rear wall' },
]

function LayoutIcon({ layout }: { layout: Layout }) {
  // REAR wall at top (y=5), STREET at bottom
  if (layout === 'flatback') {
    return (
      <svg viewBox="0 0 60 80" className="w-full h-full">
        <rect x="5" y="5" width="50" height="65" fill="#D6EAD9" stroke="#4A7C59" strokeWidth="2.5" rx="1" />
        <text x="30" y="26" textAnchor="middle" fontSize="7" fill="#4A7C59" fontWeight="600">REAR</text>
        <text x="30" y="80" textAnchor="middle" fontSize="6" fill="#94A3B8">STREET</text>
      </svg>
    )
  }
  if (layout === 'l-wall') {
    // notch cut from upper-RIGHT corner (rear side)
    return (
      <svg viewBox="0 0 60 90" className="w-full h-full">
        <path d="M5,5 L35,5 L35,30 L55,30 L55,82 L5,82 Z" fill="#D6EAD9" stroke="#4A7C59" strokeWidth="2.5" />
        <text x="22" y="20" textAnchor="middle" fontSize="7" fill="#4A7C59" fontWeight="600">REAR</text>
        <text x="30" y="90" textAnchor="middle" fontSize="6" fill="#94A3B8">STREET</text>
      </svg>
    )
  }
  // p-wall: full-depth left spine, narrow rear wing, right side steps out to full width
  return (
    <svg viewBox="0 0 60 100" className="w-full h-full">
      <path d="M5,5 L36,5 L36,30 L22,30 L22,46 L55,46 L55,95 L5,95 Z" fill="#D6EAD9" stroke="#4A7C59" strokeWidth="2.5" />
      <text x="20" y="20" textAnchor="middle" fontSize="6" fill="#4A7C59" fontWeight="600">REAR</text>
      <text x="30" y="99" textAnchor="middle" fontSize="6" fill="#94A3B8">STREET</text>
    </svg>
  )
}

export function Step1Layout() {
  const { activeSurvey, setLayout, setAddress, setSurveyorName, setFloorCount, setBasementType, nextStep } = useSurveyStore()
  const survey = activeSurvey()

  if (!survey) return null

  const handleLayout = (layout: Layout) => {
    setLayout(layout)
    setTimeout(nextStep, 200)
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">What is your name?</h2>
        <p className="text-sm text-neutral-500 mt-0.5">Who is carrying out this survey?</p>
        <div className="relative mt-2">
          <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            type="text"
            value={survey.surveyorName ?? ''}
            onChange={e => setSurveyorName(e.target.value)}
            placeholder="e.g. Marvin, Mr. Fred"
            className="w-full border border-neutral-300 rounded-xl pl-9 pr-3 py-2.5 text-sm text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-plot-300 focus:border-plot-400 transition-all bg-white"
          />
        </div>
      </div>

      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Property Address</h2>
        <p className="text-sm text-neutral-500 mt-0.5">Enter the property address</p>
        <div className="relative mt-2">
          <MapPin size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            type="text"
            value={survey.address}
            onChange={e => setAddress(e.target.value)}
            placeholder="e.g. 1234 N Charles St, Baltimore, MD"
            className="w-full border border-neutral-300 rounded-xl pl-9 pr-3 py-2.5 text-sm text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-plot-300 focus:border-plot-400 transition-all bg-white"
          />
        </div>
      </div>

      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Structure</h2>
        <p className="text-sm text-neutral-500 mt-0.5">How many floors, and is there a basement?</p>
        <div className="mt-3">
          <label className="text-xs font-medium text-neutral-600">Above-grade floors</label>
          <div className="flex gap-2 mt-1">
            {([2, 3] as const).map(n => (
              <button
                key={n}
                onClick={() => setFloorCount(n)}
                className={cn('flex-1 py-2 rounded-xl text-sm font-semibold transition-all border-2',
                  survey.floorCount === n ? 'border-plot-500 bg-plot-50 text-plot-700' : 'border-neutral-200 bg-white text-neutral-600 hover:border-plot-300')}
              >
                {n} Floors
              </button>
            ))}
          </div>
        </div>
        <div className="mt-3">
          <label className="text-xs font-medium text-neutral-600">Basement</label>
          <div className="grid grid-cols-3 gap-2 mt-1">
            {([
              ['english',  'English',  'Street-level'],
              ['standard', 'Standard', 'Below grade'],
              [undefined,  'No',       'None'],
            ] as const).map(([val, label, sub]) => {
              const active = val === undefined ? !survey.hasBasement : survey.basementType === val
              return (
                <button
                  key={label}
                  onClick={() => setBasementType(val)}
                  className={cn('py-2 px-1 rounded-xl text-sm font-semibold transition-all border-2 flex flex-col items-center',
                    active ? 'border-plot-500 bg-plot-50 text-plot-700' : 'border-neutral-200 bg-white text-neutral-600 hover:border-plot-300')}
                >
                  {label}
                  <span className="text-[11px] font-normal opacity-70">{sub}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Select Layout</h2>
        <p className="text-sm text-neutral-500 mt-0.5">Choose the rear wall configuration of the property</p>
        <div className="grid grid-cols-3 gap-3 mt-3">
          {LAYOUTS.map(({ id, label, desc }) => (
            <button
              key={id}
              onClick={() => handleLayout(id)}
              className={cn(
                'flex flex-col items-center gap-2 p-4 rounded-2xl border-2 transition-all text-left',
                survey.layout === id
                  ? 'border-plot-500 bg-plot-50 shadow-sm'
                  : 'border-neutral-200 bg-white hover:border-plot-300 hover:bg-plot-50/50',
              )}
            >
              <div className="w-16 h-20">
                <LayoutIcon layout={id} />
              </div>
              <div>
                <div className={cn('text-sm font-semibold', survey.layout === id ? 'text-plot-700' : 'text-neutral-800')}>
                  {label}
                </div>
                <div className="text-xs text-neutral-500 mt-0.5 leading-snug">{desc}</div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
