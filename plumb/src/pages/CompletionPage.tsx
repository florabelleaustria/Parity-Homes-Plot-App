import { useSurveyStore } from '@/store/useSurveyStore'
import { Logo } from '@/components/Logo'
import { PrintAllFloors } from '@/components/PrintAllFloors'
import { FinalFloorPlan } from '@/components/FinalFloorPlan'
import { Home, FileDown, DoorOpen, AppWindow, Flame, Pencil, Mail, FileSpreadsheet } from 'lucide-react'
import { floorKeysFor, floorData, FLOOR_LABEL, ftInLabel } from '@/types/survey'
import type { Survey, FloorKey } from '@/types/survey'
import { exportExcel } from '@/lib/measure'

// Plain-text survey summary for the email body (no backend — mailto only).
function buildEmailBody(survey: Survey): string {
  const lines: string[] = []
  lines.push(`Property survey — ${survey.address || 'Untitled property'}`)
  lines.push(`Layout: ${survey.layout.replace('-', ' ')}${survey.mirrored ? ' (mirrored)' : ''}`)
  lines.push('')
  for (const k of floorKeysFor(survey)) {
    const fd = floorData(survey, k)
    const doors = fd.openings.filter(o => o.type === 'door').length
    const wins  = fd.openings.filter(o => o.type === 'window').length
    const f = fd.interiorFeatures
    const feats: string[] = []
    if (f.vestibule) feats.push(`vestibule ${ftInLabel(f.vestibule.width)}×${ftInLabel(f.vestibule.depth)}`)
    if ((f.staircases ?? []).length) feats.push(`${(f.staircases ?? []).length} staircase(s)`)
    if (f.chimneys.filter(c => typeof c.xPct === 'number').length) feats.push(`${f.chimneys.length} chimney(s)`)
    lines.push(`${FLOOR_LABEL[k]}: ${doors} door(s), ${wins} window(s)${feats.length ? ' · ' + feats.join(', ') : ''}`)
    fd.openings.forEach(o => lines.push(`   • ${o.type} on ${o.wall} — ${ftInLabel(o.width)} wide, ${ftInLabel(o.offsetFromEdge)} from edge`))
  }
  if (survey.notes) { lines.push(''); lines.push(`Notes: ${survey.notes}`) }
  lines.push('')
  lines.push('(Tip: export the PDF from Plot and attach it to this email.)')
  return lines.join('\n')
}

function FloorSummary({ survey, floorKey }: { survey: Survey; floorKey: FloorKey }) {
  const fd = floorData(survey, floorKey)
  const doors   = fd.openings.filter(o => o.type === 'door')
  const windows = fd.openings.filter(o => o.type === 'window')
  const features = fd.interiorFeatures
  const chimneys = features.chimneys.filter(c => typeof c.xPct === 'number')

  return (
    <div className="bg-white rounded-2xl border border-neutral-200 overflow-hidden">
      {/* Floor header */}
      <div className="px-4 py-3 border-b border-neutral-100 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-neutral-900">{FLOOR_LABEL[floorKey]}</h3>
        <span className="text-xs text-neutral-400">
          {fd.openings.length === 0 ? 'No openings' : `${fd.openings.length} opening${fd.openings.length !== 1 ? 's' : ''}`}
        </span>
      </div>

      {/* Full dimensioned plan */}
      <div className="px-3 py-4 bg-neutral-50 border-b border-neutral-100">
        <FinalFloorPlan survey={survey} floorKey={floorKey} />
      </div>

      {/* Feature tags */}
      {(doors.length > 0 || windows.length > 0 || features.vestibule || chimneys.length > 0 || (features.staircases ?? []).length > 0) && (
        <div className="px-4 py-3 flex flex-wrap gap-2">
          {doors.length > 0 && (
            <span className="flex items-center gap-1 text-xs bg-plot-50 text-plot-700 border border-plot-100 px-2.5 py-1 rounded-full font-medium">
              <DoorOpen size={11} /> {doors.length} door{doors.length !== 1 ? 's' : ''}
            </span>
          )}
          {windows.length > 0 && (
            <span className="flex items-center gap-1 text-xs bg-blue-50 text-blue-700 border border-blue-100 px-2.5 py-1 rounded-full font-medium">
              <AppWindow size={11} /> {windows.length} window{windows.length !== 1 ? 's' : ''}
            </span>
          )}
          {features.vestibule && (
            <span className="flex items-center gap-1 text-xs bg-orange-50 text-orange-700 border border-orange-100 px-2.5 py-1 rounded-full font-medium">
              Vestibule {ftInLabel(features.vestibule.width)} × {ftInLabel(features.vestibule.depth)}
            </span>
          )}
          {chimneys.length > 0 && (
            <span className="flex items-center gap-1 text-xs bg-neutral-100 text-neutral-700 border border-neutral-200 px-2.5 py-1 rounded-full font-medium">
              <Flame size={11} /> {chimneys.length} chimney{chimneys.length !== 1 ? 's' : ''}
            </span>
          )}
          {(features.staircases ?? []).map(sc => (
            <span key={sc.id} className="flex items-center gap-1 text-xs bg-indigo-50 text-indigo-700 border border-indigo-100 px-2.5 py-1 rounded-full font-medium capitalize">
              {sc.type} staircase
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Main completion page ────────────────────────────────────────────

export function CompletionPage() {
  const { goHome, openSurvey, activeSurvey } = useSurveyStore()
  const survey = activeSurvey()
  const keys = survey ? floorKeysFor(survey) : []
  const today = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })

  const emailSurvey = () => {
    if (!survey) return
    const subject = encodeURIComponent(`Property Survey — ${survey.address || 'Untitled property'}`)
    const body = encodeURIComponent(buildEmailBody(survey))
    window.location.href = `mailto:?subject=${subject}&body=${body}`
  }

  return (
    <>
      {/* Printable view (hidden on screen) */}
      {survey && <div className="print-only"><PrintAllFloors survey={survey} /></div>}

      {/* Screen review */}
      <div className="no-print flex flex-col min-h-screen bg-neutral-100">
        {/* Header */}
        <div className="bg-white border-b border-neutral-200 px-4 py-4 sticky top-0 z-10">
          <div className="max-w-2xl mx-auto flex items-center gap-3">
            <Logo size={20} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 rounded-full bg-plot-500 flex items-center justify-center flex-shrink-0">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </div>
                <span className="text-sm font-semibold text-neutral-900 truncate">
                  {survey?.address || 'Survey Complete'}
                </span>
              </div>
              <p className="text-xs text-neutral-400 mt-0.5 ml-7">{today}</p>
            </div>
          </div>
        </div>

        {/* Floor reviews */}
        <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-5 flex flex-col gap-4">
          {survey && keys.map(k => (
            <FloorSummary key={k} survey={survey} floorKey={k} />
          ))}

          {/* Notes */}
          {survey?.notes && (
            <div className="bg-white rounded-2xl border border-neutral-200 px-4 py-3">
              <p className="text-xs font-semibold text-neutral-500 uppercase tracking-wide mb-1">Field Notes</p>
              <p className="text-sm text-neutral-700 whitespace-pre-wrap">{survey.notes}</p>
            </div>
          )}

          <div className="pb-24" /> {/* space for sticky footer */}
        </main>

        {/* Sticky footer */}
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-neutral-200 px-4 py-3 no-print">
          <div className="max-w-2xl mx-auto flex flex-col gap-2">
            {/* Export / share row */}
            <div className="flex gap-2">
              <button
                onClick={() => survey && openSurvey(survey.id)}
                className="flex-1 flex items-center justify-center gap-1.5 border border-plot-200 bg-plot-50 text-plot-700 hover:bg-plot-100 py-2.5 rounded-xl text-sm font-semibold transition-colors">
                <Pencil size={14} /> Edit
              </button>
              <button
                onClick={() => window.print()}
                className="flex-1 flex items-center justify-center gap-1.5 border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50 py-2.5 rounded-xl text-sm font-semibold transition-colors">
                <FileDown size={15} /> PDF
              </button>
              <button
                onClick={() => survey && exportExcel(survey)}
                className="flex-1 flex items-center justify-center gap-1.5 border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50 py-2.5 rounded-xl text-sm font-semibold transition-colors">
                <FileSpreadsheet size={15} /> Excel
              </button>
              <button
                onClick={emailSurvey}
                className="flex-1 flex items-center justify-center gap-1.5 border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50 py-2.5 rounded-xl text-sm font-semibold transition-colors">
                <Mail size={15} /> Email
              </button>
            </div>
            {/* Primary: save & exit */}
            <button
              onClick={goHome}
              className="w-full flex items-center justify-center gap-2 bg-plot-500 hover:bg-plot-600 text-white py-3 rounded-xl text-sm font-semibold transition-colors">
              <Home size={15} /> Save Project &amp; Exit
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
