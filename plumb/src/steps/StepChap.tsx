import { Check } from 'lucide-react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { CHAP_ITEMS } from '@/lib/chap'
import type { ChapElement } from '@/lib/chap'
import { cn } from '@/lib/utils'

const TOTAL = CHAP_ITEMS.reduce((n, it) => n + it.elements.length, 0)
const done = (a: Record<string, string>, el: ChapElement) => !!a[`${el.id}.existing`] && !!a[`${el.id}.proposed`]

/** One question as an even grid of radio rows — tap to pick, tap again to clear. */
function Choice({ kind, question, options, value, onPick }: {
  kind: 'existing' | 'proposed'; question: string; options: string[]; value?: string; onPick: (v: string | undefined) => void
}) {
  const proposed = kind === 'proposed'
  // "What is the existing front facade material?" → "front facade material";
  // the generic "What is the proposed work?" adds nothing, so no hint.
  const hint = question.replace(/^What is the (existing |proposed )?/, '').replace(/\?$/, '')
  return (
    <div>
      <div className="flex items-baseline gap-2 mb-2">
        <span className={cn('text-[10px] font-bold uppercase tracking-wider shrink-0',
          proposed ? 'text-plot-600' : 'text-neutral-500')}>
          {proposed ? 'Proposed' : 'Existing'}
        </span>
        {hint !== 'work' && <span className="text-xs text-neutral-400 truncate">{hint}</span>}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {options.map(opt => {
          const on = value === opt
          return (
            <button key={opt} onClick={() => onPick(on ? undefined : opt)}
              className={cn('flex items-center gap-2 text-left px-2.5 py-2 rounded-lg border text-[13px] leading-tight transition-all active:scale-[0.98]',
                on
                  ? proposed ? 'border-plot-500 bg-plot-50 text-plot-800 font-semibold' : 'border-neutral-700 bg-neutral-800 text-white font-semibold'
                  : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300')}>
              <span className={cn('h-3.5 w-3.5 shrink-0 rounded-full border-2 flex items-center justify-center',
                on ? (proposed ? 'border-plot-500' : 'border-white') : 'border-neutral-300')}>
                {on && <span className={cn('h-1.5 w-1.5 rounded-full', proposed ? 'bg-plot-500' : 'bg-white')} />}
              </span>
              {opt}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function ElementBlock({ el }: { el: ChapElement }) {
  const { activeSurvey, setChapAnswer } = useSurveyStore()
  const answers = activeSurvey()?.chapAnswers ?? {}
  const key = (k: string) => `${el.id}.${k}`
  const proposed = answers[key('proposed')]
  const showExtra = el.extra && (!el.extra.showWhen || proposed === el.extra.showWhen)
  const complete = done(answers, el)

  return (
    <div className="flex flex-col gap-3">
      {/* Single-element items (Roof, Cornice) are already titled by their header. */}
      {el.label && (
        <div className="flex items-center gap-2">
          <h4 className="text-sm font-semibold text-neutral-900">{el.label}</h4>
          {complete && <Check size={14} strokeWidth={3} className="text-emerald-500" />}
        </div>
      )}
      <Choice kind="existing" question={el.existingQ} options={el.existing} value={answers[key('existing')]}
        onPick={v => setChapAnswer(key('existing'), v)} />
      <Choice kind="proposed" question={el.proposedQ} options={el.proposed} value={proposed}
        onPick={v => setChapAnswer(key('proposed'), v)} />
      {showExtra && (
        <label className="flex items-center justify-between gap-3 rounded-lg bg-neutral-50 border border-neutral-200 px-3 py-2 text-sm text-neutral-700">
          {el.extra!.label}
          <input type="text" inputMode="numeric" placeholder="0" value={answers[key('extra')] ?? ''}
            onChange={e => setChapAnswer(key('extra'), e.target.value)}
            className="w-20 text-right border border-neutral-300 rounded-md px-2 py-1 text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-plot-300 focus:border-plot-400 bg-white" />
        </label>
      )}
    </div>
  )
}

export function StepChap() {
  const answers = useSurveyStore(s => s.activeSurvey()?.chapAnswers) ?? {}
  const answered = CHAP_ITEMS.reduce((n, it) => n + it.elements.filter(el => done(answers, el)).length, 0)

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">CHAP Site Verification</h2>
        <p className="text-sm text-neutral-500 mt-0.5">Existing condition and proposed work for each exterior element.</p>
        <div className="mt-3 flex items-center gap-3">
          <div className="flex-1 h-1.5 rounded-full bg-neutral-200 overflow-hidden">
            <div className="h-full bg-plot-500 rounded-full transition-all" style={{ width: `${(answered / TOTAL) * 100}%` }} />
          </div>
          <span className="text-xs font-semibold text-neutral-500 tabular-nums">{answered} / {TOTAL}</span>
        </div>
      </div>

      {CHAP_ITEMS.map((item, i) => {
        const n = item.elements.filter(el => done(answers, el)).length
        const all = n === item.elements.length
        return (
          <section key={item.title} className="rounded-2xl border border-neutral-200 bg-white shadow-card overflow-hidden">
            <header className="flex items-center gap-3 px-4 py-3 bg-neutral-50 border-b border-neutral-200">
              <span className={cn('h-6 w-6 shrink-0 rounded-full flex items-center justify-center text-xs font-bold',
                all ? 'bg-emerald-500 text-white' : 'bg-plot-500 text-white')}>
                {all ? <Check size={13} strokeWidth={3} /> : i + 1}
              </span>
              <h3 className="flex-1 text-sm font-bold text-neutral-900">{item.title}</h3>
              <span className="text-xs font-semibold text-neutral-400 tabular-nums">{n}/{item.elements.length}</span>
            </header>
            <div className="divide-y divide-neutral-100">
              {item.elements.map(el => (
                <div key={el.id} className="px-4 py-4">
                  <ElementBlock el={el} />
                </div>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
