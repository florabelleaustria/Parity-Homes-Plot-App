import { useEffect } from 'react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { Logo } from '@/components/Logo'
import { PrintAllFloors } from '@/components/PrintAllFloors'
import { Home, FileDown, Pencil, Mail, FileSpreadsheet, Eye, Download, DraftingCompass } from 'lucide-react'
import { downloadBackup } from '@/lib/backup'
import { floorKeysFor, floorData, FLOOR_LABEL, ftInLabel } from '@/types/survey'
import type { Survey } from '@/types/survey'
import { surveySections } from '@/lib/sections'
import { exportExcel } from '@/lib/measure'
import { exportDxf } from '@/lib/dxf'
import { mapsUrl } from '@/lib/maps'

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

// ── Main completion page ────────────────────────────────────────────

export function CompletionPage() {
  const { goHome, editSurveyAt, activeSurvey, pendingPrint, clearPendingPrint } = useSurveyStore()
  const survey = activeSurvey()
  const today = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })

  const emailSurvey = () => {
    if (!survey) return
    const subject = encodeURIComponent(`Property Survey — ${survey.address || 'Untitled property'}`)
    const body = encodeURIComponent(buildEmailBody(survey))
    window.location.href = `mailto:?subject=${subject}&body=${body}`
  }

  // Jump straight back into one section.
  const sections = survey ? surveySections(survey) : []

  // "Export PDF" from the projects list lands here with the print dialog queued.
  useEffect(() => {
    if (!pendingPrint || !survey) return
    // Clear the flag inside the timer — clearing it first would re-run this
    // effect and its cleanup would cancel the print.
    const t = setTimeout(() => { clearPendingPrint(); window.print() }, 400)   // let the preview render first
    return () => clearTimeout(t)
  }, [pendingPrint, survey, clearPendingPrint])

  return (
    <>
      {/* Printable view (hidden on screen) */}
      {survey && <div className="print-only"><PrintAllFloors survey={survey} /></div>}

      {/* Screen review */}
      <div className="no-print flex flex-col min-h-screen bg-neutral-100">
        {/* Header */}
        <div className="bg-white border-b border-neutral-200 px-4 py-4 sticky top-0 z-10">
          <div className="max-w-2xl mx-auto flex items-center gap-3">
            <Logo size={18} sub={false} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 rounded-full bg-plot-500 flex items-center justify-center flex-shrink-0">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </div>
                {survey?.address ? (
                  <a href={mapsUrl(survey.address)} target="_blank" rel="noopener noreferrer"
                    className="text-sm font-semibold text-neutral-900 truncate underline decoration-neutral-300 underline-offset-2 hover:text-plot-700"
                    title="Open in Google Maps">
                    {survey.address}
                  </a>
                ) : (
                  <span className="text-sm font-semibold text-neutral-900 truncate">Survey Complete</span>
                )}
              </div>
              <p className="text-xs text-neutral-400 mt-0.5 ml-7">{today}</p>
            </div>
          </div>
        </div>

        {/* PDF preview — exactly what will export */}
        <main className="flex-1 max-w-3xl mx-auto w-full px-4 py-5">
          <div className="flex items-center gap-2 mb-3 text-xs text-neutral-500">
            <Eye size={14} className="text-plot-500" />
            <span>Preview of your export — this is exactly what the PDF will contain. Review it, then export below.</span>
          </div>

          {survey && (
            <div className="mb-4 rounded-2xl border border-neutral-200 bg-white p-4">
              <div className="flex items-center gap-2 mb-2.5">
                <Pencil size={14} className="text-plot-500" />
                <h3 className="text-sm font-semibold text-neutral-900">Need to change something? Go back to:</h3>
              </div>
              <div className="flex flex-wrap gap-2">
                {sections.map(sec => (
                  <button key={sec.label} onClick={() => editSurveyAt(survey.id, sec.floor, sec.step)}
                    className="px-3 py-2 rounded-xl border border-plot-200 bg-plot-50 text-plot-700 hover:bg-plot-100 text-sm font-semibold transition-colors">
                    Edit {sec.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {survey && (
            <div className="pdf-preview">
              <PrintAllFloors survey={survey} />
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
                onClick={() => survey && downloadBackup([survey], survey.address)}
                className="flex-1 flex items-center justify-center gap-1.5 border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50 py-2.5 rounded-xl text-sm font-semibold transition-colors">
                <Download size={15} /> Backup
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
                onClick={() => survey && exportDxf(survey)}
                className="flex-1 flex items-center justify-center gap-1.5 border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50 py-2.5 rounded-xl text-sm font-semibold transition-colors">
                <DraftingCompass size={15} /> CAD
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
