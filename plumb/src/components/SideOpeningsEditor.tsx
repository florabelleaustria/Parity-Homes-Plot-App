import { useState } from 'react'
import { X, Trash2 } from 'lucide-react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG } from '@/components/FloorPlanSVG'
import { FtInInput } from '@/components/FtInInput'
import { sideOpeningWalls, sideItemOffsets, sideWallNames, sideOpeningTags, sideWallStartCorner } from '@/lib/openingPresets'
import { ftInToInches, ftInLabel, inchesToFtIn } from '@/types/survey'
import type { FloorData, FtIn, OpeningType, SideOpeningItem } from '@/types/survey'
import type { WallSeg } from '@/lib/planUtils'
import { uid, cn } from '@/lib/utils'

const ACCENT = '#5175A9'
const DEFAULT_SIZE: Record<OpeningType, { width: FtIn; height: FtIn }> = {
  window: { width: { ft: 3, in: 0 }, height: { ft: 4, in: 0 } },
  door:   { width: { ft: 3, in: 0 }, height: { ft: 6, in: 8 } },
}

type Draft = Omit<SideOpeningItem, 'id' | 'wall'>
type Sheet =
  | { mode: 'new'; wall: string; tapIn: number; draft: Draft }
  | { mode: 'edit'; id: string; draft: Draft }

/**
 * Side openings on the rear bump-out: tap a highlighted side wall to add a
 * window or door, then enter its size and its gap from the previous opening
 * (or the corner). Tapping an existing opening edits it. The gaps are listed
 * under the plan rather than as chips on it, so short walls never crowd.
 */
export function SideOpeningsEditor({ fd }: { fd: FloorData }) {
  const { activeSurvey, setSideOpeningItems, setOpenSideWalls } = useSurveyStore()
  const items = activeSurvey()?.sideOpeningItems ?? []
  const openSides = activeSurvey()?.openSideWalls ?? []
  const [sheet, setSheet] = useState<Sheet | null>(null)

  const walls = sideOpeningWalls(fd, openSides)
  const names = sideWallNames(walls)
  const offs = sideItemOffsets(items)
  const onWall = (side: string) => items.filter(it => it.wall === side)
  const tagOf = sideOpeningTags(items, walls)

  const openAt = (wall: WallSeg, tapIn: number) => {
    // Tapping an existing opening edits it; anywhere else adds one there.
    const hit = onWall(wall.side).find(it => {
      const s = offs.get(it.id) ?? 0
      return tapIn >= s - 6 && tapIn <= s + ftInToInches(it.width) + 6
    })
    if (hit) { setSheet({ mode: 'edit', id: hit.id, draft: { type: hit.type, width: hit.width, height: hit.height, gap: hit.gap } }); return }
    const before = onWall(wall.side).filter(it => (offs.get(it.id) ?? 0) < tapIn)
    const last = before[before.length - 1]
    const prevEnd = last ? (offs.get(last.id) ?? 0) + ftInToInches(last.width) : 0
    setSheet({ mode: 'new', wall: wall.side, tapIn, draft: { type: 'window', ...DEFAULT_SIZE.window, gap: inchesToFtIn(Math.max(Math.round(tapIn - prevEnd), 0)) } })
  }

  const save = () => {
    if (!sheet) return
    const d = sheet.draft
    if (sheet.mode === 'edit') {
      setSideOpeningItems(items.map(it => it.id === sheet.id ? { ...it, ...d } : it))
    } else {
      // Insert in order along the wall; the next opening keeps its place, so
      // its gap shrinks by what the new one now takes up.
      const sameWall = onWall(sheet.wall)
      const next = sameWall.find(it => (offs.get(it.id) ?? 0) >= sheet.tapIn)
      const item: SideOpeningItem = { id: uid(), wall: sheet.wall, ...d }
      const taken = ftInToInches(d.gap) + ftInToInches(d.width)
      const list = items.map(it => it.id === next?.id
        ? { ...it, gap: inchesToFtIn(Math.max(ftInToInches(it.gap) - taken, 0)) } : it)
      const at = next ? list.findIndex(it => it.id === next.id) : list.length
      list.splice(at, 0, item)
      setSideOpeningItems(list)
    }
    setSheet(null)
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

  const sheetWall = sheet ? (sheet.mode === 'new' ? sheet.wall : items.find(it => it.id === sheet.id)?.wall ?? '') : ''
  const setDraft = (patch: Partial<Draft>) => setSheet(s => s ? { ...s, draft: { ...s.draft, ...patch } } as Sheet : s)

  return (
    <>
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 flex flex-col gap-3">
        <div>
          <h3 className="text-sm font-semibold text-neutral-900">Place the side openings</h3>
          <p className="text-xs text-neutral-500 mt-0.5">
            Tap a highlighted side wall where a window or door is, then enter its size and gap.
            Tap one again to change it. Pinch or use + / − to zoom.
          </p>
        </div>
        {/* Party walls: rowhouse side walls are shared, so only the bump-out's
            sides take openings — unless a side is open (end of row, detached). */}
        <div className="rounded-xl bg-neutral-50 border border-neutral-200 px-3 py-2.5 flex flex-col gap-2">
          <p className="text-xs text-neutral-600">
            Is a full side wall <span className="font-semibold">not</span> a party wall (end of row, detached, open lot)?
            Turn it on to place openings along it too.
          </p>
          <div className="flex gap-2">
            {(['left', 'right'] as const).map(side => {
              const on = openSides.includes(side)
              const n = items.filter(it => it.wall === side).length
              return (
                <button key={side}
                  onClick={() => {
                    if (on && n && !confirm(`Remove the ${n} opening${n > 1 ? 's' : ''} on the ${side} side wall?`)) return
                    setOpenSideWalls(on ? openSides.filter(x => x !== side) : [...openSides, side])
                  }}
                  className={cn('flex-1 py-2 rounded-lg border text-sm font-semibold capitalize transition-all',
                    on ? 'border-plot-500 bg-plot-50 text-plot-800' : 'border-neutral-200 bg-white text-neutral-600')}>
                  {side} side open
                </button>
              )
            })}
          </div>
        </div>

        <FloorPlanSVG fd={fd} onWallClick={openAt} clickableWalls={walls.map(w => w.side)}>
          {({ wallList, wallW, textUnit }) => (
            <g pointerEvents="none">
              {/* Highlight the walls that take side openings */}
              {walls.map(w => {
                const ws = wallList.find(x => x.side === w.side)
                return ws && <line key={w.side} x1={ws.x1} y1={ws.y1} x2={ws.x2} y2={ws.y2}
                  stroke={ACCENT} strokeOpacity={0.22} strokeWidth={wallW * 3.2} strokeLinecap="round" />
              })}
              {/* W1 / D1 tags just inside the wall */}
              {items.map(it => {
                const ws = wallList.find(x => x.side === it.wall)
                if (!ws) return null
                const mid = (offs.get(it.id) ?? 0) + ftInToInches(it.width) / 2
                const label = tagOf.get(it.id) ?? ''
                const tfs = textUnit * 0.85, th = tfs * 1.5, tw = label.length * tfs * 0.62 + tfs
                const d = wallW * 1.6 + tw / 2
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

        {/* Openings and gaps, wall by wall */}
        {walls.map(w => {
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
                    <li key={it.id}>
                      <button onClick={() => setSheet({ mode: 'edit', id: it.id, draft: { type: it.type, width: it.width, height: it.height, gap: it.gap } })}
                        className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-neutral-50">
                        <span className={cn('shrink-0 min-w-8 text-center text-[11px] font-bold text-white rounded-full px-2 py-0.5',
                          it.type === 'door' ? 'bg-neutral-700' : 'bg-blue-500')}>{tagOf.get(it.id)}</span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-medium text-neutral-800 capitalize">
                            {it.type} · {ftInLabel(it.width)} × {ftInLabel(it.height)}
                          </span>
                          <span className="block text-xs text-neutral-500">{gapFrom(w.side, { id: it.id })}: {ftInLabel(it.gap)}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                  <li className={cn('px-3 py-2 text-xs', rest < 0 ? 'text-red-600 font-semibold' : 'text-neutral-500')}>
                    {rest < 0
                      ? `Openings run ${ftInLabel(inchesToFtIn(-rest))} past the wall — check the gaps.`
                      : `To the ${w.y1 < w.y2 ? 'front' : 'rear'} corner: ${ftInLabel(inchesToFtIn(rest))}`}
                  </li>
                </ul>
              )}
            </div>
          )
        })}
      </div>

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
              <FtInInput compact label={gapFrom(sheetWall, sheet.mode === 'edit' ? { id: sheet.id } : { tapIn: sheet.tapIn })}
                value={sheet.draft.gap} onChange={v => setDraft({ gap: v })} />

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
