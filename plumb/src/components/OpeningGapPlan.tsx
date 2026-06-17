import { useState } from 'react'
import { X } from 'lucide-react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG } from '@/components/FloorPlanSVG'
import { FtInInput } from '@/components/FtInInput'
import { ftInToInches, ftInLabel } from '@/types/survey'
import type { FloorData, Opening, FtIn } from '@/types/survey'

const ACCENT = '#D4953A'

interface Props {
  fd: FloorData
  /** Pre-filtered openings to show gap chips for (e.g. all front-wall openings). */
  openings: Opening[]
  /** Zoom the plan in on this wall's room — no pan/zoom needed to reach the chips. */
  cropWall?: 'front' | 'rear'
  hint?: string
}

/** Only the outermost opening on each wall gets a corner gap — an opening
 *  sandwiched between two others has no adjacent corner to measure to. */
function cornerOpenings(openings: Opening[]): Opening[] {
  const byWall = new Map<string, Opening[]>()
  for (const o of openings) byWall.set(o.wall, [...(byWall.get(o.wall) ?? []), o])
  const out: Opening[] = []
  for (const list of byWall.values()) {
    const sorted = [...list].sort((a, b) => ftInToInches(a.offsetFromEdge) - ftInToInches(b.offsetFromEdge))
    out.push(sorted[0])
    if (sorted.length > 1) out.push(sorted[sorted.length - 1])
  }
  return out
}

/**
 * Tap-to-edit chips beside each door/window opening, for recording the
 * on-site gap to the nearest corner. Purely an annotation — like the
 * chimney's gap chips, it never moves the drawn opening.
 */
export function OpeningGapPlan({ fd, openings, cropWall, hint }: Props) {
  const { updateOpening } = useSurveyStore()
  const [edit, setEdit] = useState<{ id: string; label: string; val: FtIn } | null>(null)

  const visible = cornerOpenings(openings)
  if (!visible.length) return null

  return (
    <>
      <FloorPlanSVG fd={fd} hint={hint} cropWall={cropWall}>
        {(ctx) => {
          const { wallList, scale, shape } = ctx
          const fs = scale * 0.030
          const pad = shape.pad
          const sw = scale * 0.005

          return (
            <>
              {visible.map((op) => {
                const wall = wallList.find(w => w.side === op.wall)
                if (!wall) return null
                // Match the exact clamps FloorPlanSVG's renderWall() uses, so the
                // leader anchors on the wall at the symbol's true rendered centre.
                const start = Math.min(ftInToInches(op.offsetFromEdge), wall.len)
                const w = Math.min(Math.max(ftInToInches(op.width), 6), wall.len - start)
                const ax = wall.x1 + wall.ux * (start + w / 2)
                const ay = wall.y1 + wall.uy * (start + w / 2)
                // Leader runs straight out from the wall (away from the building),
                // past the outline dimension line, to a callout box near the margin —
                // same idea as the width/length dimension callouts, one per opening.
                const ox = -wall.nx, oy = -wall.ny
                const dist = pad * 0.78
                const cx = ax + ox * dist
                const cy = ay + oy * dist
                const label = op.gap && ftInToInches(op.gap) > 0 ? ftInLabel(op.gap) : 'Gap?'
                const tw = label.length * fs * 0.62 + fs * 1.1
                const th = fs * 1.6

                return (
                  <g key={op.id} style={{ cursor: 'pointer' }}
                    onClick={() => setEdit({
                      id: op.id,
                      label: op.type === 'door' ? 'Door — gap to corner' : 'Window — gap to corner',
                      val: op.gap ?? { ft: 0, in: 0 },
                    })}
                  >
                    <line x1={ax} y1={ay} x2={cx} y2={cy} stroke={ACCENT} strokeWidth={sw} />
                    <circle cx={ax} cy={ay} r={sw * 1.6} fill={ACCENT} />
                    <rect x={cx - tw / 2} y={cy - th / 2} width={tw} height={th} rx={sw * 1.6}
                      fill="white" stroke={ACCENT} strokeWidth={sw} />
                    <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central"
                      fontSize={fs} fontWeight="600" fontFamily="system-ui,sans-serif" fill={ACCENT}>
                      {label}
                    </text>
                  </g>
                )
              })}
            </>
          )
        }}
      </FloorPlanSVG>

      {edit && (
        <>
          <div className="fixed inset-0 z-30 bg-black/20" onClick={() => setEdit(null)} />
          <div className="fixed bottom-0 left-0 right-0 z-40">
            <div className="bg-white rounded-t-2xl shadow-2xl border-t border-neutral-200 p-4 max-w-2xl mx-auto">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-semibold text-neutral-900">{edit.label}</span>
                <button onClick={() => setEdit(null)}><X size={16} className="text-neutral-400" /></button>
              </div>
              <FtInInput
                label="Gap to nearest corner"
                value={edit.val}
                onChange={v => setEdit(e => e ? { ...e, val: v } : null)}
              />
              <button
                onClick={() => { updateOpening(edit.id, { gap: edit.val }); setEdit(null) }}
                className="mt-4 w-full bg-plot-500 hover:bg-plot-600 text-white py-2.5 rounded-xl text-sm font-semibold transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </>
      )}
    </>
  )
}
