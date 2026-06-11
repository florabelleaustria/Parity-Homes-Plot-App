import { useSurveyStore } from '@/store/useSurveyStore'
import type { OpeningSide } from '@/types/survey'
import { cn } from '@/lib/utils'

const WALL_C = '#2C3E50'
const FILL_C = '#F7F2E8'
const ACCENT = '#D4953A'

// Top-down plan schematic of the rear wall (wall at TOP, room below)
function RearWallSchematic({ doorSide }: { doorSide: OpeningSide }) {
  const W = 180, roomH = 60, wallT = 10, totalH = wallT + roomH
  const doorW = 30, winW = 20, margin = 14

  let doorX: number, winX: number
  if (doorSide === 'left') {
    doorX = margin
    winX  = W - margin - winW
  } else {
    winX  = margin
    doorX = W - margin - doorW
  }

  const wallY = 0  // rear wall at top

  const half = wallT / 2
  const winRect = (x: number) => ({
    ax: x,        ay: wallY + half,
    bx: x + winW, by: wallY + half,
    cx: x + winW, cy: wallY - half,
    dx: x,        dy: wallY - half,
  })

  const erasedSegs = [{ x: doorX, w: doorW }, { x: winX, w: winW }]
  const sorted = [...erasedSegs].sort((a, b) => a.x - b.x)
  const wallSegs: Array<{ x1: number; x2: number }> = []
  let cur = 0
  for (const seg of sorted) {
    if (seg.x > cur) wallSegs.push({ x1: cur, x2: seg.x })
    cur = seg.x + seg.w
  }
  if (cur < W) wallSegs.push({ x1: cur, x2: W })

  // Door arc swings into room = downward in this view
  const arcD = doorSide === 'left'
    ? `M ${doorX} ${wallT} L ${doorX} ${wallT + doorW} A ${doorW} ${doorW} 0 0 0 ${doorX + doorW} ${wallT}`
    : `M ${doorX + doorW} ${wallT} L ${doorX + doorW} ${wallT + doorW} A ${doorW} ${doorW} 0 0 1 ${doorX} ${wallT}`

  const r = winRect(winX)
  const wsw = 0.8

  return (
    <svg viewBox={`0 -12 ${W} ${totalH + 12}`} className="w-full h-full" shapeRendering="geometricPrecision">
      {/* Rear label */}
      <text x={W / 2} y={-3} textAnchor="middle" fontSize="6.5" fill="#94A3B8" letterSpacing="0.5">REAR WALL · ALLEY</text>

      {/* Wall solid segments */}
      {wallSegs.map((s, i) => (
        <rect key={i} x={s.x1} y={wallY} width={s.x2 - s.x1} height={wallT} fill={WALL_C} />
      ))}

      {/* Door symbol */}
      <rect x={doorX} y={wallY} width={doorW} height={wallT} fill="white" />
      <path d={arcD} fill="none" stroke={ACCENT} strokeWidth={1.1} strokeDasharray="3 2" />
      <line
        x1={doorSide === 'left' ? doorX : doorX + doorW}
        y1={wallT}
        x2={doorSide === 'left' ? doorX : doorX + doorW}
        y2={wallT + doorW}
        stroke={ACCENT} strokeWidth={1.5} strokeLinecap="round"
      />

      {/* Window — rectangular frame + X hatch */}
      <rect x={winX} y={wallY} width={winW} height={wallT} fill="white" />
      <path d={`M ${r.ax} ${r.ay} L ${r.bx} ${r.by} L ${r.cx} ${r.cy} L ${r.dx} ${r.dy} Z`}
        fill="white" stroke={WALL_C} strokeWidth={wsw} />
      <line x1={r.ax} y1={r.ay} x2={r.cx} y2={r.cy} stroke={WALL_C} strokeWidth={wsw * 0.65} opacity={0.5} />
      <line x1={r.bx} y1={r.by} x2={r.dx} y2={r.dy} stroke={WALL_C} strokeWidth={wsw * 0.65} opacity={0.5} />

      {/* Labels */}
      <text x={doorX + doorW / 2} y={wallT + 3 + 3} textAnchor="middle" fontSize="7" fill={ACCENT} fontWeight="700">D</text>
      <text x={winX + winW / 2} y={wallT + 3 + 3} textAnchor="middle" fontSize="6" fill={WALL_C} opacity={0.5}>W</text>

      {/* Room interior */}
      <rect x={0} y={wallT} width={W} height={roomH} fill={FILL_C} />
    </svg>
  )
}

export function Step5RearDoor() {
  const { activeSurvey, setRearDoorSide, nextStep } = useSurveyStore()
  const survey = activeSurvey()
  if (!survey) return null

  const current = (survey.rearOpeningConfig ?? 'left') as OpeningSide

  const choose = (side: OpeningSide) => {
    setRearDoorSide(side)
    setTimeout(nextStep, 220)
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Rear Door Location</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          Which side is the rear door on when facing the building from the street?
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
              <RearWallSchematic doorSide={side} />
            </div>
            <div className="text-center">
              <div className={cn(
                'text-sm font-semibold capitalize',
                current === side ? 'text-plot-700' : 'text-neutral-800',
              )}>
                Door on the {side}
              </div>
              <div className="text-xs text-neutral-500 mt-0.5">
                {side === 'left' ? '1 window on right' : '1 window on left'}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}
