import { useSurveyStore } from '@/store/useSurveyStore'
import { cn } from '@/lib/utils'
import type { Layout, BasementType } from '@/types/survey'
import { MapPin, User } from 'lucide-react'
import { AddressMap } from '@/components/AddressMap'

const BASE_FILL = '#D6EAD9'
const BASE_STROKE = '#4A7C59'

/** Small footprint outline for a basement option — rear at top, street at bottom.
 *  English = a front door; Standard = two front windows; None = a plain outline. */
function BasementIcon({ type }: { type: BasementType | 'none' }) {
  const dim = type === 'none'
  return (
    <svg viewBox="0 0 60 80" className="w-full h-full">
      <rect x="6" y="5" width="48" height="65" rx="1" fill={BASE_FILL} stroke={BASE_STROKE} strokeWidth="2.5" opacity={dim ? 0.3 : 1} />
      {type === 'english' && (
        <g stroke={BASE_STROKE} strokeWidth="2" fill="none">
          <rect x="22" y="68.5" width="13" height="3" fill="white" stroke="none" />
          <line x1="22" y1="70" x2="22" y2="59" />
          <path d="M 22 59 A 11 11 0 0 1 33 70" />
        </g>
      )}
      {type === 'standard' && (
        <g stroke={BASE_STROKE} strokeWidth="2.5">
          <rect x="14" y="68.5" width="11" height="3" fill="white" stroke="none" />
          <line x1="14" y1="70" x2="25" y2="70" />
          <rect x="35" y="68.5" width="11" height="3" fill="white" stroke="none" />
          <line x1="35" y1="70" x2="46" y2="70" />
        </g>
      )}
      <text x="30" y="22" textAnchor="middle" fontSize="6.5" fill={dim ? '#94A3B8' : BASE_STROKE} fontWeight="600">REAR</text>
      <text x="30" y="79" textAnchor="middle" fontSize="6" fill="#94A3B8">STREET</text>
    </svg>
  )
}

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
  const { activeSurvey, surveys, setLayout, setAddress, setSurveyorName, setFloorCount, setBasementType } = useSurveyStore()
  const survey = activeSurvey()

  if (!survey) return null

  // Suggestions that work with no internet — every other project's address.
  const pastAddresses = [...new Set(surveys
    .filter(s => s.id !== survey.id)
    .map(s => s.address.replace(/\s+\(restored\)$/, '').trim())
    .filter(a => a.length > 0))]

  // Picking a layout just records the choice — the surveyor presses Next
  // (in the footer) to actually move to the next interface.
  const handleLayout = (layout: Layout) => setLayout(layout)

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Name of the surveyor <span className="text-red-500">*</span></h2>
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
        <h2 className="text-lg font-semibold text-neutral-900">Property Address <span className="text-red-500">*</span></h2>
        <p className="text-sm text-neutral-500 mt-0.5">Enter the property address</p>
        <div className="relative mt-2">
          <MapPin size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            type="text"
            list="plot-past-addresses"
            autoComplete="street-address"
            value={survey.address}
            onChange={e => setAddress(e.target.value)}
            placeholder="e.g. 1234 N Charles St, Baltimore, MD"
            className="w-full border border-neutral-300 rounded-xl pl-9 pr-3 py-2.5 text-sm text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-plot-300 focus:border-plot-400 transition-all bg-white"
          />
          {/* Offline suggestions: addresses already used in other projects on this device */}
          <datalist id="plot-past-addresses">
            {pastAddresses.map(a => <option key={a} value={a} />)}
          </datalist>
        </div>
        <AddressMap address={survey.address} />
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
              ['english',  'English',  'Front door'],
              ['standard', 'Standard', 'Two windows'],
              [undefined,  'None',     'No basement'],
            ] as const).map(([val, label, sub]) => {
              const active = val === undefined ? !survey.hasBasement : survey.basementType === val
              return (
                <button
                  key={label}
                  onClick={() => setBasementType(val)}
                  className={cn('p-2 rounded-xl transition-all border-2 flex flex-col items-center gap-1 text-center',
                    active ? 'border-plot-500 bg-plot-50' : 'border-neutral-200 bg-white hover:border-plot-300')}
                >
                  <div className="w-12 h-16"><BasementIcon type={val ?? 'none'} /></div>
                  <span className={cn('text-sm font-semibold', active ? 'text-plot-700' : 'text-neutral-700')}>{label}</span>
                  <span className="text-[11px] font-normal text-neutral-400 leading-tight">{sub}</span>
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
