import { useState } from 'react'
import { X } from 'lucide-react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG } from '@/components/FloorPlanSVG'
import { FtInInput } from '@/components/FtInInput'
import { ftInToInches, ftInLabel } from '@/types/survey'
import type { FloorData, Opening, FtIn } from '@/types/survey'
import type { WallSeg } from '@/lib/planUtils'

const ACCENT = '#D4953A'

interface Props {
  fd: FloorData
  /** Pre-filtered openings to show gap chips for (e.g. all front-wall openings). */
  openings: Opening[]
  /** Zoom the plan in on this wall's room — no pan/zoom needed to reach the chips. */
  cropWall?: 'front' | 'rear'
  hint?: string
}

interface Segment { key: string; wall: string; start: number; end: number }

/**
 * A door's position is fixed by construction (vestibule offset, jamb), so it
 * never needs a corner-gap check. Only the bare-wall stretches between
 * windows — and between the outermost window and its nearest corner — need
 * an on-site measurement, since nothing else pins those down.
 */
function wallSegments(openings: Opening[], wallList: WallSeg[]): Segment[] {
  const byWall = new Map<string, Opening[]>()
  for (const o of openings) byWall.set(o.wall, [...(byWall.get(o.wall) ?? []), o])

  const segments: Segment[] = []
  for (const [wallSide, list] of byWall) {
    const wall = wallList.find(w => w.side === wallSide)
    if (!wall) continue
    const sorted = [...list].sort((a, b) => ftInToInches(a.offsetFromEdge) - ftInToInches(b.offsetFromEdge))
    type Node = { id: string; isDoor: boolean; start: number; end: number }
    const nodes: Node[] = sorted.map(o => {
      const start = Math.min(ftInToInches(o.offsetFromEdge), wall.len)
      const w = Math.min(Math.max(ftInToInches(o.width), 6), wall.len - start)
      return { id: o.id, isDoor: o.type === 'door', start, end: start + w }
    })
    const withCorners: Node[] = [
      { id: 'corner0', isDoor: false, start: 0, end: 0 },
      ...nodes,
      { id: 'cornerLen', isDoor: false, start: wall.len, end: wall.len },
    ]
    for (let i = 0; i < withCorners.length - 1; i++) {
      const a = withCorners[i], b = withCorners[i + 1]
      if (a.isDoor || b.isDoor) continue
      if (a.id === 'corner0' && b.id === 'cornerLen') continue   // no openings at all on this wall
      segments.push({ key: `${wallSide}:${a.id}:${b.id}`, wall: wallSide, start: a.end, end: b.start })
    }
  }
  return segments
}

/**
 * Tap-to-edit leader callouts marking bare-wall gaps that need an on-site
 * measurement — between consecutive windows, and from the outermost window
 * to its nearest corner. Doors are excluded (their position is fixed by
 * construction). Purely an annotation — never moves a drawn opening.
 */
export function OpeningGapPlan({ fd, openings, cropWall, hint }: Props) {
  const { setGapAnnotation } = useSurveyStore()
  const [edit, setEdit] = useState<{ key: string; val: FtIn } | null>(null)

  return (
    <>
      <FloorPlanSVG fd={fd} hint={hint} cropWall={cropWall}>
        {(ctx) => {
          const { wallList, scale, shape } = ctx
          const segments = wallSegments(openings, wallList)
          if (!segments.length) return null
          const fs = scale * 0.030
          const pad = shape.pad
          const sw = scale * 0.005

          return (
            <>
              {segments.map((seg) => {
                const wall = wallList.find(w => w.side === seg.wall)
                if (!wall) return null
                const mid = (seg.start + seg.end) / 2
                const ax = wall.x1 + wall.ux * mid
                const ay = wall.y1 + wall.uy * mid
                // Leader runs straight out from the wall (away from the building),
                // past the outline dimension line, to a callout box near the margin.
                const ox = -wall.nx, oy = -wall.ny
                const val = fd.gapAnnotations?.[seg.key]
                const label = val && ftInToInches(val) > 0 ? ftInLabel(val) : 'Gap?'
                const tw = label.length * fs * 0.62 + fs * 1.1
                const th = fs * 1.6
                // Push past the dimension-line labels, but stop short of the
                // crop margin so the callout box never clips off-screen.
                const dist = pad - th / 2 - sw * 3
                const cx = ax + ox * dist
                const cy = ay + oy * dist

                return (
                  <g key={seg.key} style={{ cursor: 'pointer' }}
                    onClick={() => setEdit({ key: seg.key, val: val ?? { ft: 0, in: 0 } })}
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
                <span className="text-sm font-semibold text-neutral-900">Gap measurement</span>
                <button onClick={() => setEdit(null)}><X size={16} className="text-neutral-400" /></button>
              </div>
              <FtInInput
                label="Measured gap"
                value={edit.val}
                onChange={v => setEdit(e => e ? { ...e, val: v } : null)}
              />
              <button
                onClick={() => { setGapAnnotation(edit.key, edit.val); setEdit(null) }}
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
