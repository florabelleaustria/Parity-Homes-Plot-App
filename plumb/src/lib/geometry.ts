import type { Layout, OutlineDimensions, FtIn } from '@/types/survey'
import { ftInToInches, ftInLabel, inchesToFtIn } from '@/types/survey'

export interface Point { x: number; y: number }

export interface ShapeResult {
  points: Point[]
  width: number   // total width W
  height: number  // total depth (front wall y-coordinate)
  viewBox: string
  pad: number
}

function px(v: FtIn): number { return ftInToInches(v) }

/**
 * Shared p-wall metrics (wing/neck/front-block sizing with the same defaulting
 * rules as getShapePoints), so the outline shape, the rear-bump-out overlay,
 * and the flat-3rd-floor front-block depth can never drift apart.
 */
export function pWallMetrics(outline: OutlineDimensions) {
  const W  = px(outline.width)  > 0 ? px(outline.width)  : 200
  const L  = px(outline.length) > 0 ? px(outline.length) : 440
  const W2 = Math.max(px(outline.width2),  0)
  const L2 = Math.max(px(outline.length2), 0)
  const W3 = Math.max(px(outline.width3),  0)
  const L3 = Math.max(px(outline.length3), 0)
  const wWing = W2 > 0 ? W2 : W * 0.62   // rear wing width
  const wNeck = W3 > 0 ? W3 : W * 0.34   // neck width
  const dWing = L3 > 0 ? L3 : L * 0.28   // rear wing depth (from the rear)
  // Full-width front block depth (from the street). When Length 2 was never
  // entered but the wing depth (Length 3) was, assume NO neck — the full width
  // resumes right at the wing's inner edge. The 0.54 heuristic is only for a
  // fully-empty outline (pretty default before any measuring).
  const frontBlock = L2 > 0 ? L2 : (L3 > 0 ? L - dWing : L * 0.54)
  const dFull = Math.max(dWing, L - frontBlock)   // where the full width resumes, from the rear
  return { W, L, wWing, wNeck, dWing, dFull }
}

/**
 * Depth (measured from the street) of a p-wall's full-width front block — the
 * point where the rear wing/neck steps back out to the full building width.
 * This is the real, walkable depth of a 3rd floor set to "bump-out ends at
 * 2nd" — the wing/neck behind it is roof, not floor.
 */
export function pWallFrontBlockDepth(outline: OutlineDimensions): number {
  const { L, dFull } = pWallMetrics(outline)
  return L - dFull
}

// COORDINATE SYSTEM
// y = 0        → REAR WALL (top of drawing)
// y = height   → FRONT WALL / STREET (bottom of drawing)
// x = 0        → left edge
// x = width    → right edge

export function getShapePoints(
  layout: Layout,
  mirrored: boolean,
  outline: OutlineDimensions
): ShapeResult {
  // Sensible rowhouse default proportions when nothing entered yet,
  // so the drawing reads as a building from the start.
  const W  = px(outline.width)  > 0 ? px(outline.width)  : 200  // ~16'8"
  const L  = px(outline.length) > 0 ? px(outline.length) : 440  // ~36'8"
  const W2 = Math.max(px(outline.width2),  0)
  const L2 = Math.max(px(outline.length2), 0)

  let points: Point[]

  if (layout === 'flatback') {
    points = [
      { x: 0, y: 0 },   // rear-left
      { x: W, y: 0 },   // rear-right
      { x: W, y: L },   // front-right (street)
      { x: 0, y: L },   // front-left (street)
    ]
  } else if (layout === 'l-wall') {
    // Notch cut from one REAR corner.
    // Standard: notch at upper-RIGHT → deeper side on left
    // Mirrored: notch at upper-LEFT  → deeper side on right
    const nW = W2 > 0 ? W2 : W * 0.4   // notch width
    const nL = L2 > 0 ? L2 : L * 0.3   // notch depth from rear

    if (!mirrored) {
      points = [
        { x: 0,      y: 0  },   // rear-left  (deeper side)
        { x: W - nW, y: 0  },   // rear-right end (notch starts)
        { x: W - nW, y: nL },   // inner corner of notch
        { x: W,      y: nL },   // outer corner (right wall begins)
        { x: W,      y: L  },   // front-right (street)
        { x: 0,      y: L  },   // front-left  (street)
      ]
    } else {
      points = [
        { x: nW,     y: 0  },   // rear-left end (notch on left)
        { x: W,      y: 0  },   // rear-right
        { x: W,      y: L  },   // front-right (street)
        { x: 0,      y: L  },   // front-left  (street)
        { x: 0,      y: nL },   // outer corner of left notch
        { x: nW,     y: nL },   // inner corner of left notch
      ]
    }
  } else {
    // P-wall (from reference PDF): one side wall (the "spine") runs the full depth
    // rear→street. The REAR is a narrower wing of width W2. From the wing the
    // boundary steps IN to a neck of width W3, then steps OUT to the full width W
    // at depth L2, which continues to the street. L3 = depth of the rear wing.
    //   W  = total width (front)        L  = total depth (spine wall)
    //   W2 = rear wing width            L3 = rear wing depth
    //   W3 = neck width (W3 < W2)       L2 = full-width FRONT BLOCK depth
    const { wWing, wNeck, dWing, dFull } = pWallMetrics(outline)

    if (!mirrored) {
      // spine = LEFT wall (x = 0), wing/steps on the right
      points = [
        { x: 0,      y: 0      },  // rear-left (spine top)
        { x: wWing,  y: 0      },  // rear wing right end
        { x: wWing,  y: dWing  },  // step down
        { x: wNeck,  y: dWing  },  // step in to neck
        { x: wNeck,  y: dFull  },  // neck down
        { x: W,      y: dFull  },  // step out to full width
        { x: W,      y: L      },  // front-right (street)
        { x: 0,      y: L      },  // front-left (street)
      ]
    } else {
      // spine = RIGHT wall (x = W), wing/steps on the left
      points = [
        { x: W,          y: 0      },  // rear-right (spine top)
        { x: W - wWing,  y: 0      },  // rear wing left end
        { x: W - wWing,  y: dWing  },  // step down
        { x: W - wNeck,  y: dWing  },  // step in to neck
        { x: W - wNeck,  y: dFull  },  // neck down
        { x: 0,          y: dFull  },  // step out to full width
        { x: 0,          y: L      },  // front-left (street)
        { x: W,          y: L      },  // front-right (street)
      ]
    }
  }

  const maxX = Math.max(...points.map(p => p.x))
  const maxY = Math.max(...points.map(p => p.y))
  const PAD  = Math.max(maxX, maxY) * 0.32

  return {
    points,
    width:   maxX,
    height:  maxY,
    viewBox: `${-PAD} ${-PAD} ${maxX + PAD * 2} ${maxY + PAD * 2}`,
    pad:     PAD,
  }
}

export function pointsToPath(pts: Point[]): string {
  if (!pts.length) return ''
  return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ') + ' Z'
}

/**
 * The rear bump-out region of an l-/p-wall — everything BEHIND the full-width
 * front block (toward the rear), i.e. the part that becomes roof when the
 * bump-out stops at the 2nd floor. Returned in the same inch coordinates as
 * getShapePoints so it overlays exactly. null for flatback (no bump-out).
 * Used to draw the 3rd-floor "bump-out ends at 2nd" roof faintly while the
 * front block stays solid — both footprint cards keep the full depth.
 */
export function rearBumpoutRegion(layout: Layout, mirrored: boolean, outline: OutlineDimensions): Point[] | null {
  if (layout === 'p-wall') {
    const { W, wWing, wNeck, dWing, dFull } = pWallMetrics(outline)
    const mx = (x: number) => (mirrored ? W - x : x)
    return [
      { x: mx(0),     y: 0     },
      { x: mx(wWing), y: 0     },
      { x: mx(wWing), y: dWing },
      { x: mx(wNeck), y: dWing },
      { x: mx(wNeck), y: dFull },
      { x: mx(0),     y: dFull },
    ]
  }
  if (layout === 'l-wall') {
    // The deep side runs the full depth; the notch is cut from the OTHER rear
    // corner. Removing the bump-out cuts the deep side back to the notch line
    // (nL) — so the roof is the deep-side rectangle from the rear to nL.
    const W  = px(outline.width)  > 0 ? px(outline.width)  : 200
    const L  = px(outline.length) > 0 ? px(outline.length) : 440
    const nW = Math.max(px(outline.width2), 0)  || W * 0.4   // notch width
    const nL = Math.max(px(outline.length2), 0) || L * 0.3   // notch depth (from rear)
    // Non-mirrored: notch at rear-RIGHT → deep side (roof) on the LEFT.
    // Mirrored:     notch at rear-LEFT  → deep side (roof) on the RIGHT.
    return mirrored
      ? [{ x: nW, y: 0 }, { x: W, y: 0 }, { x: W, y: nL }, { x: nW, y: nL }]
      : [{ x: 0,  y: 0 }, { x: W - nW, y: 0 }, { x: W - nW, y: nL }, { x: 0, y: nL }]
  }
  return null
}

// Percentage position within viewBox (for overlaying HTML on the SVG)
export function svgToPct(svgX: number, svgY: number, viewBox: string): { pctX: number; pctY: number } {
  const [vbX, vbY, vbW, vbH] = viewBox.split(' ').map(Number)
  return {
    pctX: ((svgX - vbX) / vbW) * 100,
    pctY: ((svgY - vbY) / vbH) * 100,
  }
}

export interface DimAnnotation {
  key:    string          // OutlineDimensions key
  label:  string
  svgX:   number          // label center x
  svgY:   number          // label center y
  lx1: number; ly1: number  // dim line
  lx2: number; ly2: number
  axis:   'h' | 'v'
}

export function getDimAnnotations(
  layout: Layout,
  mirrored: boolean,
  outline: OutlineDimensions,
  shape: ShapeResult,
  /** Flat 3rd floor: the depth to LABEL (Length 1 / full footprint, incl. the
   *  roofed-over bump-out) instead of the shorter drawn front-block length.
   *  The dimension line is extended above the shape to span the full depth. */
  depthOverrideIn?: number,
): DimAnnotation[] {
  const W   = shape.width
  const L   = shape.height
  const W2  = Math.max(px(outline.width2),  0)
  const L2  = Math.max(px(outline.length2), 0)
  const nW  = W2 > 0 ? W2 : W * 0.4
  const nL  = L2 > 0 ? L2 : L * 0.3
  const P   = shape.pad * 0.55

  const anns: DimAnnotation[] = []

  // Width — below front wall (street)
  anns.push({
    key: 'width', label: ftInLabel(outline.width),
    svgX: W / 2, svgY: L + P * 0.9,
    lx1: 0, ly1: L + P * 0.45, lx2: W, ly2: L + P * 0.45,
    axis: 'h',
  })

  // Length — full-depth spine wall. Right side for flatback/l-wall and for
  // mirrored p-wall; left side for standard p-wall (spine is the left wall).
  const lengthOnLeft = layout === 'p-wall' && !mirrored
  // Flat 3rd floor: label the FULL depth (Length 1) and extend the line up past
  // the drawn floor to span the roofed-over bump-out behind it (y goes negative).
  const depthLabel = depthOverrideIn && depthOverrideIn > L ? inchesToFtIn(Math.round(depthOverrideIn)) : outline.length
  const lengthTopY = depthOverrideIn && depthOverrideIn > L ? L - depthOverrideIn : 0
  anns.push({
    key: 'length', label: ftInLabel(depthLabel),
    svgX: lengthOnLeft ? -P * 0.9 : W + P * 0.9, svgY: (lengthTopY + L) / 2,
    lx1: lengthOnLeft ? -P * 0.45 : W + P * 0.45, ly1: lengthTopY,
    lx2: lengthOnLeft ? -P * 0.45 : W + P * 0.45, ly2: L,
    axis: 'v',
  })

  if (layout === 'p-wall') {
    // Same metric fallbacks as the shape itself, so labels track the drawing.
    const { wWing, wNeck, dWing, dFull } = pWallMetrics(outline)
    const mx = (x: number) => mirrored ? W - x : x   // mirror helper
    const wingRightSign = mirrored ? -1 : 1

    // width2 — rear wing width (top edge of the wing)
    anns.push({
      key: 'width2', label: ftInLabel(outline.width2),
      svgX: mx(wWing / 2), svgY: -P * 0.9,
      lx1: mx(0), ly1: -P * 0.45, lx2: mx(wWing), ly2: -P * 0.45,
      axis: 'h',
    })
    // length3 — rear wing depth (vertical, at the wing's inner edge)
    anns.push({
      key: 'length3', label: ftInLabel(outline.length3),
      svgX: mx(wWing) + wingRightSign * P * 0.85, svgY: dWing / 2,
      lx1: mx(wWing) + wingRightSign * P * 0.4, ly1: 0,
      lx2: mx(wWing) + wingRightSign * P * 0.4, ly2: dWing,
      axis: 'v',
    })
    // width3 — neck width (horizontal, in the neck band)
    anns.push({
      key: 'width3', label: ftInLabel(outline.width3),
      svgX: mx(wNeck / 2), svgY: (dWing + dFull) / 2,
      lx1: mx(0), ly1: (dWing + dFull) / 2, lx2: mx(wNeck), ly2: (dWing + dFull) / 2,
      axis: 'h',
    })
    // length2 — front block depth (vertical on the full-width side)
    anns.push({
      key: 'length2', label: ftInLabel(outline.length2),
      svgX: lengthOnLeft ? W + P * 0.9 : -P * 0.9, svgY: (dFull + L) / 2,
      lx1: lengthOnLeft ? W + P * 0.45 : -P * 0.45, ly1: dFull,
      lx2: lengthOnLeft ? W + P * 0.45 : -P * 0.45, ly2: L,
      axis: 'v',
    })
  } else if (layout === 'l-wall') {
    if (!mirrored) {
      // Notch at upper-right: W2 labels above, L2 on left of right side
      anns.push({
        key: 'width2', label: ftInLabel(outline.width2),
        svgX: W - nW / 2, svgY: -P * 0.9,
        lx1: W - nW, ly1: -P * 0.45, lx2: W, ly2: -P * 0.45,
        axis: 'h',
      })
      anns.push({
        key: 'length2', label: ftInLabel(outline.length2),
        svgX: W + P * 0.9, svgY: nL / 2,
        lx1: W + P * 0.45, ly1: 0, lx2: W + P * 0.45, ly2: nL,
        axis: 'v',
      })
    } else {
      // Notch at upper-left
      anns.push({
        key: 'width2', label: ftInLabel(outline.width2),
        svgX: nW / 2, svgY: -P * 0.9,
        lx1: 0, ly1: -P * 0.45, lx2: nW, ly2: -P * 0.45,
        axis: 'h',
      })
      anns.push({
        key: 'length2', label: ftInLabel(outline.length2),
        svgX: -P * 0.9, svgY: nL / 2,
        lx1: -P * 0.45, ly1: 0, lx2: -P * 0.45, ly2: nL,
        axis: 'v',
      })
    }
  }

  return anns
}
