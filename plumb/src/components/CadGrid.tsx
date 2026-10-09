import { useId } from 'react'

/**
 * A crisp CAD-style reference grid drawn in plan coordinates (inches), so it
 * scales 1:1 with the drawing at every zoom level. Minor lines = 1 ft, major
 * lines = 5 ft. Rendered behind the floor fill for a clean blueprint look.
 */
export function CadGrid({ scale }: { scale: number }) {
  const raw = useId().replace(/[^a-zA-Z0-9]/g, '')
  const minor = 12          // 1 ft
  const major = 60          // 5 ft
  const sw = Math.max(scale * 0.0016, 0.25)
  const span = scale * 4    // cover a generous area around the plan

  return (
    <>
      <defs>
        <pattern id={`min${raw}`} width={minor} height={minor} patternUnits="userSpaceOnUse">
          <path d={`M ${minor} 0 L 0 0 0 ${minor}`} fill="none" stroke="#EDE7DE" strokeWidth={sw} />
        </pattern>
        <pattern id={`maj${raw}`} width={major} height={major} patternUnits="userSpaceOnUse">
          <rect width={major} height={major} fill={`url(#min${raw})`} />
          <path d={`M ${major} 0 L 0 0 0 ${major}`} fill="none" stroke="#E0D7CA" strokeWidth={sw * 1.7} />
        </pattern>
      </defs>
      <rect x={-span} y={-span} width={span * 2 + scale} height={span * 2 + scale} fill={`url(#maj${raw})`} />
    </>
  )
}
