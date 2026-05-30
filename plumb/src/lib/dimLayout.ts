// Smart dimension-label placement — AutoCAD/Revit-style annotation packing.
//
// Given a set of dimension segments along a 1-D axis (a wall), decide where to
// draw each label so that NONE overlap. Labels are stacked into rows that step
// outward from the dimension line; when a label is pushed past its first row it
// gets a leader line back to the segment's midpoint on the dimension line.
//
// The algorithm prioritises avoiding overlap over keeping every label centred:
// labels stay horizontally centred on their segment (so the leader is a clean
// perpendicular drop) and only move to another row when they would collide.

export interface LabelInput {
  /** segment start along the wall axis (plan units) */
  a: number
  /** segment end along the wall axis (plan units) */
  b: number
  /** rendered label width (plan units) */
  tw: number
}

export interface LabelPlacement {
  index: number
  /** ideal centre = midpoint of the segment */
  center: number
  /** row index: 0 = nearest the dimension line, increasing outward */
  row: number
  /** rows beyond 0 get a leader line connecting label → dimension line */
  needsLeader: boolean
}

/**
 * Pack labels into collision-free rows.
 * @param items   segments in any order
 * @param minGap  minimum horizontal gap between two labels sharing a row
 * @param maxRows soft cap on rows; beyond it labels reuse the last row (rare)
 */
export function packLabels(items: LabelInput[], minGap: number, maxRows = 4): LabelPlacement[] {
  const order = items
    .map((it, index) => ({ index, center: (it.a + it.b) / 2, tw: it.tw }))
    .sort((p, q) => p.center - q.center)

  // rowRight[r] = right edge (axis pos) of the last label placed in row r
  const rowRight: number[] = []
  const out: LabelPlacement[] = []

  for (const it of order) {
    const half = it.tw / 2
    const left = it.center - half
    let row = 0
    while (row < rowRight.length && left < rowRight[row] + minGap) row++
    if (row >= maxRows) row = maxRows - 1 // overflow: accept a possible touch
    rowRight[row] = it.center + half
    out.push({ index: it.index, center: it.center, row, needsLeader: row > 0 })
  }

  // Return in original segment order so callers can zip with their data.
  return out.sort((p, q) => p.index - q.index)
}
