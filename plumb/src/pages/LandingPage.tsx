import { useSurveyStore } from '@/store/useSurveyStore'
import { Logo } from '@/components/Logo'
import { MiniPlanSVG } from '@/components/MiniPlanSVG'
import { Plus, FolderOpen, ArrowRight, Ruler, Layers, FileDown } from 'lucide-react'
import type { Survey } from '@/types/survey'

function relDate(iso: string) {
  const d = new Date(iso)
  const diff = (Date.now() - d.getTime()) / 86400000
  if (diff < 1) return 'Today'
  if (diff < 2) return 'Yesterday'
  if (diff < 7) return `${Math.floor(diff)} days ago`
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function RecentCard({ survey, onOpen }: { survey: Survey; onOpen: () => void }) {
  return (
    <button
      onClick={onOpen}
      className="group flex items-center gap-3 w-full text-left bg-white border border-neutral-200/80 rounded-2xl p-3 shadow-card hover:shadow-float hover:border-plot-200 transition-all duration-200"
    >
      <div className="w-14 h-14 flex-shrink-0 rounded-xl bg-neutral-50 border border-neutral-100 flex items-center justify-center p-1.5">
        <MiniPlanSVG layout={survey.layout} mirrored={survey.mirrored} outline={survey.outline} className="w-full h-full" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-neutral-900 truncate">
          {survey.address || 'Untitled property'}
        </div>
        <div className="text-xs text-neutral-400 mt-0.5 capitalize">
          {survey.layout.replace('-', ' ')} · {relDate(survey.updatedAt)}
        </div>
      </div>
      <ArrowRight size={16} className="text-neutral-300 group-hover:text-plot-500 group-hover:translate-x-0.5 transition-all" />
    </button>
  )
}

export function LandingPage() {
  const { surveys, newSurvey, goDashboard, openSurvey } = useSurveyStore()
  const recent = [...surveys].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3)

  return (
    <div className="min-h-screen flex flex-col bg-blueprint">
      {/* ── Charcoal hero — the brand's hairline + bold headline ── */}
      <header className="bg-blueprint-dark text-neutral-100 px-6 pt-6 pb-10">
        <div className="max-w-xl mx-auto w-full">
          <div className="flex items-center justify-between">
            <Logo size={24} tone="light" />
            {surveys.length > 0 && (
              <button onClick={goDashboard}
                className="text-xs font-semibold text-neutral-100/60 hover:text-neutral-100 transition-colors">
                All projects ({surveys.length})
              </button>
            )}
          </div>

          <div className="pt-14 animate-rise">
            <p className="flex items-center gap-3 text-[11px] font-semibold tracking-[0.22em] uppercase text-plot-300">
              <span className="w-6 h-px bg-plot-300" /> On-site measurement
            </p>
            <h1 className="mt-5 text-[2.45rem] leading-[1.06] tracking-[-0.02em]">
              <span className="block font-extralight">Measure it right.</span>
              <span className="block font-semibold">Build it better.</span>
            </h1>
            <p className="text-[14.5px] text-neutral-100/70 leading-relaxed max-w-sm mt-5">
              Capture every rowhouse on site — walls, openings, stairs and CHAP
              conditions — and export dimensioned plans for the drawing set.
            </p>

            <div className="mt-8 flex flex-col gap-3 max-w-sm">
              <button onClick={newSurvey}
                className="inline-flex items-center justify-center gap-2 bg-plot-300 hover:bg-plot-200 text-neutral-800 rounded-full px-6 py-3.5 font-display text-[13px] font-semibold tracking-[0.12em] uppercase transition-all active:scale-[0.98]">
                <Plus size={16} strokeWidth={2.5} /> Start new survey
              </button>
              <button onClick={goDashboard}
                className="inline-flex items-center justify-center gap-2 rounded-full px-6 py-3.5 font-display text-[13px] font-semibold tracking-[0.12em] uppercase text-neutral-100 ring-1 ring-neutral-100/25 hover:ring-neutral-100/50 hover:bg-neutral-100/5 transition-all active:scale-[0.98]">
                <FolderOpen size={15} /> Saved projects
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-xl mx-auto w-full px-5 pt-7 pb-6 flex flex-col">
        {/* Recent */}
        {recent.length > 0 ? (
          <div className="animate-rise" style={{ animationDelay: '60ms' }}>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[11px] font-semibold text-neutral-500 uppercase tracking-[0.18em]">Recent surveys</h2>
              <button onClick={goDashboard} className="text-xs font-semibold text-plot-600 hover:text-plot-700">See all</button>
            </div>
            <div className="flex flex-col gap-2">
              {recent.map(s => (
                <RecentCard key={s.id} survey={s} onOpen={() => openSurvey(s.id)} />
              ))}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-neutral-300 px-5 py-6 text-center animate-rise">
            <p className="text-sm font-semibold text-neutral-700">No surveys yet</p>
            <p className="text-xs text-neutral-500 mt-1">Start one on site — everything saves on this device as you go.</p>
          </div>
        )}

        {/* What the survey covers */}
        <div className="mt-auto pt-10 grid grid-cols-3 animate-fade" style={{ animationDelay: '120ms' }}>
          {[
            { icon: Ruler,    label: 'Exact dimensions' },
            { icon: Layers,   label: 'Every floor' },
            { icon: FileDown, label: 'PDF & Excel' },
          ].map(({ icon: Icon, label }, i) => (
            <div key={label} className={`flex flex-col items-center text-center gap-2 pt-5 ${i ? 'border-l border-neutral-200' : ''}`}>
              <Icon size={18} strokeWidth={1.6} className="text-plot-500" />
              <span className="text-[11px] font-semibold tracking-wide text-neutral-600 leading-tight">{label}</span>
            </div>
          ))}
        </div>
      </main>

      {/* ── Footer branding ── */}
      <footer className="px-5 pb-7 pt-3">
        <div className="max-w-xl mx-auto flex items-center justify-center gap-2.5 text-[11px] font-medium text-neutral-400">
          <span>Owned by <span className="text-neutral-600 font-semibold">Parity Homes</span></span>
          <span className="w-1 h-1 rounded-full bg-neutral-300" />
          <span>Created by <span className="text-neutral-600 font-semibold">Coleen</span></span>
        </div>
      </footer>
    </div>
  )
}
