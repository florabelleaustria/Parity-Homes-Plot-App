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
      {/* ── Dark-teal hero ── */}
      <header className="bg-blueprint-dark text-white px-5 pt-5 pb-20 rounded-b-[2rem] shadow-lift">
        <div className="max-w-xl mx-auto w-full">
          <div className="flex items-center justify-between">
            <Logo size={26} tone="light" />
            {surveys.length > 0 && (
              <button onClick={goDashboard}
                className="text-xs font-semibold text-white/70 hover:text-white transition-colors">
                All projects ({surveys.length})
              </button>
            )}
          </div>

          <div className="pt-10 text-center animate-rise">
            <div className="inline-flex items-center gap-1.5 bg-white/10 ring-1 ring-white/15 rounded-full px-3 py-1 text-[11px] font-semibold text-plot-100 mb-5">
              <span className="w-1.5 h-1.5 rounded-full bg-plot-300" /> On-site measurement
            </div>
            <h1 className="text-[2.1rem] leading-[1.08] font-extrabold tracking-tight">
              Survey rowhouses<br />with precision.
            </h1>
            <p className="text-[12px] font-bold tracking-[0.2em] uppercase text-plot-200 mt-4">
              Measure · Draw · Export
            </p>
            <p className="text-[13.5px] text-white/65 leading-relaxed max-w-sm mx-auto mt-4">
              Plot turns on-site measurements into clean, dimensioned floor plans —
              doors, windows, stairs and vestibules, ready to export.
            </p>
          </div>
        </div>
      </header>

      {/* ── Content sheet (overlaps the hero) ── */}
      <main className="flex-1 max-w-xl mx-auto w-full px-5 -mt-9 pb-6 flex flex-col">
        {/* Primary actions */}
        <div className="flex flex-col gap-3 animate-rise" style={{ animationDelay: '40ms' }}>
          <button
            onClick={newSurvey}
            className="group flex items-center gap-3 bg-plot-500 hover:bg-plot-600 text-white rounded-2xl px-5 py-4 shadow-float transition-all duration-200 active:scale-[0.99]"
          >
            <span className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
              <Plus size={20} />
            </span>
            <span className="flex-1 text-left">
              <span className="block text-[15px] font-semibold">Start New Project</span>
              <span className="block text-xs text-white/70">Begin a fresh property survey</span>
            </span>
            <ArrowRight size={18} className="text-white/80 group-hover:translate-x-0.5 transition-transform" />
          </button>

          <button
            onClick={goDashboard}
            className="group flex items-center gap-3 bg-white hover:bg-neutral-50 text-neutral-900 border border-neutral-200 rounded-2xl px-5 py-4 shadow-card transition-all duration-200 active:scale-[0.99]"
          >
            <span className="w-10 h-10 rounded-xl bg-plot-50 flex items-center justify-center text-plot-600">
              <FolderOpen size={19} />
            </span>
            <span className="flex-1 text-left">
              <span className="block text-[15px] font-semibold">View Saved Projects</span>
              <span className="block text-xs text-neutral-400">
                {surveys.length ? `${surveys.length} project${surveys.length !== 1 ? 's' : ''} saved` : 'No projects yet'}
              </span>
            </span>
            <ArrowRight size={18} className="text-neutral-300 group-hover:text-neutral-500 group-hover:translate-x-0.5 transition-all" />
          </button>
        </div>

        {/* Recent */}
        {recent.length > 0 && (
          <div className="mt-7 animate-rise" style={{ animationDelay: '90ms' }}>
            <div className="flex items-center justify-between mb-2.5">
              <h2 className="text-xs font-bold text-neutral-500 uppercase tracking-wider">Recent</h2>
              <button onClick={goDashboard} className="text-xs font-semibold text-plot-600 hover:text-plot-700">See all</button>
            </div>
            <div className="flex flex-col gap-2">
              {recent.map(s => (
                <RecentCard key={s.id} survey={s} onOpen={() => openSurvey(s.id)} />
              ))}
            </div>
          </div>
        )}

        {/* Feature strip */}
        <div className="mt-auto pt-9 grid grid-cols-3 gap-3 animate-fade" style={{ animationDelay: '140ms' }}>
          {[
            { icon: Ruler,    label: 'Exact dimensions' },
            { icon: Layers,   label: 'Multi-floor' },
            { icon: FileDown, label: 'PDF & email' },
          ].map(({ icon: Icon, label }) => (
            <div key={label} className="flex flex-col items-center text-center gap-1.5">
              <span className="w-9 h-9 rounded-xl bg-white border border-neutral-200 shadow-card flex items-center justify-center text-plot-600">
                <Icon size={16} />
              </span>
              <span className="text-[11px] font-medium text-neutral-500 leading-tight">{label}</span>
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
