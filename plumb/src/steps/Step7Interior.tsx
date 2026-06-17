import { useState } from 'react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG } from '@/components/FloorPlanSVG'
import { FtInInput } from '@/components/FtInInput'
import { ftInToInches, inchesToFtIn, ftInLabel } from '@/types/survey'
import type { FtIn } from '@/types/survey'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

const VEST_C  = '#C27C44'   // orange wall colour
const DOOR_C  = '#D4953A'   // door arc (same as openings step)
const DIM_C   = '#94A3B8'
const ACCENT  = '#D4953A'
const GREEN   = '#2C3E50'

type SelField = 'width' | 'depth'

export function Step7Interior() {
  const { activeFloorData, setVestibule } = useSurveyStore()
  const fd = activeFloorData()
  const [sel, setSel] = useState<SelField | null>(null)
  const [editVal, setEditVal] = useState<FtIn>({ ft: 0, in: 0 })

  if (!fd) return null

  const vestibule = fd.interiorFeatures.vestibule
  const hasVestibule = !!vestibule
  const side = vestibule?.side ?? 'left'

  const handleToggle = (yes: boolean) => {
    if (yes && !hasVestibule)
      setVestibule({ side: 'left', width: inchesToFtIn(36), depth: inchesToFtIn(48) })
    if (!yes && hasVestibule) setVestibule(undefined)
  }

  const openEdit = (field: SelField) => {
    if (!vestibule) return
    setEditVal(vestibule[field])
    setSel(field)
  }

  const applyEdit = () => {
    if (!sel || !vestibule) return
    setVestibule({ ...vestibule, [sel]: editVal })
    setSel(null)
  }

  const setSide = (s: 'left' | 'right') => {
    if (!vestibule) return
    setVestibule({ ...vestibule, side: s })
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Vestibule</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          Mark the front entry vestibule. Tap a dim label to enter measurements.
        </p>
      </div>

      <div className="relative">
        <FloorPlanSVG fd={fd} hint={hasVestibule ? 'Tap Width or Depth to edit' : undefined}>
          {({ W, H, wallW, scale, shape }) => {
            if (!vestibule) return null

            const wIn = ftInToInches(vestibule.width)
            const dIn = ftInToInches(vestibule.depth)
            const vestW = wallW * 0.85
            const inset = wallW / 2

            // INTERIOR vestibule — back wall + side wall INSIDE the building
            const vTop  = H - dIn   // y of back wall (inside building, above front wall)
            // Side wall: the new free wall perpendicular to the front wall
            const sideX = side === 'left' ? wIn : W - wIn
            // Back wall extents (inset from party wall on one side)
            const backX1 = side === 'left' ? inset : sideX
            const backX2 = side === 'left' ? sideX : W - inset

            // Door: centred on back wall, hinge on the party-wall side, arc swings DOWN
            const doorW     = Math.min(wIn * 0.7, 40)
            const vestCx    = (backX1 + backX2) / 2
            const openStart = vestCx - doorW / 2
            const openEnd   = vestCx + doorW / 2
            // Hinge on party-wall side: left → openStart; right → openEnd
            const hingeX    = side === 'left' ? openStart : openEnd
            const arcEndX   = side === 'left' ? openEnd   : openStart
            const leafTipY  = vTop - doorW   // leaf swings UP into main room
            // Arc centred on the hinge so the leaf sweeps up into the main room.
            const sweep: 0 | 1 = side === 'left' ? 0 : 1

            const fs = scale * 0.04

            const Chip = (field: SelField, cx: number, cy: number) => {
              const v = vestibule[field]
              const empty = ftInToInches(v) <= 0
              const lbl = empty ? (field === 'width' ? 'Width +' : 'Depth +') : ftInLabel(v)
              const tw = lbl.length * fs * 0.60 + fs * 0.9
              const th = fs * 1.65
              return (
                <g key={field} style={{ cursor: 'pointer' }} onClick={() => openEdit(field)}>
                  <rect x={cx - tw / 2} y={cy - th / 2} width={tw} height={th} rx={th / 2}
                    fill={empty ? GREEN : 'white'} stroke={empty ? GREEN : DIM_C} strokeWidth={fs * 0.07} />
                  <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central"
                    fontSize={fs} fontWeight="700" fontFamily="system-ui,sans-serif"
                    fill={empty ? 'white' : ACCENT}>{lbl}</text>
                </g>
              )
            }

            return (
              <>
                {/* Vestibule fill — interior corner of the building */}
                <rect
                  x={side === 'left' ? inset : sideX}
                  y={vTop}
                  width={side === 'left' ? sideX - inset : (W - inset) - sideX}
                  height={H - vTop - inset}
                  fill="#FEF3E2" stroke="none" opacity={0.9}
                />

                {/* Back wall — separates vestibule from main room; split around door */}
                <line x1={backX1} y1={vTop} x2={openStart} y2={vTop}
                  stroke={VEST_C} strokeWidth={vestW} strokeLinecap="butt" />
                <line x1={openEnd} y1={vTop} x2={backX2} y2={vTop}
                  stroke={VEST_C} strokeWidth={vestW} strokeLinecap="butt" />

                {/* Side wall — perpendicular to front wall, inset from front */}
                <line x1={sideX} y1={vTop} x2={sideX} y2={H - inset}
                  stroke={VEST_C} strokeWidth={vestW} strokeLinecap="butt" />

                {/* Door leaf — hinge at party-wall side, swings DOWN into vestibule */}
                <line x1={hingeX} y1={vTop} x2={hingeX} y2={leafTipY}
                  stroke={DOOR_C} strokeWidth={Math.max(vestW * 0.3, 1.5)} strokeLinecap="round" />

                {/* Door arc — quarter circle inside vestibule */}
                <path d={`M ${hingeX} ${leafTipY} A ${doorW} ${doorW} 0 0 ${sweep} ${arcEndX} ${vTop}`}
                  fill="none" stroke={DOOR_C} strokeWidth={Math.max(vestW * 0.22, 1)}
                  strokeDasharray={`${doorW * 0.14} ${doorW * 0.09}`} />

                {/* Width chip: above back wall */}
                {Chip('width', vestCx, vTop - shape.pad * 0.24)}
                {/* Depth chip: outside the side wall */}
                {Chip('depth',
                  side === 'left' ? sideX + shape.pad * 0.24 : sideX - shape.pad * 0.24,
                  vTop + dIn / 2
                )}
              </>
            )
          }}
        </FloorPlanSVG>

        {/* Dim edit sheet */}
        {sel && vestibule && (
          <>
            <div className="fixed inset-0 z-30 bg-black/20" onClick={() => setSel(null)} />
            <div className="fixed bottom-0 left-0 right-0 z-40">
              <div className="bg-white rounded-t-2xl shadow-2xl border-t border-neutral-200 p-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-semibold text-neutral-900">
                    Vestibule {sel === 'width' ? 'Width' : 'Depth'}
                  </span>
                  <button onClick={() => setSel(null)} className="text-neutral-400 hover:text-neutral-700"><X size={16} /></button>
                </div>
                <FtInInput
                  label={sel === 'width' ? 'Width along front wall' : 'Depth into building'}
                  value={editVal} onChange={setEditVal}
                />
                <button onClick={applyEdit}
                  className="mt-4 w-full bg-plot-500 hover:bg-plot-600 text-white py-2.5 rounded-xl text-sm font-semibold transition-colors">
                  Done
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Yes / No + side toggle */}
      <div className="flex flex-col gap-3">
        <div>
          <h3 className="text-sm font-semibold text-neutral-800 mb-2">Front Vestibule</h3>
          <div className="flex gap-2">
            {(['Yes', 'No'] as const).map(lbl => {
              const isYes = lbl === 'Yes'
              const active = isYes ? hasVestibule : !hasVestibule
              return (
                <button key={lbl} onClick={() => handleToggle(isYes)}
                  className={cn('flex-1 py-2.5 rounded-xl text-sm font-semibold transition-all border-2',
                    active ? 'border-plot-500 bg-plot-50 text-plot-700'
                           : 'border-neutral-200 bg-white text-neutral-600 hover:border-plot-300')}>
                  {lbl}
                </button>
              )
            })}
          </div>
        </div>

        {hasVestibule && (
          <div>
            <h3 className="text-sm font-semibold text-neutral-800 mb-2">Corner</h3>
            <div className="flex gap-2">
              {(['left', 'right'] as const).map(s => (
                <button key={s} onClick={() => setSide(s)}
                  className={cn('flex-1 py-2 rounded-xl text-sm font-semibold capitalize transition-all border-2',
                    side === s ? 'border-plot-500 bg-plot-50 text-plot-700'
                               : 'border-neutral-200 bg-white text-neutral-600 hover:border-plot-300')}>
                  {s} corner
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
