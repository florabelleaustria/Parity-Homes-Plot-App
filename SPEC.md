# On-Site Measurement App — Product Specification

## Overview

A multi-step property surveying app for Baltimore rowhouses (and similar attached residential properties). The workflow walks a surveyor through six sequential screens to capture building geometry, opening locations, and precise measurements, producing a dimensioned as-built floor plan suitable for CHAP compliance or renovation documentation.

---

## Layout Typologies

Three rear-wall configurations are supported:

| Typology | Description | Mirroring Required? |
|---|---|---|
| **Flatback** | Rectangular footprint, flat rear wall | No |
| **L-wall** | One rear step-out creating an L-shape | Yes |
| **P-wall** | Two rear step-outs creating a P-shape | Yes |

---

## Six-Step Workflow

### Interface 1 — Property Layout Selection

- User picks one of three layout cards: **Flatback**, **L-wall**, **P-wall**
- Each card shows a simplified floor-plan icon of the typology
- User also enters the property address (Google Maps searchbar with autocomplete)
- Selection drives all subsequent steps

---

### Interface 2 — Orientation / Mirroring

> **Skipped entirely for Flatback.**

- For L-wall and P-wall, user chooses whether the layout is **normal** or **mirrored**
- Visual preview updates in real time to show the flipped shape
- L-wall: 2 options (standard / mirrored)
- P-wall: 2 options (standard / mirrored)

---

### Interface 3 — Building Outline Measurements

User inputs the structural dimensions of the building outline, measured **interior wall-to-interior wall**, in **ft and in**.

Dimension fields per typology:

| Typology | Fields |
|---|---|
| Flatback | Width, Length |
| L-wall | Width, Length, Width 2, Length 2 |
| P-wall | Width, Length, Width 2, Length 2, Width 3, Length 3 |

**Behavior:**
- A live proportional floor-plan drawing updates as each dimension is entered
- Dimension labels render directly on the drawing (not in a sidebar)
- The drawing scales automatically so it always fits the viewport
- Inputs are ft + in fields (two separate inputs per measurement, e.g., `12 ft 6 in`)

---

### Interface 4 — Front Opening Locations

- User selects where the **front-facing** door and window openings are positioned relative to the street wall
- Choice is a visual picker: **Left side** or **Right side** (facing the street)
- The floor-plan drawing updates to show openings as gaps in the correct wall segment
- Openings shown in red/highlighted in the illustration (as per PDF)

---

### Interface 5 — Rear Opening Locations

- Same mechanism as Interface 4, applied to the **rear wall**
- User selects rear door and window positions from the available configurations for their chosen layout
- Multiple valid rear configurations are shown; user taps the one that matches their property
- Drawing updates to reflect the chosen configuration

---

### Interface 6 — Detailed Measurement Input

- A fully dimensioned scaled drawing of the final layout (with chosen orientation and openings) is shown
- User taps each dimension indicator directly on the drawing to input:
  - Wall segment lengths (gaps between openings)
  - Door/window opening widths
  - Sill heights (height from floor to bottom of opening)
  - Header heights (height from floor to top of opening)
- Measurements display inline on the drawing as they are entered
- Gaps (spaces between openings) must be explicitly shown and measured
- The result is a complete dimensioned plan ready for export

---

## Key UX Principles

1. **Direct on-drawing input** — dimensions always appear on the illustration, never only in form fields
2. **Proportional live scaling** — the drawing re-proportions as the user types
3. **Visual confirmation at every step** — the drawing reflects all choices made so far before the user advances
4. **Sequential and non-skippable** — steps are locked in order; a user cannot reach Interface 6 without completing 1–5
5. **Measurement unit** — ft + in (imperial only, per PDF)
6. **Interior measurements** — all dimensions are inside wall face to inside wall face

---

## Data Model (Draft)

```
Survey {
  id: uuid
  address: string          // from Google Maps autocomplete
  createdAt: timestamp

  layout: "flatback" | "l-wall" | "p-wall"
  mirrored: boolean        // false for flatback

  outline: {
    width:   { ft, in }
    length:  { ft, in }
    width2?: { ft, in }
    length2?: { ft, in }
    width3?: { ft, in }
    length3?: { ft, in }
  }

  frontOpeningSide: "left" | "right"
  rearOpeningConfig: string   // identifier for the chosen rear config variant

  openings: Opening[]
}

Opening {
  id: uuid
  wall: "front" | "rear" | "left" | "right"
  type: "door" | "window"
  offsetFromLeft: { ft, in }
  width:          { ft, in }
  sillHeight:     { ft, in }
  headerHeight:   { ft, in }
}
```

---

## Confirmed Technical Decisions

| Topic | Decision |
|---|---|
| **Platform** | React web app (mobile-responsive) |
| **Offline** | Full offline capability required — PWA with service worker |
| **Auth** | No login — localStorage only |
| **Persistence** | Surveys saved to device localStorage; resumable |
| **Export** | PDF (dimensioned drawing) + in-app saved record |
| **Units** | Imperial only (ft + in) |
| **Drawing engine** | SVG rendered in-browser, proportionally scaled |
| **Openings** | Variable — user adds/removes openings per wall |
| **Design system** | Tailwind CSS + shadcn/ui |
| **Users** | Trained in-house surveyors (trade-familiar UI) |
| **Google Maps** | Plain text address field for v1 (no API key needed) |

---

## Multi-Floor Behavior

The app supports **3 floors**. Floor selection is added after the 6-step flow is complete for Floor 1 (or accessible from a floor-level navigator).

### Floor rules:

| Floor | Footprint Shape | Bump-out / Step-out |
|---|---|---|
| **1st floor** | Full typology shape (Flatback / L-wall / P-wall) | Included |
| **2nd floor** | Same footprint as 1st floor | Included (same as 1st) |
| **3rd floor** | Always **rectangular** (Flatback-equivalent) | **Not included** — the step-out only goes up to 2nd floor |

### Implication for the flow:
- Floors 1 and 2 run the full 6-step workflow
- Floor 3 always uses the Flatback outline (no Interface 1/2 re-selection needed; the rectangle dimensions are inherited from the front width × total depth of the 1st floor)
- Interface 3 on Floor 3 only asks for Width and Length (the step-out dims are dropped)

### Opening alignment:
- Openings are **typically vertically aligned** floor to floor
- On Interface 4/5 for Floor 2 and 3, the app pre-fills the same side selections from Floor 1 as defaults (surveyor can change if needed)
- On Interface 6 for upper floors, the app pre-populates opening positions from Floor 1 as a starting point; surveyor adjusts measurements

---

## Updated Data Model

```
Survey {
  id: uuid
  address: string
  createdAt: timestamp
  updatedAt: timestamp

  floors: Floor[]          // ordered [1, 2, 3]
}

Floor {
  number: 1 | 2 | 3
  layout: "flatback" | "l-wall" | "p-wall"   // floor 3 always "flatback"
  mirrored: boolean

  outline: {
    width:   FtIn
    length:  FtIn
    width2?: FtIn          // L-wall and P-wall floors 1-2 only
    length2?: FtIn
    width3?: FtIn          // P-wall floors 1-2 only
    length3?: FtIn
  }

  frontOpeningSide: "left" | "right"
  rearOpeningConfig: string

  openings: Opening[]
}

Opening {
  id: uuid
  wall: "front" | "rear" | "left" | "right"
  type: "door" | "window"
  offsetFromLeft:  FtIn
  width:           FtIn
  sillHeight:      FtIn
  headerHeight:    FtIn
}

FtIn { ft: number, in: number }
```

---

## Branding & Visual Design

| Element | Decision |
|---|---|
| **App name** | **Plumb** |
| **Logo** | Plumb bob (teardrop weight on a string) — minimal, geometric SVG icon |
| **PDF content** | Property address + dimensioned drawings only (no formal metadata) |
| **PDF style** | Clean, aesthetically pleasing — not a formal architectural drawing |
| **Color palette** | Neutral (white, off-white, light/mid grays) + one contrast color: **sage/forest green** |
| **Contrast color** | `#4A7C59` (forest green) — used for active states, CTAs, dimension lines on drawings |
| **Typography** | Clean sans-serif (Inter or system-ui) |

### Color tokens (Tailwind custom config)
```
neutral-50  → #FAFAFA  (page background)
neutral-100 → #F4F4F5  (card/panel background)
neutral-300 → #D4D4D8  (borders, dividers)
neutral-600 → #52525B  (secondary text)
neutral-900 → #18181B  (primary text)
plumb-600   → #4A7C59  (contrast / brand green — buttons, active indicators, dimension lines)
plumb-100   → #D6EAD9  (light green tint — selected state backgrounds)
```
