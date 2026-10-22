import { useRef, useState } from 'react'
import { X, Trash2 } from 'lucide-react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG } from '@/components/FloorPlanSVG'
import { FtInInput } from '@/components/FtInInput'
import { sideOpeningWalls, sideItemOffsets, sideWallNames, sideOpeningTags, sideWallStartCorner } from '@/lib/openingPresets'
import { ftInToInches, ftInLabel, inchesToFtIn, sideItemsFor } from '@/types/survey'
import type { FloorData, FtIn, OpeningType, SideOpeningItem } from '@/types/survey'
import type { WallSeg } from '@/lib/planUtils'
import { uid, cn } from '@/lib/utils'

const ACCENT = '#5175A9'
/** A gap reads 0" when the openings touch (ftInLabel shows a dash for zero). */
const gapLabel = (inches: number) => (inches > 0 ? ftInLabel(inchesToFtIn(inches)) : '0"')
const DEFAULT_SIZE: Record<OpeningType, { width: FtIn; height: FtIn }> = {
  window: { width: { ft: 3, in: 0 }, height: { ft: 4, in: 0 } },
  door:   { width: { ft: 3, in: 0 }, height: { ft: 6, in: 8 } },
}

type Draft = Omit<SideOpeningItem, 'id' | 'wall'>
/** An opening being dragged: offsets are inches along its wall. */
interface Drag {
  id: string; wall: WallSeg; svg: SVGSVGElement | null
  grab: number; start0: number; start: number; min: number; max: number
  x0: number; y0: number; moved: boolean
}
type Sheet =
  | { mode: 'new'; wall: string; tapIn: number; draft: Draft }
  | { mode: 'edit'; id: string; draft: Draft }

/**
 * Side openings: tap a highlighted side wall to add a window or door, then
 * enter its size. The gaps run along the inside of each wall as a to-scale
 * dimension chain — corner → W1, W1 → W2 … last → far corner — and tapping a
 * gap types it in (the openings move to match). Tapping an opening edits it.
 */
export function SideOpeningsEditor({ fd }: { fd: FloorData }) {
  const { activeSurvey, activeFloor, setSideOpeningItems } = useSurveyStore()
  const survey = activeSurvey()
  const items = survey ? sideItemsFor(survey, activeFloor) : []
  const [sheet, setSheet] = useState<Sheet | null>(null)
  // What a tap on a side wall drops — picked first, above the plan.
  const [placeType, setPlaceType] = useState<OpeningType>('window')
  // A gap from the chain being typed: the gap before opening `id`, or (toEnd)
  // the gap from that last opening out to the far corner.
  const [gapEdit, setGapEdit] = useState<{ id: string; toEnd: boolean; val: FtIn } | null>(null)

  const walls = sideOpeningWalls(fd)
  const names = sideWallNames(walls)
  const offs = sideItemOffsets(items)
  const onWall = (side: string) => items.filter(it => it.wall === side)
  const tagOf = sideOpeningTags(items, walls)

  const editSheet = (it: SideOpeningItem) =>
    setSheet({ mode: 'edit', id: it.id, draft: { type: it.type, width: it.width, height: it.height, gap: it.gap } })

  // ── Drag an opening along its wall ─────────────────────────────────
  // Press and slide: the opening moves between its neighbours (the next one
  // stays where it is); a press without movement is a tap and edits it.
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const alongWall = (wall: WallSeg, svg: SVGSVGElement | null, clientX: number, clientY: number) => {
    const ctm = svg?.getScreenCTM()
    if (!svg || !ctm) return null
    const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse())
    return (p.x - wall.x1) * wall.ux + (p.y - wall.y1) * wall.uy
  }
  const startDrag = (e: React.PointerEvent, it: SideOpeningItem, wall: WallSeg, svg: SVGSVGElement | null) => {
    e.stopPropagation()
    const t = alongWall(wall, svg, e.clientX, e.clientY)
    if (t == null) return
    const list = onWall(it.wall), i = list.findIndex(x => x.id === it.id)
    const prev = list[i - 1], next = list[i + 1]
    const start = offs.get(it.id) ?? 0, width = ftInToInches(it.width)
    const min = prev ? (offs.get(prev.id) ?? 0) + ftInToInches(prev.width) : 0
    const max = (next ? (offs.get(next.id) ?? 0) : wall.len) - width
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    dragRef.current = { id: it.id, wall, svg, grab: t - start, start0: start, start, min, max: Math.max(max, min), x0: e.clientX, y0: e.clientY, moved: false }
    setDrag(dragRef.current)
  }
  const moveDrag = (e: React.PointerEvent) => {
    const d = dragRef.current
    if (!d) return
    if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 5) return
    const t = alongWall(d.wall, d.svg, e.clientX, e.clientY)
    if (t == null) return
    dragRef.current = { ...d, moved: true, start: Math.round(Math.min(Math.max(t - d.grab, d.min), d.max)) }
    setDrag(dragRef.current)
  }
  const endDrag = () => {
    const d = dragRef.current
    dragRef.current = null
    setDrag(null)
    if (!d) return
    const it = items.find(x => x.id === d.id)
    if (!it) return
    if (!d.moved) { editSheet(it); return }
    const delta = d.start - d.start0
    if (!delta) return
    const list = onWall(it.wall), next = list[list.findIndex(x => x.id === it.id) + 1]
    setSideOpeningItems(items.map(x =>
      x.id === it.id ? { ...x, gap: inchesToFtIn(Math.max(ftInToInches(x.gap) + delta, 0)) }
      : x.id === next?.id ? { ...x, gap: inchesToFtIn(Math.max(ftInToInches(x.gap) - delta, 0)) }
      : x))
  }
  // While dragging, draw the opening at its live position.
  const fdView: FloorData = drag?.moved
    ? { ...fd, openings: fd.openings.map(o => o.id === drag.id ? { ...o, offsetFromEdge: inchesToFtIn(drag.start) } : o) }
    : fd
  const liveOffs = drag?.moved ? new Map(offs).set(drag.id, drag.start) : offs

  const openAt = (wall: WallSeg, tapIn: number) => {
    // Tapping an existing opening edits it; anywhere else adds one there.
    const hit = onWall(wall.side).find(it => {
      const s = offs.get(it.id) ?? 0
      return tapIn >= s - 6 && tapIn <= s + ftInToInches(it.width) + 6
    })
    if (hit) { editSheet(hit); return }
    // Anywhere else: drop a window centred on the tap, fitted between its
    // neighbours. Only when there's no room does the panel open instead.
    const list = onWall(wall.side)
    const before = list.filter(it => (offs.get(it.id) ?? 0) < tapIn)
    const last = before[before.length - 1]
    const next = list.find(it => (offs.get(it.id) ?? 0) >= tapIn)
    const prevEnd = last ? (offs.get(last.id) ?? 0) + ftInToInches(last.width) : 0
    const nextStart = next ? (offs.get(next.id) ?? 0) : wall.len
    const width = ftInToInches(DEFAULT_SIZE[placeType].width)
    const start = Math.round(Math.min(Math.max(tapIn - width / 2, prevEnd), nextStart - width))
    const draft: Draft = { type: placeType, ...DEFAULT_SIZE[placeType], gap: inchesToFtIn(Math.max(start - prevEnd, 0)) }
    if (start < prevEnd) { setSheet({ mode: 'new', wall: wall.side, tapIn, draft }); return }
    insert(wall.side, tapIn, draft)
  }

  // Insert in order along the wall; the next opening keeps its place, so its
  // gap shrinks by what the new one now takes up.
  const insert = (wallSide: string, tapIn: number, d: Draft) => {
    const next = onWall(wallSide).find(it => (offs.get(it.id) ?? 0) >= tapIn)
    const item: SideOpeningItem = { id: uid(), wall: wallSide, ...d }
    const taken = ftInToInches(d.gap) + ftInToInches(d.width)
    const list = items.map(it => it.id === next?.id
      ? { ...it, gap: inchesToFtIn(Math.max(ftInToInches(it.gap) - taken, 0)) } : it)
    const at = next ? list.findIndex(it => it.id === next.id) : list.length
    list.splice(at, 0, item)
    setSideOpeningItems(list)
  }

  const save = () => {
    if (!sheet) return
    const d = sheet.draft
    if (sheet.mode === 'edit') {
      setSideOpeningItems(items.map(it => it.id === sheet.id ? { ...it, ...d } : it))
    } else {
      insert(sheet.wall, sheet.tapIn, d)
    }
    setSheet(null)
  }

  // Size typed straight into the list. A width change is taken from the next
  // opening's gap so that one stays where it is.
  const resize = (id: string, patch: Partial<Pick<SideOpeningItem, 'width' | 'height'>>) => {
    const it = items.find(x => x.id === id)
    if (!it) return
    const delta = patch.width ? ftInToInches(patch.width) - ftInToInches(it.width) : 0
    const list = onWall(it.wall), next = list[list.findIndex(x => x.id === id) + 1]
    setSideOpeningItems(items.map(x =>
      x.id === id ? { ...x, ...patch }
      : x.id === next?.id && delta ? { ...x, gap: inchesToFtIn(Math.max(ftInToInches(x.gap) - delta, 0)) }
      : x))
  }

  const remove = (id: string) => {
    // The next opening on the wall stays where it is.
    const gone = items.find(it => it.id === id)
    if (!gone) return
    const sameWall = onWall(gone.wall)
    const next = sameWall[sameWall.findIndex(it => it.id === id) + 1]
    const freed = ftInToInches(gone.gap) + ftInToInches(gone.width)
    setSideOpeningItems(items.filter(it => it.id !== id).map(it => it.id === next?.id
      ? { ...it, gap: inchesToFtIn(ftInToInches(it.gap) + freed) } : it))
    setSheet(null)
  }

  // What a gap is measured from: the opening before it on the wall, or the
  // wall's start corner. For a new one, "before" means before the tap.
  const gapFrom = (wallSide: string, at: { id: string } | { tapIn: number }) => {
    const w = walls.find(x => x.side === wallSide)
    const list = onWall(wallSide)
    const prev = 'id' in at
      ? list[list.findIndex(it => it.id === at.id) - 1]
      : list.filter(it => (offs.get(it.id) ?? 0) < at.tapIn).pop()
    return prev ? `Gap from ${tagOf.get(prev.id)}` : `Gap from the ${w ? sideWallStartCorner(w) : 'corner'}`
  }

  // "Rear corner → W1", "W1 → W2", "W2 → front corner"
  const gapName = (g: { id: string; toEnd: boolean }) => {
    const it = items.find(x => x.id === g.id)
    const w = walls.find(x => x.side === it?.wall)
    if (!it || !w) return 'Gap'
    const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
    if (g.toEnd) return `${tagOf.get(it.id)} → ${w.y1 < w.y2 ? 'front' : 'rear'} corner`
    const list = onWall(it.wall), prev = list[list.findIndex(x => x.id === it.id) - 1]
    return `${prev ? tagOf.get(prev.id) : cap(sideWallStartCorner(w))} → ${tagOf.get(it.id)}`
  }
  // Typing a gap moves that opening (and the ones after it keep their gaps);
  // the far-corner gap sets where the last opening ends.
  const saveGap = () => {
    if (!gapEdit) return
    const it = items.find(x => x.id === gapEdit.id)
    const w = walls.find(x => x.side === it?.wall)
    if (it && w) {
      const gap = gapEdit.toEnd
        ? inchesToFtIn(Math.max(Math.round(w.len - ftInToInches(gapEdit.val) - ftInToInches(it.width) - ((offs.get(it.id) ?? 0) - ftInToInches(it.gap))), 0))
        : gapEdit.val
      setSideOpeningItems(items.map(x => x.id === it.id ? { ...x, gap } : x))
    }
    setGapEdit(null)
  }

  const sheetWall = sheet ? (sheet.mode === 'new' ? sheet.wall : items.find(it => it.id === sheet.id)?.wall ?? '') : ''
  const setDraft = (patch: Partial<Draft>) => setSheet(s => s ? { ...s, draft: { ...s.draft, ...patch } } as Sheet : s)

  return (
    <>
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 flex flex-col gap-3">
        <div>
          <h3 className="text-sm font-semibold text-neutral-900">Place the side openings</h3>
          <p className="text-xs text-neutral-500 mt-0.5">
            Pick window or door, then tap the side wall where it is. Then tap each gap on the plan (from the
            corner, then between openings) to type its measurement; the openings move to scale. Tap an
            opening to change its size. Pinch or use + / − to zoom.
          </p>
        </div>

        {/* 1) what to place  2) tap the wall */}
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-neutral-500">What are you placing?</span>
          <div className="flex bg-neutral-100 rounded-xl p-1 gap-1">
            {(['window', 'door'] as const).map(t => (
              <button key={t} onClick={() => setPlaceType(t)}
                className={cn('flex-1 py-2.5 rounded-lg text-sm font-semibold capitalize transition-all',
                  placeType === t ? 'bg-white text-plot-600 shadow-card' : 'text-neutral-500')}>
                {t}
              </button>
            ))}
          </div>
          <p className="text-xs text-plot-700">Now tap a side wall on the plan to place a {placeType}.</p>
        </div>

        <FloorPlanSVG fd={fdView} onWallClick={openAt} clickableWalls={walls.map(w => w.side)}
          overlay={({ wallList, wallW, textUnit, svgRef }) => (
            <g>
              {/* Drag handles over each opening (a tap edits it) */}
              {items.map(it => {
                const ws = wallList.find(x => x.side === it.wall)
                if (!ws) return null
                const s = liveOffs.get(it.id) ?? 0, w = ftInToInches(it.width), t = wallW * 9
                const ax = ws.x1 + ws.ux * s, ay = ws.y1 + ws.uy * s
                const bx = ws.x1 + ws.ux * (s + w), by = ws.y1 + ws.uy * (s + w)
                const vertical = Math.abs(ws.ux) < 0.05
                return (
                  <rect key={it.id}
                    x={vertical ? ax - t / 2 : Math.min(ax, bx)} y={vertical ? Math.min(ay, by) : ay - t / 2}
                    width={vertical ? t : Math.abs(bx - ax)} height={vertical ? Math.abs(by - ay) : t}
                    fill="transparent" style={{ cursor: 'grab', touchAction: 'none' }}
                    onPointerDown={e => startDrag(e, it, ws, svgRef.current)}
                    onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}
                    onMouseDown={e => e.stopPropagation()} onTouchStart={e => e.stopPropagation()}
                    onClick={e => e.stopPropagation()} />
                )
              })}
              {/* Gap chain inside each wall, to scale: corner → W1, W1 → W2 … last → far corner */}
              {walls.map(w => {
                const ws = wallList.find(x => x.side === w.side)
                const list = onWall(w.side)
                if (!ws || !list.length) return null
                const fs = textUnit * 0.8, th = fs * 1.5, sw = fs * 0.1, tick = fs * 0.4
                const lineD = wallW * 1.5 + fs * 0.5          // into the room, clear of the wall
                const pt = (t: number, d: number) => ({ x: ws.x1 + ws.ux * t + ws.nx * d, y: ws.y1 + ws.uy * t + ws.ny * d })
                // Doors aren't located by a gap — only window ↔ window / corner gaps show.
                const segs: { key: string; a: number; b: number; id: string; toEnd: boolean }[] = []
                let prevEnd = 0, prevDoor = false
                for (const it of list) {
                  const s = liveOffs.get(it.id) ?? 0
                  if (!prevDoor && it.type !== 'door') segs.push({ key: it.id, a: prevEnd, b: s, id: it.id, toEnd: false })
                  prevEnd = s + ftInToInches(it.width)
                  prevDoor = it.type === 'door'
                }
                if (!prevDoor) segs.push({ key: `${w.side}:end`, a: prevEnd, b: ws.len, id: list[list.length - 1].id, toEnd: true })
                return (
                  <g key={`chain-${w.side}`}>
                    {segs.map(sg => {
                      const len = sg.b - sg.a
                      const over = len < -0.5
                      const label = over ? `−${ftInLabel(inchesToFtIn(Math.round(-len)))}` : gapLabel(Math.round(len))
                      const tw = label.length * fs * 0.58 + fs * 0.9
                      const A = pt(sg.a, lineD), B = pt(sg.b, lineD)
                      const C = pt((sg.a + sg.b) / 2, lineD + fs * 0.4 + tw / 2)
                      const color = over ? '#DC2626' : ACCENT
                      const tickAt = (t: number) => {
                        const p1 = pt(t, lineD - tick), p2 = pt(t, lineD + tick)
                        return <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={color} strokeWidth={sw} />
                      }
                      return (
                        <g key={sg.key} style={{ cursor: 'pointer' }}
                          onPointerDown={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()} onTouchStart={e => e.stopPropagation()}
                          onClick={e => {
                            e.stopPropagation()
                            const it = items.find(x => x.id === sg.id)
                            if (it) setGapEdit({ id: sg.id, toEnd: sg.toEnd, val: sg.toEnd ? inchesToFtIn(Math.max(Math.round(len), 0)) : it.gap })
                          }}>
                          <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke={color} strokeWidth={sw} strokeOpacity={0.8} />
                          {tickAt(sg.a)}{tickAt(sg.b)}
                          <rect x={C.x - tw / 2} y={C.y - th / 2} width={tw} height={th} rx={th / 2}
                            fill="white" stroke={color} strokeWidth={sw} />
                          <text x={C.x} y={C.y} textAnchor="middle" dominantBaseline="central" fontSize={fs} fontWeight="700"
                            fontFamily="system-ui,sans-serif" fill={color}>{label}</text>
                        </g>
                      )
                    })}
                  </g>
                )
              })}
              {/* Live gap while dragging */}
              {drag?.moved && (() => {
                const ws = wallList.find(x => x.side === drag.wall.side)
                if (!ws) return null
                const label = `${gapLabel(drag.start - drag.min)} gap`
                const fs = textUnit * 0.9, th = fs * 1.6, tw = label.length * fs * 0.58 + fs
                // Outside the wall, beyond the W1 / D1 tags.
                const d = -(wallW * 2 + textUnit * 2.6 + tw / 2)
                const cx = ws.x1 + ws.ux * drag.start + ws.nx * d, cy = ws.y1 + ws.uy * drag.start + ws.ny * d
                return (
                  <g pointerEvents="none">
                    <rect x={cx - tw / 2} y={cy - th / 2} width={tw} height={th} rx={th / 2} fill="white" stroke={ACCENT} strokeWidth={fs * 0.1} />
                    <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fontSize={fs} fontWeight="700"
                      fontFamily="system-ui,sans-serif" fill={ACCENT}>{label}</text>
                  </g>
                )
              })()}
            </g>
          )}>
          {({ wallList, wallW, textUnit }) => (
            <g pointerEvents="none">
              {/* Highlight the walls that take side openings */}
              {walls.map(w => {
                const ws = wallList.find(x => x.side === w.side)
                return ws && <line key={w.side} x1={ws.x1} y1={ws.y1} x2={ws.x2} y2={ws.y2}
                  stroke={ACCENT} strokeOpacity={0.22} strokeWidth={wallW * 3.2} strokeLinecap="round" />
              })}
              {/* W1 / D1 tags just outside the wall, clear of the door swings */}
              {items.map(it => {
                const ws = wallList.find(x => x.side === it.wall)
                if (!ws) return null
                const mid = (liveOffs.get(it.id) ?? 0) + ftInToInches(it.width) / 2
                const label = tagOf.get(it.id) ?? ''
                const tfs = textUnit * 0.85, th = tfs * 1.5, tw = label.length * tfs * 0.62 + tfs
                const d = -(wallW * 1.6 + tw / 2)
                const cx = ws.x1 + ws.ux * mid + ws.nx * d, cy = ws.y1 + ws.uy * mid + ws.ny * d
                return (
                  <g key={it.id}>
                    <rect x={cx - tw / 2} y={cy - th / 2} width={tw} height={th} rx={th / 2} fill={it.type === 'door' ? '#45423E' : ACCENT} />
                    <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fontSize={tfs} fontWeight="700"
                      fontFamily="system-ui,sans-serif" fill="white">{label}</text>
                  </g>
                )
              })}
            </g>
          )}
        </FloorPlanSVG>

        {/* Openings and gaps, wall by wall (only the walls that have some) */}
        {!items.some(it => walls.some(w => w.side === it.wall)) && (
          <p className="text-xs text-neutral-400 text-center">No side openings yet — tap a side wall on the plan.</p>
        )}
        {walls.filter(w => onWall(w.side).length > 0).map(w => {
          const list = onWall(w.side)
          const used = list.reduce((s, it) => s + ftInToInches(it.gap) + ftInToInches(it.width), 0)
          const rest = Math.round(w.len - used)
          return (
            <div key={w.side} className="rounded-xl border border-neutral-200 overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 bg-neutral-50 border-b border-neutral-200">
                <span className="text-xs font-semibold text-neutral-700">{names.get(w.side)}</span>
                <span className="text-xs text-neutral-500 tabular-nums">{ftInLabel(inchesToFtIn(Math.round(w.len)))}</span>
              </div>
              {list.length === 0 ? (
                <p className="px-3 py-2.5 text-xs text-neutral-400">No openings — tap this wall on the plan to add one.</p>
              ) : (
                <ul className="divide-y divide-neutral-100">
                  {list.map(it => (
                    <li key={it.id} className="px-3 py-2.5 flex flex-col gap-2">
                      <div className="flex items-center gap-3">
                        <button onClick={() => setSheet({ mode: 'edit', id: it.id, draft: { type: it.type, width: it.width, height: it.height, gap: it.gap } })}
                          className="flex-1 min-w-0 flex items-center gap-3 text-left">
                          <span className={cn('shrink-0 min-w-8 text-center text-[11px] font-bold text-white rounded-full px-2 py-0.5',
                            it.type === 'door' ? 'bg-neutral-700' : 'bg-blue-500')}>{tagOf.get(it.id)}</span>
                          <span className="flex-1 min-w-0">
                            <span className="block text-sm font-medium text-neutral-800 capitalize">{it.type}</span>
                            {/* Doors aren't located by a gap — to or from them */}
                            {it.type !== 'door' && list[list.indexOf(it) - 1]?.type !== 'door' && (
                              <span className="block text-xs text-neutral-500">{gapFrom(w.side, { id: it.id })}: {gapLabel(ftInToInches(it.gap))}</span>
                            )}
                          </span>
                        </button>
                        {/* Delete right here — the next opening keeps its place */}
                        <button onClick={() => remove(it.id)} aria-label={`Delete ${tagOf.get(it.id) ?? 'opening'}`}
                          className="shrink-0 p-2.5 -mr-1.5 rounded-lg text-red-400 hover:text-red-600 hover:bg-red-50 transition-colors">
                          <Trash2 size={16} />
                        </button>
                      </div>
                      {/* Size right in the list — no sheet needed */}
                      <div className="flex flex-wrap items-end gap-x-4 gap-y-2 pl-11">
                        <FtInInput compact label="Width" value={it.width} onChange={v => resize(it.id, { width: v })} />
                        <FtInInput compact label="Height" value={it.height} onChange={v => resize(it.id, { height: v })} />
                      </div>
                    </li>
                  ))}
                  {(rest < 0 || list[list.length - 1].type !== 'door') && <li className={cn('px-3 py-2 text-xs', rest < 0 ? 'text-red-600 font-semibold' : 'text-neutral-500')}>
                    {rest < 0
                      ? `Openings run ${ftInLabel(inchesToFtIn(-rest))} past the wall — check the gaps.`
                      : `To the ${w.y1 < w.y2 ? 'front' : 'rear'} corner: ${ftInLabel(inchesToFtIn(rest))}`}
                  </li>}
                </ul>
              )}
            </div>
          )
        })}
      </div>

      {gapEdit && (
        <>
          <div className="fixed inset-0 z-30 bg-black/25" onClick={() => setGapEdit(null)} />
          <div className="fixed bottom-0 left-0 right-0 z-40">
            <div className="bg-white rounded-t-2xl shadow-2xl border-t border-neutral-200 p-4 max-w-2xl mx-auto flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-neutral-900">
                  Gap · {gapName(gapEdit)}
                  <span className="font-normal text-neutral-500"> · {names.get(items.find(x => x.id === gapEdit.id)?.wall ?? '')}</span>
                </span>
                <button onClick={() => setGapEdit(null)} aria-label="Close"><X size={16} className="text-neutral-400" /></button>
              </div>
              <FtInInput label="Measured gap" value={gapEdit.val} onChange={v => setGapEdit(g => g ? { ...g, val: v } : g)} />
              <button onClick={saveGap}
                className="w-full bg-plot-500 hover:bg-plot-600 text-white py-2.5 rounded-xl text-sm font-semibold transition-colors">
                Done
              </button>
            </div>
          </div>
        </>
      )}

      {sheet && (
        <>
          <div className="fixed inset-0 z-30 bg-black/25" onClick={() => setSheet(null)} />
          <div className="fixed bottom-0 left-0 right-0 z-40">
            <div className="bg-white rounded-t-2xl shadow-2xl border-t border-neutral-200 p-4 max-w-2xl mx-auto flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-neutral-900">
                  {sheet.mode === 'new' ? 'Add side opening' : `Edit ${tagOf.get(sheet.id) ?? 'opening'}`}
                  <span className="font-normal text-neutral-500"> · {names.get(sheetWall)}</span>
                </span>
                <button onClick={() => setSheet(null)} aria-label="Close"><X size={16} className="text-neutral-400" /></button>
              </div>

              <div className="flex bg-neutral-100 rounded-xl p-1 gap-1">
                {(['window', 'door'] as const).map(t => (
                  <button key={t}
                    onClick={() => setDraft(sheet.draft.type === t ? {} : { type: t, ...(sheet.mode === 'new' ? DEFAULT_SIZE[t] : {}) })}
                    className={cn('flex-1 py-2 rounded-lg text-sm font-semibold capitalize transition-all',
                      sheet.draft.type === t ? 'bg-white text-plot-600 shadow-card' : 'text-neutral-500')}>
                    {t}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
                <FtInInput compact label="Width" value={sheet.draft.width} onChange={v => setDraft({ width: v })} />
                <FtInInput compact label="Height" value={sheet.draft.height} onChange={v => setDraft({ height: v })} />
              </div>
              {sheet.draft.type !== 'door' && (
                <FtInInput compact label={gapFrom(sheetWall, sheet.mode === 'edit' ? { id: sheet.id } : { tapIn: sheet.tapIn })}
                  value={sheet.draft.gap} onChange={v => setDraft({ gap: v })} />
              )}

              <div className="flex gap-2">
                {sheet.mode === 'edit' && (
                  <button onClick={() => remove(sheet.id)}
                    className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold text-red-600 border border-red-100 hover:bg-red-50">
                    <Trash2 size={15} /> Delete
                  </button>
                )}
                <button onClick={save}
                  className="flex-1 bg-plot-500 hover:bg-plot-600 text-white py-2.5 rounded-xl text-sm font-semibold transition-colors">
                  {sheet.mode === 'new' ? 'Add' : 'Save'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  )
}
