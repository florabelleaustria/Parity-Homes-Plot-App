import { useMemo } from 'react'
import type { Layout, OutlineDimensions } from '@/types/survey'
import { getShapePoints, pointsToPath } from '@/lib/geometry'

interface MiniPlanSVGProps {
  layout: Layout
  mirrored: boolean
  outline: OutlineDimensions
  className?: string
}

const GREEN = '#333333'

export function MiniPlanSVG({ layout, mirrored, outline, className }: MiniPlanSVGProps) {
  const shape = useMemo(
    () => getShapePoints(layout, mirrored, outline),
    [layout, mirrored, outline]
  )
  const path = pointsToPath(shape.points)
  const scale = Math.max(shape.width, shape.height)
  const sw = Math.max(scale * 0.05, 4)

  return (
    <svg
      viewBox={shape.viewBox}
      className={className}
      preserveAspectRatio="xMidYMid meet"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d={path} fill="#F7F2E8" stroke={GREEN} strokeWidth={sw} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}
