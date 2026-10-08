import { useState } from 'react'
import { Check } from 'lucide-react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { OTHER, MULTI_SEP, chapElementDone as done, chapAbsent, chapPicks, togglePick, proposedOptions, materialAsked, ELEVATIONS, elevationItems } from '@/lib/chap'
import type { ChapElement, ChapKind, ChapItem, Elevation } from '@/lib/chap'
import { cn } from '@/lib/utils'

const KIND_LABEL: Record<ChapKind, string> = { material: 'Existing material', existing: 'Existing condition', proposed: 'Proposed work' }

/**
 * One question as an even grid of options (plus "Others", which asks for the
 * answer to be typed). Single-pick questions use radios — tap again to clear;
 * multi-pick ones use checkboxes.
 */
function Choice({ kind, question, options, picks, multi, other, onToggle, onOther }: {
  kind: ChapKind; question: string; options: string[]; picks: string[]; multi: boolean; other?: string
  onToggle: (opt: string) => void; onOther: (text: string) => void
}) {
  // "What is the existing front window type?" → "front window type"; generic
  // questions ("…the proposed work?", "…the existing condition?") get no hint.
  const hint = question.replace(/^What is the (existing |proposed )?/, '').replace(/\?$/, '')
  const showHint = kind !== 'material' && hint !== 'work' && hint !== 'condition'
  return (
    <div>
      <div className="flex items-baseline gap-2 mb-2">
        <span className="text-[10px] font-bold uppercase tracking-wider shrink-0 text-neutral-500">
          {KIND_LABEL[kind]}
        </span>
        {multi && <span className="text-xs text-neutral-400">select all that apply</span>}
        {!multi && showHint && <span className="text-xs text-neutral-400 truncate">{hint}</span>}
      </div>
      {/* Long, sentence-like options (e.g. "Brick facade to remain…") read better one per row. */}
      <div className={cn('grid gap-1.5', options.some(o => o.length > 30) ? 'grid-cols-1' : 'grid-cols-2')}>
        {[...options, OTHER].map(opt => {
          const on = picks.includes(opt)
          return (
            <button key={opt} onClick={() => onToggle(opt)}
              className={cn('flex items-center gap-2 text-left px-2.5 py-2 rounded-lg border text-[13px] leading-tight transition-all active:scale-[0.98]',
                // One selected look for every question (material, condition, work).
                on
                  ? 'border-plot-500 bg-plot-50 text-plot-800 font-semibold'
                  : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300',
                opt === OTHER && !on && 'border-dashed text-neutral-500')}>
              <span className={cn('h-3.5 w-3.5 shrink-0 border-2 flex items-center justify-center',
                multi ? 'rounded-[4px]' : 'rounded-full',
                on ? (multi ? 'border-plot-500 bg-plot-500' : 'border-plot-500') : 'border-neutral-300')}>
                {on && (multi
                  ? <Check size={9} strokeWidth={4} className="text-white" />
                  : <span className="h-1.5 w-1.5 rounded-full bg-plot-500" />)}
              </span>
              {opt === OTHER ? 'Other (please specify)' : opt}
            </button>
          )
        })}
      </div>
      {picks.includes(OTHER) && (
        <input type="text" autoFocus value={other ?? ''} onChange={e => onOther(e.target.value)}
          placeholder="Please specify…"
          className="mt-1.5 w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-plot-300 focus:border-plot-400 bg-white" />
      )}
    </div>
  )
}

/** "Is there a side wall?" — Yes / No, asked before anything else. */
function Presence({ question, value, onPick }: { question: string; value?: string; onPick: (v: string | undefined) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-neutral-700">{question}</span>
      <div className="flex bg-neutral-100 rounded-lg p-0.5 shrink-0">
        {['Yes', 'No'].map(v => (
          <button key={v} onClick={() => onPick(value === v ? undefined : v)}
            className={cn('px-4 py-1.5 rounded-md text-sm font-semibold transition-all',
              value === v ? 'bg-white text-plot-700 shadow-card' : 'text-neutral-500 hover:text-neutral-700')}>
            {v}
          </button>
        ))}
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
  const absent = chapAbsent(answers, el)
  const asked = !el.presenceQ || answers[key('present')] === 'Yes'
  const q = (kind: ChapKind, question: string, options: string[]) => {
    const multi = !!el.multi && kind !== 'material'
    const picks = chapPicks(answers, el.id, kind)
    const onToggle = (opt: string) => {
      const next = multi ? togglePick(picks, opt, el.exclusive) : picks.includes(opt) ? [] : [opt]
      setChapAnswer(key(kind), next.length ? next.join(MULTI_SEP) : undefined)
      // New material → drop proposed picks that don't apply to it.
      if (kind === 'material' && el.proposedBy) {
        const fits = proposedOptions(el, next[0]) ?? []
        const kept = chapPicks(answers, el.id, 'proposed').filter(p => p === OTHER || fits.includes(p))
        setChapAnswer(key('proposed'), kept.length ? kept.join(MULTI_SEP) : undefined)
      }
    }
    return (
      <Choice kind={kind} question={question} options={options} picks={picks} multi={multi}
        other={answers[key(`${kind}Other`)]} onToggle={onToggle}
        onOther={t => setChapAnswer(key(`${kind}Other`), t)} />
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Single-element items (Roof, Cornice) are already titled by their header. */}
      {el.label && (
        <div className="flex items-center gap-2">
          <h4 className={cn('text-sm font-semibold', absent ? 'text-neutral-400' : 'text-neutral-900')}>{el.label}</h4>
          {complete && <Check size={14} strokeWidth={3} className="text-emerald-500" />}
        </div>
      )}
      {el.presenceQ && (
        <Presence question={el.presenceQ} value={answers[key('present')]}
          onPick={v => setChapAnswer(key('present'), v)} />
      )}
      {/* Condition first (once it's there, the material can be identified),
          then material — skipped when nothing's there — then proposed work. */}
      {asked && el.materialFirst && q('material', el.materialQ ?? '', el.material!)}
      {asked && q('existing', el.existingQ, el.existing)}
      {asked && !el.materialFirst && materialAsked(answers, el) && q('material', el.materialQ ?? '', el.material!)}
      {asked && (() => {
        const opts = proposedOptions(el, chapPicks(answers, el.id, 'material')[0])
        return opts ? q('proposed', el.proposedQ, opts) : (
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Proposed work</span>
            <p className="mt-1.5 text-xs text-neutral-400 rounded-lg border border-dashed border-neutral-200 px-3 py-2.5">
              Choose the material first — the proposed work depends on it.
            </p>
          </div>
        )
      })()}
      {asked && showExtra && (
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
  const [elev, setElev] = useState<Elevation>('front')
  // Each elevation's elements asked on this property (rear/side windows only with a side wall).
  const byElev = Object.fromEntries(ELEVATIONS.map(e => [e.key, elevationItems(answers, e.key)])) as Record<Elevation, ChapItem[]>
  const count = (items: ChapItem[]) => ({
    total: items.reduce((n, it) => n + it.elements.length, 0),
    answered: items.reduce((n, it) => n + it.elements.filter(el => done(answers, el)).length, 0),
  })
  const counts = { front: count(byElev.front), rear: count(byElev.rear) }
  const total = counts.front.total + counts.rear.total
  const answered = counts.front.answered + counts.rear.answered
  const items = byElev[elev]
  const switchTo = (e: Elevation) => { setElev(e); window.scrollTo({ top: 0, behavior: 'smooth' }) }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">CHAP Site Verification</h2>
        <p className="text-sm text-neutral-500 mt-0.5">For each exterior element: its existing condition, the material, then the proposed work.</p>
        <div className="mt-3 flex items-center gap-3">
          <div className="flex-1 h-1.5 rounded-full bg-neutral-200 overflow-hidden">
            <div className="h-full bg-plot-500 rounded-full transition-all" style={{ width: `${(answered / total) * 100}%` }} />
          </div>
          <span className="text-xs font-semibold text-neutral-500 tabular-nums">{answered} / {total}</span>
        </div>
      </div>

      {/* Front / Rear elevation — answered in two halves. */}
      <div className="flex bg-neutral-100 rounded-xl p-1 gap-1 sticky top-[60px] z-10">
        {ELEVATIONS.map(e => {
          const c = counts[e.key]
          const complete = c.total > 0 && c.answered === c.total
          return (
            <button key={e.key} onClick={() => switchTo(e.key)}
              className={cn('flex-1 py-2 px-2 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-1.5',
                elev === e.key ? 'bg-white text-plot-600 shadow-card' : 'text-neutral-500 hover:text-neutral-700')}>
              {e.label}
              {complete
                ? <Check size={13} strokeWidth={3} className="text-emerald-500" />
                : <span className="text-xs font-semibold text-neutral-400 tabular-nums">{c.answered}/{c.total}</span>}
            </button>
          )
        })}
      </div>

      {items.map((item, i) => {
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

      {elev === 'front' && (
        <button onClick={() => switchTo('rear')}
          className="self-end text-sm font-semibold text-plot-600 hover:text-plot-700 px-3 py-2">
          Continue to Rear Elevation →
        </button>
      )}
    </div>
  )
}
