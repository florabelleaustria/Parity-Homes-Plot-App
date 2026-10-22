import { useState } from 'react'
import { X } from 'lucide-react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG } from '@/components/FloorPlanSVG'
import type { PlanCtx } from '@/components/FloorPlanSVG'
import { FtInInput } from '@/components/FtInInput'
import { ftInToInches, ftInLabel } from '@/types/survey'
import type { FloorData, Opening, FtIn } from '@/types/survey'
import type { WallSeg } from '@/lib/planUtils'

const ACCENT = '#5175A9'

interface Props {
  fd: FloorData
  /** Pre-filtered openings to show gap chips for (e.g. all front-wall openings). */
  openings: Opening[]
  /** Zoom the plan in on this wall's room — no pan/zoom needed to reach the chips. */
  cropWall?: 'front' | 'rear'
  /**
   * Include door↔window gaps. Off for the front wall (the entry door sits in
   * the vestibule, so its position is fixed and needs no gap). On for the rear
   * wall, where the door is a free opening that must be located off the window.
   */
  includeDoorGaps?: boolean
  /**
   * Include the window↔corner gaps (default on). Off for the front wall: the
   * door gap and the gap between the windows already locate them.
   */
  cornerGaps?: boolean
  /** Tag each opening (Door / W1 / W2…) and tint it so it reads at a glance. */
  labelOpenings?: boolean
  /** Cap how many gap chips are shown (e.g. 2 = only corner→first and first→second). */
  maxSegments?: number
  /** Drawn after the floor fill but before wall openings (e.g. vestibule partitions). */
  underlay?: (ctx: PlanCtx) => React.ReactNode
  hint?: string
}

export interface Segment { key: string; wall: string; start: number; end: number }

/**
 * Bare-wall stretches that need an on-site measurement. A corner gap is only
 * emitted to a *window* (we never measure corner→door), and only when
 * `cornerGaps` is set. Door↔window gaps are emitted only when `includeDoorGaps` is set.
 */
export function wallSegments(openings: Opening[], wallList: WallSeg[], includeDoorGaps: boolean, cornerGaps = true): Segment[] {
  const byWall = new Map<string, Opening[]>()
  for (const o of openings) byWall.set(o.wall, [...(byWall.get(o.wall) ?? []), o])

  const segments: Segment[] = []
  for (const [wallSide, list] of byWall) {
    const wall = wallList.find(w => w.side === wallSide)
    if (!wall) continue
    const sorted = [...list].sort((a, b) => ftInToInches(a.offsetFromEdge) - ftInToInches(b.offsetFromEdge))
    type Node = { id: string; corner: boolean; isDoor: boolean; start: number; end: number }
    const nodes: Node[] = sorted.map(o => {
      const start = Math.min(ftInToInches(o.offsetFromEdge), wall.len)
      const w = Math.min(Math.max(ftInToInches(o.width), 6), wall.len - start)
      return { id: o.id, corner: false, isDoor: o.type === 'door', start, end: start + w }
    })
    const withCorners: Node[] = [
      { id: 'corner0', corner: true, isDoor: false, start: 0, end: 0 },
      ...nodes,
      { id: 'cornerLen', corner: true, isDoor: false, start: wall.len, end: wall.len },
    ]
    for (let i = 0; i < withCorners.length - 1; i++) {
      const a = withCorners[i], b = withCorners[i + 1]
      if (a.corner && b.corner) continue                         // bare wall, no openings
      if ((a.corner || b.corner) && !cornerGaps) continue
      if (a.corner) { if (b.isDoor) continue }                   // corner → window only
      else if (b.corner) { if (a.isDoor) continue }              // window → corner only
      else if (!includeDoorGaps && (a.isDoor || b.isDoor)) continue  // skip door↔window unless asked
      segments.push({ key: `${wallSide}:${a.id}:${b.id}`, wall: wallSide, start: a.end, end: b.start })
    }
  }
  return segments
}

/**
 * Window numbers per wall, counted outward from the door (W1 = nearest the
 * door), so the last one is always the window beside the side wall. Shared
 * with the PDF so the report labels match what the surveyor tapped.
 */
export function windowNumbers(openings: Opening[], wallList: WallSeg[]): Map<string, number> {
  const winNo = new Map<string, number>()
  const at = (o: Opening) => ftInToInches(o.offsetFromEdge)
  for (const w of wallList) {
    const onWall = openings.filter(o => o.wall === w.side)
    const door = onWall.find(o => o.type === 'door')
    onWall.filter(o => o.type !== 'door')
      .sort((a, b) => door ? Math.abs(at(a) - at(door)) - Math.abs(at(b) - at(door)) : at(a) - at(b))
      .forEach((o, i) => winNo.set(o.id, i + 1))
  }
  return winNo
}

/**
 * Tap-to-edit leader callouts marking bare-wall gaps that need an on-site
 * measurement. Purely an annotation — never moves a drawn opening.
 */
export function OpeningGapPlan({ fd, openings, cropWall, includeDoorGaps = false, cornerGaps = true, labelOpenings = false, maxSegments, underlay, hint }: Props) {
  const { setGapAnnotation } = useSurveyStore()
  const [edit, setEdit] = useState<{ key: string; val: FtIn } | null>(null)

  return (
    <>
      <FloorPlanSVG fd={fd} hint={hint} cropWall={cropWall} fit={!cropWall} underlay={underlay}>
        {(ctx) => {
          const { wallList, shape, wallW, textUnit, cropCalloutRoom } = ctx
          let segments = wallSegments(openings, wallList, includeDoorGaps, cornerGaps)
          if (maxSegments != null) segments = segments.slice(0, maxSegments)
          if (!segments.length && !labelOpenings) return null
          const fs = textUnit
          const pad = shape.pad
          const sw = textUnit * 0.16

          // Opening tags drawn beside the wall (the gap chips sit further out).
          const winNo = labelOpenings ? windowNumbers(openings, wallList) : new Map<string, number>()
          const tags = labelOpenings ? openings.map(o => {
            const wall = wallList.find(w => w.side === o.wall)
            if (!wall) return null
            const start = Math.min(ftInToInches(o.offsetFromEdge), wall.len)
            const w = Math.min(Math.max(ftInToInches(o.width), 6), wall.len - start)
            const mid = start + w / 2
            const isDoor = o.type === 'door'
            const label = isDoor ? 'Door' : `W${winNo.get(o.id) ?? ''}`
            const tfs = fs * 0.9
            const tw = label.length * tfs * 0.62 + tfs * 1.0
            const th = tfs * 1.5
            // Window tags sit just inside the wall; the door's sits just OUTSIDE it,
            // clear of the door swing / vestibule lines (no gap chip starts there).
            const d = (wallW / 2 + th / 2 + sw * 4) * (isDoor ? -1 : 1)
            const cx = wall.x1 + wall.ux * mid + wall.nx * d
            const cy = wall.y1 + wall.uy * mid + wall.ny * d
            return (
              <g key={`tag-${o.id}`} pointerEvents="none">
                {!isDoor && (
                  <line
                    x1={wall.x1 + wall.ux * start} y1={wall.y1 + wall.uy * start}
                    x2={wall.x1 + wall.ux * (start + w)} y2={wall.y1 + wall.uy * (start + w)}
                    stroke={ACCENT} strokeOpacity={0.35} strokeWidth={wallW * 1.6} />
                )}
                <rect x={cx - tw / 2} y={cy - th / 2} width={tw} height={th} rx={th / 2}
                  fill={isDoor ? '#45423E' : ACCENT} />
                <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central"
                  fontSize={tfs} fontWeight="700" fontFamily="system-ui,sans-serif" fill="white">
                  {label}
                </text>
              </g>
            )
          }) : null

          return (
            <>
              {tags}
              {segments.map((seg) => {
                const wall = wallList.find(w => w.side === seg.wall)
                if (!wall) return null
                const mid = (seg.start + seg.end) / 2
                const ax = wall.x1 + wall.ux * mid
                const ay = wall.y1 + wall.uy * mid
                // Leader runs out from the wall. In fit (whole-plan) mode only
                // fitPad = pad*0.66 is available, so shorten the leader to fit.
                const ox = -wall.nx, oy = -wall.ny
                const val = fd.gapAnnotations?.[seg.key]
                const label = val && ftInToInches(val) > 0 ? ftInLabel(val) : 'Gap?'
                const tw = label.length * fs * 0.62 + fs * 1.1
                const th = fs * 1.6
                const dist = cropCalloutRoom != null
                  ? cropCalloutRoom - th / 2
                  : pad * 0.62 - th / 2 - sw * 3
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
