import { useSurveyStore } from '@/store/useSurveyStore'
import type { OpeningSide } from '@/types/survey'
import { cn } from '@/lib/utils'

// Plan-view (top-down) schematic of front wall with door + 2 windows
function FrontWallPreview({ doorSide, active }: { doorSide: OpeningSide; active: boolean }) {
  const W = 160, H = 100
  const wallT = 8       // wall thickness
  const roomH = 54      // interior depth shown
  const frontY = wallT + roomH  // y of interior face of front wall

  // Opening sizes (in SVG units, ~proportional to 14ft wall)
  const doorW = 28, winW = 20, gap = 10, margin = 12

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

  const accent = active ? '#D4953A' : '#94A3B8'
  const wallC = '#2C3E50'
  const fillC = '#F7F2E8'

  // Clear gap positions for the wall top bar
  const gaps = [
    { x: doorX, w: doorW },
    { x: win1X, w: winW },
    { x: win2X, w: winW },
  ]

  // Build the front-wall bar with gaps (top wall bar, inside face = frontY, outside face = frontY+wallT)
  // We draw: left solid chunk, gap, middle chunk, gap, right chunk
  const allGaps = [...gaps].sort((a, b) => a.x - b.x)
  const wallSegs: Array<{ x1: number; x2: number }> = []
  let cursor = 0
  for (const g of allGaps) {
    if (g.x > cursor) wallSegs.push({ x1: cursor, x2: g.x })
    cursor = g.x + g.w
  }
  if (cursor < W) wallSegs.push({ x1: cursor, x2: W })

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full">
      {/* Room interior */}
      <rect x={0} y={wallT} width={W} height={roomH} fill={fillC} />
      {/* Left wall */}
      <rect x={0} y={0} width={wallT} height={wallT + roomH + wallT} fill={wallC} />
      {/* Right wall */}
      <rect x={W - wallT} y={0} width={wallT} height={wallT + roomH + wallT} fill={wallC} />
      {/* Rear wall */}
      <rect x={0} y={0} width={W} height={wallT} fill={wallC} />

      {/* Front wall solid segments */}
      {wallSegs.map((seg, i) => (
        <rect key={i} x={seg.x1} y={frontY} width={seg.x2 - seg.x1} height={wallT} fill={wallC} />
      ))}

      {/* Door gap – white fill to erase interior */}
      <rect x={doorX} y={frontY} width={doorW} height={wallT} fill="white" />
      {/* Door swing arc (into room = upward in this view) */}
      <path
        d={doorSide === 'left'
          ? `M ${doorX} ${frontY} L ${doorX} ${frontY - doorW} A ${doorW} ${doorW} 0 0 1 ${doorX + doorW} ${frontY}`
          : `M ${doorX + doorW} ${frontY} L ${doorX + doorW} ${frontY - doorW} A ${doorW} ${doorW} 0 0 0 ${doorX} ${frontY}`
        }
        fill="none" stroke={accent} strokeWidth={1.2} strokeDasharray="3 2"
      />

      {/* Window 1 */}
      <rect x={win1X} y={frontY} width={winW} height={wallT} fill="white" />
      <line x1={win1X} y1={frontY + wallT * 0.28} x2={win1X + winW} y2={frontY + wallT * 0.28} stroke={wallC} strokeWidth={1} />
      <line x1={win1X} y1={frontY + wallT * 0.72} x2={win1X + winW} y2={frontY + wallT * 0.72} stroke={wallC} strokeWidth={1} />

      {/* Window 2 */}
      <rect x={win2X} y={frontY} width={winW} height={wallT} fill="white" />
      <line x1={win2X} y1={frontY + wallT * 0.28} x2={win2X + winW} y2={frontY + wallT * 0.28} stroke={wallC} strokeWidth={1} />
      <line x1={win2X} y1={frontY + wallT * 0.72} x2={win2X + winW} y2={frontY + wallT * 0.72} stroke={wallC} strokeWidth={1} />

      {/* Labels above openings */}
      <text x={doorX + doorW / 2} y={frontY - 3} textAnchor="middle" fontSize="7" fill={accent} fontWeight="700">D</text>
      <text x={win1X + winW / 2} y={frontY - 3} textAnchor="middle" fontSize="6" fill={wallC} opacity={0.55}>W</text>
      <text x={win2X + winW / 2} y={frontY - 3} textAnchor="middle" fontSize="6" fill={wallC} opacity={0.55}>W</text>

      {/* Street label */}
      <text x={W / 2} y={H - 2} textAnchor="middle" fontSize="6.5" fill="#94A3B8" letterSpacing="0.5">STREET</text>

      {/* Arrow indicator */}
      <text x={doorSide === 'left' ? doorX + doorW / 2 : doorX + doorW / 2} y={frontY + wallT + 10}
        textAnchor="middle" fontSize="8" fill={accent}>▾</text>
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
            <div className="w-full aspect-[16/10]">
              <FrontWallPreview doorSide={side} active={current === side} />
            </div>
            <div className="text-center">
              <div className={cn(
                'text-sm font-semibold capitalize',
                current === side ? 'text-plot-700' : 'text-neutral-800',
              )}>
                Door on the {side}
              </div>
              <div className="text-xs text-neutral-500 mt-0.5">
                {side === 'left' ? '2 windows on the right' : '2 windows on the left'}
              </div>
            </div>
          </button>
        ))}
      </div>

      <p className="text-xs text-neutral-400 text-center -mt-2">
        1 entry door · 2 front windows will appear on all floor plans
      </p>
    </div>
  )
}
