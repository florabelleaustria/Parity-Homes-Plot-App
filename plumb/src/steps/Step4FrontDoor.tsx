import { useSurveyStore } from '@/store/useSurveyStore'
import type { OpeningSide } from '@/types/survey'
import { cn } from '@/lib/utils'

const WALL_C  = '#2C3E50'
const FILL_C  = '#F7F2E8'
const ACCENT  = '#D4953A'

// Top-down plan schematic of the front wall showing door + 2 windows
function FrontWallSchematic({ doorSide }: { doorSide: OpeningSide }) {
  const W = 180, roomH = 60, wallT = 10, totalH = roomH + wallT
  // Proportional sizes
  const doorW = 30, winW = 20, margin = 14, gap = 10

  let doorX: number, win1X: number, win2X: number
  if (doorSide === 'left') {
    doorX = margin
    win1X = W - margin - winW - gap - winW
    win2X = W - margin - winW
  } else {
    win1X = margin
    win2X = margin + winW + gap
    doorX = W - margin - doorW
  }

  const wallY = roomH  // top of front wall bar

  // Window rectangle corners helper (wall runs horizontally, nx = upward = -y)
  const half = wallT / 2
  const winRect = (x: number) => ({
    ax: x,        ay: wallY - half,
    bx: x + winW, by: wallY - half,
    cx: x + winW, cy: wallY + half,
    dx: x,        dy: wallY + half,
  })

  // Erase segments for openings in the wall bar
  const erasedSegs: Array<{ x: number; w: number }> = [
    { x: doorX, w: doorW },
    { x: win1X, w: winW },
    { x: win2X, w: winW },
  ]

  // Wall bar solid segments
  const wallSegs: Array<{ x1: number; x2: number }> = []
  const sorted = [...erasedSegs].sort((a, b) => a.x - b.x)
  let cur = 0
  for (const seg of sorted) {
    if (seg.x > cur) wallSegs.push({ x1: cur, x2: seg.x })
    cur = seg.x + seg.w
  }
  if (cur < W) wallSegs.push({ x1: cur, x2: W })

  // Door arc (swings into room = upward in this view)
  const arcD = doorSide === 'left'
    ? `M ${doorX} ${wallY} L ${doorX} ${wallY - doorW} A ${doorW} ${doorW} 0 0 1 ${doorX + doorW} ${wallY}`
    : `M ${doorX + doorW} ${wallY} L ${doorX + doorW} ${wallY - doorW} A ${doorW} ${doorW} 0 0 0 ${doorX} ${wallY}`

  const r1 = winRect(win1X)
  const r2 = winRect(win2X)
  const wsw = 0.8

  return (
    <svg viewBox={`0 0 ${W} ${totalH + 10}`} className="w-full h-full" shapeRendering="geometricPrecision">
      {/* Room interior */}
      <rect x={0} y={0} width={W} height={roomH} fill={FILL_C} />

      {/* Wall solid segments */}
      {wallSegs.map((s, i) => (
        <rect key={i} x={s.x1} y={wallY} width={s.x2 - s.x1} height={wallT} fill={WALL_C} />
      ))}

      {/* Door symbol */}
      <rect x={doorX} y={wallY} width={doorW} height={wallT} fill="white" />
      <path d={arcD} fill="none" stroke={ACCENT} strokeWidth={1.1} strokeDasharray="3 2" />
      <line
        x1={doorSide === 'left' ? doorX : doorX + doorW}
        y1={wallY}
        x2={doorSide === 'left' ? doorX : doorX + doorW}
        y2={wallY - doorW}
        stroke={ACCENT} strokeWidth={1.5} strokeLinecap="round"
      />

      {/* Window 1 — rectangular frame + X hatch */}
      <rect x={win1X} y={wallY} width={winW} height={wallT} fill="white" />
      <path d={`M ${r1.ax} ${r1.ay} L ${r1.bx} ${r1.by} L ${r1.cx} ${r1.cy} L ${r1.dx} ${r1.dy} Z`}
        fill="white" stroke={WALL_C} strokeWidth={wsw} />
      <line x1={r1.ax} y1={r1.ay} x2={r1.cx} y2={r1.cy} stroke={WALL_C} strokeWidth={wsw * 0.65} opacity={0.5} />
      <line x1={r1.bx} y1={r1.by} x2={r1.dx} y2={r1.dy} stroke={WALL_C} strokeWidth={wsw * 0.65} opacity={0.5} />

      {/* Window 2 */}
      <rect x={win2X} y={wallY} width={winW} height={wallT} fill="white" />
      <path d={`M ${r2.ax} ${r2.ay} L ${r2.bx} ${r2.by} L ${r2.cx} ${r2.cy} L ${r2.dx} ${r2.dy} Z`}
        fill="white" stroke={WALL_C} strokeWidth={wsw} />
      <line x1={r2.ax} y1={r2.ay} x2={r2.cx} y2={r2.cy} stroke={WALL_C} strokeWidth={wsw * 0.65} opacity={0.5} />
      <line x1={r2.bx} y1={r2.by} x2={r2.dx} y2={r2.dy} stroke={WALL_C} strokeWidth={wsw * 0.65} opacity={0.5} />

      {/* Labels */}
      <text x={doorX + doorW / 2} y={wallY - 3} textAnchor="middle" fontSize="7" fill={ACCENT} fontWeight="700">D</text>
      <text x={win1X + winW / 2} y={wallY - 3} textAnchor="middle" fontSize="6" fill={WALL_C} opacity={0.5}>W</text>
      <text x={win2X + winW / 2} y={wallY - 3} textAnchor="middle" fontSize="6" fill={WALL_C} opacity={0.5}>W</text>

      {/* Street label */}
      <text x={W / 2} y={totalH + 8} textAnchor="middle" fontSize="6.5" fill="#94A3B8" letterSpacing="0.5">STREET FRONT</text>
    </svg>
  )
}

export function Step4FrontDoor() {
  const { activeSurvey, setFrontDoorSide, nextStep } = useSurveyStore()
  const survey = activeSurvey()
  if (!survey) return null

  const current = survey.frontOpeningSide

  const choose = (side: OpeningSide) => {
    setFrontDoorSide(side)
    setTimeout(nextStep, 220)
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Front Door Location</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          Which side is the entry door on when facing the building from the street?
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {(['left', 'right'] as OpeningSide[]).map(side => (
          <button
            key={side}
            onClick={() => choose(side)}
            className={cn(
              'flex flex-col items-center gap-3 p-4 rounded-2xl border-2 transition-all active:scale-[0.98]',
              current === side
                ? 'border-plot-500 bg-plot-50 shadow-sm'
                : 'border-neutral-200 bg-white hover:border-plot-300 hover:bg-plot-50/40',
            )}
          >
            <div className="w-full h-28">
              <FrontWallSchematic doorSide={side} />
            </div>
            <div className="text-center">
              <div className={cn(
                'text-sm font-semibold capitalize',
                current === side ? 'text-plot-700' : 'text-neutral-800',
              )}>
                Door on the {side}
              </div>
              <div className="text-xs text-neutral-500 mt-0.5">
                {side === 'left' ? '2 windows on right' : '2 windows on left'}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}
