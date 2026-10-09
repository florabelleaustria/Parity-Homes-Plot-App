import { useState } from 'react'
import { Check, Copy, FileText } from 'lucide-react'
import { useSurveyStore } from '@/store/useSurveyStore'
import {
  OTHER, MULTI_SEP, ELEVATIONS, elevationElements, chapPicks, chapAbsent,
  chapElementDone as done, elementSpecNotes,
} from '@/lib/chap'
import type { ChapElement, Elevation } from '@/lib/chap'
import { cn } from '@/lib/utils'

/**
 * One question as a grid of options (plus "Other", which asks for the answer
 * to be typed). Single-pick uses radios — tap again to clear; multi-pick uses
 * checkboxes.
 */
function Choice({ label, options, picks, multi, other, onToggle, onOther }: {
  label: string; options: string[]; picks: string[]; multi?: boolean; other?: string
  onToggle: (opt: string) => void; onOther: (text: string) => void
}) {
  return (
    <div>
      <div className="flex items-baseline gap-2 mb-2">
        <span className="text-[10px] font-bold uppercase tracking-wider shrink-0 text-neutral-500">{label}</span>
        {multi && <span className="text-xs text-neutral-400">select all that apply</span>}
      </div>
      {/* Sentence-like options read better one per row. */}
      <div className={cn('grid gap-1.5', options.some(o => o.length > 24) ? 'grid-cols-1' : 'grid-cols-2')}>
        {[...options, OTHER].map(opt => {
          const on = picks.includes(opt)
          return (
            <button key={opt} onClick={() => onToggle(opt)}
              className={cn('flex items-center gap-2 text-left px-2.5 py-2 rounded-lg border text-[13px] leading-tight transition-all active:scale-[0.98]',
                on ? 'border-plot-500 bg-plot-50 text-plot-800 font-semibold'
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

/** "Is there a roof deck?" — Yes / No, asked before anything else. */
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

/** The callout text exactly as it goes on the elevation drawing. */
function SpecNotes({ notes }: { notes: string[] }) {
  if (!notes.length) return null
  return (
    <div className="rounded-lg bg-neutral-50 border border-neutral-200 px-3 py-2">
      <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-1">Spec note</div>
      {notes.map((n, i) => (
        <p key={i} className="text-[12px] font-semibold tracking-wide text-neutral-800 leading-snug">{n}</p>
      ))}
    </div>
  )
}

function ElementCard({ el, n }: { el: ChapElement; n: number }) {
  const { activeSurvey, setChapAnswer } = useSurveyStore()
  const answers = activeSurvey()?.chapAnswers ?? {}
  const key = (k: string) => `${el.id}.${k}`
  const complete = done(answers, el)
  const absent = chapAbsent(answers, el)
  const asked = !el.presentNote && (!el.presenceQ || answers[key('present')] === 'Yes')
  const workPicks = chapPicks(answers, key('work'))

  const toggle = (k: 'material' | 'existing' | 'work', multi: boolean) => (opt: string) => {
    const picks = chapPicks(answers, key(k))
    const next = picks.includes(opt) ? picks.filter(p => p !== opt) : multi ? [...picks, opt] : [opt]
    setChapAnswer(key(k), next.length ? next.join(MULTI_SEP) : undefined)
  }

  return (
    <section className="rounded-2xl border border-neutral-200 bg-white shadow-card overflow-hidden">
      <header className="flex items-center gap-3 px-4 py-3 bg-neutral-50 border-b border-neutral-200">
        <span className={cn('h-6 w-6 shrink-0 rounded-full flex items-center justify-center text-xs font-bold text-white',
          complete ? 'bg-emerald-500' : 'bg-plot-500')}>
          {complete ? <Check size={13} strokeWidth={3} /> : n}
        </span>
        <h3 className={cn('flex-1 text-sm font-bold', absent ? 'text-neutral-400' : 'text-neutral-900')}>{el.label}</h3>
      </header>
      <div className="px-4 py-4 flex flex-col gap-4">
        {el.presenceQ && (
          <Presence question={el.presenceQ} value={answers[key('present')]}
            onPick={v => setChapAnswer(key('present'), v)} />
        )}
        {asked && el.material && (
          <Choice label="Existing material" options={el.material} picks={chapPicks(answers, key('material'))}
            other={answers[key('materialOther')]} onToggle={toggle('material', false)}
            onOther={t => setChapAnswer(key('materialOther'), t)} />
        )}
        {asked && (
          <Choice label="Existing condition" options={el.existing} picks={chapPicks(answers, key('existing'))}
            other={answers[key('existingOther')]} onToggle={toggle('existing', false)}
            onOther={t => setChapAnswer(key('existingOther'), t)} />
        )}
        {asked && (
          <Choice label="Proposed work" options={el.work.map(o => o.label)} picks={workPicks} multi={el.multi}
            other={answers[key('workOther')]} onToggle={toggle('work', !!el.multi)}
            onOther={t => setChapAnswer(key('workOther'), t)} />
        )}
        {asked && el.extra && workPicks.includes(el.extra.showWhen) && (
          <label className="flex items-center justify-between gap-3 rounded-lg bg-neutral-50 border border-neutral-200 px-3 py-2 text-sm text-neutral-700">
            {el.extra.label}
            <input type="text" inputMode="numeric" placeholder="0" value={answers[key('extra')] ?? ''}
              onChange={e => setChapAnswer(key('extra'), e.target.value)}
              className="w-20 text-right border border-neutral-300 rounded-md px-2 py-1 text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-plot-300 focus:border-plot-400 bg-white" />
          </label>
        )}
        <SpecNotes notes={elementSpecNotes(answers, el)} />
      </div>
    </section>
  )
}

/** Copy text — Clipboard API where allowed, else a hidden textarea (plain-http LAN). */
function copyText(text: string): boolean {
  try {
    if (navigator.clipboard && window.isSecureContext) { void navigator.clipboard.writeText(text); return true }
  } catch { /* fall through */ }
  try {
    const ta = document.createElement('textarea')
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'
    document.body.appendChild(ta); ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch { return false }
}

/** Every callout for one elevation, ready to place on the drawing. */
function ElevationNotes({ label, notes }: { label: string; notes: string[] }) {
  const [copied, setCopied] = useState(false)
  if (!notes.length) return null
  return (
    <section className="rounded-2xl border border-plot-200 bg-plot-50/50 p-4 flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <FileText size={15} className="text-plot-600" />
        <h3 className="flex-1 text-sm font-bold text-neutral-900">{label} spec notes</h3>
        <button onClick={() => { if (copyText(notes.join('\n'))) { setCopied(true); setTimeout(() => setCopied(false), 1500) } }}
          className="flex items-center gap-1.5 text-xs font-semibold text-plot-700 bg-white border border-plot-200 rounded-lg px-2.5 py-1.5 hover:border-plot-300">
          {copied ? <Check size={12} strokeWidth={3} /> : <Copy size={12} />} {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <ol className="flex flex-col gap-1.5 list-decimal pl-5">
        {notes.map((n, i) => (
          <li key={i} className="text-[12px] font-semibold tracking-wide text-neutral-800 leading-snug">{n}</li>
        ))}
      </ol>
    </section>
  )
}

export function StepChap() {
  const answers = useSurveyStore(s => s.activeSurvey()?.chapAnswers) ?? {}
  const [elev, setElev] = useState<Elevation>('front')
  const count = (e: Elevation) => {
    const els = elevationElements(e)
    return { total: els.length, answered: els.filter(el => done(answers, el)).length }
  }
  const counts = { front: count('front'), rear: count('rear') }
  const total = counts.front.total + counts.rear.total
  const answered = counts.front.answered + counts.rear.answered
  const elements = elevationElements(elev)
  const notes = elements.flatMap(el => elementSpecNotes(answers, el))
  const label = ELEVATIONS.find(e => e.key === elev)!.label
  const switchTo = (e: Elevation) => { setElev(e); window.scrollTo({ top: 0, behavior: 'smooth' }) }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">CHAP Site Verification</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          Each answer writes a spec note for the elevation drawings, top of the building down.
        </p>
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
          const complete = c.answered === c.total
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

      {elements.map((el, i) => <ElementCard key={el.id} el={el} n={i + 1} />)}

      <ElevationNotes label={label} notes={notes} />

      {elev === 'front' && (
        <button onClick={() => switchTo('rear')}
          className="self-end text-sm font-semibold text-plot-600 hover:text-plot-700 px-3 py-2">
          Continue to Rear Elevation →
        </button>
      )}
    </div>
  )
}
