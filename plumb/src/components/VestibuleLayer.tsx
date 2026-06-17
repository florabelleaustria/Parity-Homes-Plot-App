import { ftInToInches } from '@/types/survey'
import type { VestibuleData } from '@/types/survey'

const VEST_C = '#C27C44'   // vestibule wall colour
const DOOR_C = '#D4953A'   // door arc / leaf

interface Props {
  vestibule: VestibuleData
  W: number
  H: number
  wallW: number
  scale: number
  showLabel?: boolean
  /** Draw the interior swing door on the vestibule back wall (off for compact thumbnails). */
  showDoor?: boolean
}

/**
 * Read-only vestibule drawing — the front-corner partition with its swing door.
 * Shared by the door-location steps and any plan that wants to preview it.
 * Coordinate system matches FloorPlanSVG: y=0 is REAR, y=H is FRONT.
 */
export function VestibuleLayer({ vestibule, W, H, wallW, scale, showLabel = true, showDoor = true }: Props) {
  const side = vestibule.side ?? 'left'
  const wIn = ftInToInches(vestibule.width)
  const dIn = ftInToInches(vestibule.depth)
  if (wIn <= 0 || dIn <= 0) return null

  const vestW = wallW * 0.85
  const inset = wallW / 2

  const vTop  = H - dIn
  const sideX = side === 'left' ? wIn : W - wIn
  const backX1 = side === 'left' ? inset : sideX
  const backX2 = side === 'left' ? sideX : W - inset

  const doorW   = Math.min(wIn * 0.7, 40)
  const vestCx  = (backX1 + backX2) / 2
  const openStart = vestCx - doorW / 2
  const openEnd   = vestCx + doorW / 2
  const hingeX  = side === 'left' ? openStart : openEnd
  const arcEndX = side === 'left' ? openEnd : openStart
  const leafTipY = vTop - doorW
  // Swing the leaf up into the main room (arc centred on the hinge).
  const sweep: 0 | 1 = side === 'left' ? 0 : 1

  const fs = scale * 0.04

  return (
    <g>
      {/* Vestibule floor fill */}
      <rect
        x={side === 'left' ? inset : sideX}
        y={vTop}
        width={side === 'left' ? sideX - inset : (W - inset) - sideX}
        height={H - vTop - inset}
        fill="#FEF3E2" stroke="none" opacity={0.9}
      />

      {/* Back wall — split around the interior door, or solid when the door is hidden */}
      {showDoor ? (
        <>
          <line x1={backX1} y1={vTop} x2={openStart} y2={vTop}
            stroke={VEST_C} strokeWidth={vestW} strokeLinecap="butt" />
          <line x1={openEnd} y1={vTop} x2={backX2} y2={vTop}
            stroke={VEST_C} strokeWidth={vestW} strokeLinecap="butt" />
        </>
      ) : (
        <line x1={backX1} y1={vTop} x2={backX2} y2={vTop}
          stroke={VEST_C} strokeWidth={vestW} strokeLinecap="butt" />
      )}

      {/* Side wall */}
      <line x1={sideX} y1={vTop} x2={sideX} y2={H - inset}
        stroke={VEST_C} strokeWidth={vestW} strokeLinecap="butt" />

      {/* Interior door — leaf + solid swing arc */}
      {showDoor && (
        <>
          <line x1={hingeX} y1={vTop} x2={hingeX} y2={leafTipY}
            stroke={DOOR_C} strokeWidth={Math.max(vestW * 0.3, 1.5)} strokeLinecap="round" />
          <path d={`M ${hingeX} ${leafTipY} A ${doorW} ${doorW} 0 0 ${sweep} ${arcEndX} ${vTop}`}
            fill="none" stroke={DOOR_C} strokeWidth={Math.max(vestW * 0.22, 1)} />
        </>
      )}

      {showLabel && (
        <text
          x={side === 'left' ? (inset + sideX) / 2 : (sideX + W - inset) / 2}
          y={H - inset - fs * 0.7}
          textAnchor="middle" dominantBaseline="central"
          fontSize={fs * 0.6} fontWeight="700" letterSpacing="0.03em"
          fill={VEST_C} fontFamily="system-ui,sans-serif" opacity={0.7}
        >
          VESTIBULE
        </text>
      )}
    </g>
  )
}
