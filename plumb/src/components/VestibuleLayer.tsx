import { ftInToInches } from '@/types/survey'
import type { VestibuleData } from '@/types/survey'
import { DoorSVG, WALL_C } from '@/components/FloorPlanSVG'

const VEST_C = '#A86F12'   // vestibule label colour

interface Props {
  vestibule: VestibuleData
  W: number
  H: number
  wallW: number
  scale: number
  showLabel?: boolean
  /** Draw the interior swing door on the vestibule back wall. Off by default —
   *  at this small footprint its arc visually tangles with the front entry
   *  door's arc, so we just show the doorway as a plain gap in the wall. */
  showDoor?: boolean
  /** Width (inches) of the actual front entry door — keeps the interior door symbol the exact same size as the front door's. Falls back to a heuristic when omitted. */
  doorWidthIn?: number
}

/**
 * Read-only vestibule drawing — the front-corner partition with its swing door.
 * Shared by the door-location steps and any plan that wants to preview it.
 * Coordinate system matches FloorPlanSVG: y=0 is REAR, y=H is FRONT.
 */
export function VestibuleLayer({ vestibule, W, H, wallW, scale, showLabel = true, showDoor = false, doorWidthIn }: Props) {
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

  const doorW   = doorWidthIn ?? Math.min(wIn * 0.7, 40)
  const vestCx  = (backX1 + backX2) / 2
  const openStart = vestCx - doorW / 2
  const openEnd   = vestCx + doorW / 2

  const fs = scale * 0.04

  return (
    <g>
      {/* Vestibule floor fill */}
      <rect
        x={side === 'left' ? inset : sideX}
        y={vTop}
        width={side === 'left' ? sideX - inset : (W - inset) - sideX}
        height={H - vTop - inset}
        fill="#FDF3E0" stroke="none" opacity={0.9}
      />

      {/* Back wall — split to leave a plain doorway gap into the vestibule.
          Same colour as the main exterior walls. The swing leaf/arc is only
          drawn when showDoor is set — at this footprint it tangles visually
          with the front entry door's arc, so a plain gap reads more cleanly. */}
      <line x1={backX1} y1={vTop} x2={openStart} y2={vTop}
        stroke={WALL_C} strokeWidth={vestW} strokeLinecap="butt" />
      <line x1={openEnd} y1={vTop} x2={backX2} y2={vTop}
        stroke={WALL_C} strokeWidth={vestW} strokeLinecap="butt" />

      {/* Side wall */}
      <line x1={sideX} y1={vTop} x2={sideX} y2={H - inset}
        stroke={WALL_C} strokeWidth={vestW} strokeLinecap="butt" />

      {/* Interior door — drawn exactly like the front entry door: same inward
          swing and the same arc sweep (the front wall's sweep is 1), so the two
          door symbols read identically. */}
      {showDoor && (
        <DoorSVG
          hx={openStart} hy={vTop} ux={1} uy={0} nx={0} ny={-1} w={doorW} sweep={1}
          hingeRight={side === 'right'} swingOut={false}
        />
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
