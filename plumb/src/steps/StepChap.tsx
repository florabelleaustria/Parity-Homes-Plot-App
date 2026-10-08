import { useSurveyStore } from '@/store/useSurveyStore'
import { CHAP_ITEMS } from '@/lib/chap'
import type { ChapElement } from '@/lib/chap'
import { cn } from '@/lib/utils'

/** One question: tap an option to pick it, tap it again to clear. */
function Choice({ question, options, value, onPick }: {
  question: string; options: string[]; value?: string; onPick: (v: string | undefined) => void
}) {
  return (
    <div>
      <p className="text-sm text-neutral-700 mb-2">{question}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((opt, i) => (
          <button key={opt} onClick={() => onPick(value === opt ? undefined : opt)}
            className={cn('text-left px-3 py-2 rounded-xl border-2 text-sm transition-all active:scale-[0.98]',
              value === opt ? 'border-plot-500 bg-plot-50 text-plot-700 font-semibold' : 'border-neutral-200 bg-white text-neutral-700 hover:border-plot-300')}>
            <span className="text-neutral-400 font-normal mr-1">{String.fromCharCode(97 + i)})</span>{opt}
          </button>
        ))}
      </div>
    </div>
  )
}

function ElementCard({ el }: { el: ChapElement }) {
  const { activeSurvey, setChapAnswer } = useSurveyStore()
  const answers = activeSurvey()?.chapAnswers ?? {}
  const key = (k: string) => `${el.id}.${k}`
  const proposed = answers[key('proposed')]
  const showExtra = el.extra && (!el.extra.showWhen || proposed === el.extra.showWhen)

  return (
    <div className="flex flex-col gap-4">
      {el.label && <h4 className="text-sm font-semibold text-neutral-900">{el.label}</h4>}
      <Choice question={el.existingQ} options={el.existing} value={answers[key('existing')]}
        onPick={v => setChapAnswer(key('existing'), v)} />
      <Choice question={el.proposedQ} options={el.proposed} value={proposed}
        onPick={v => setChapAnswer(key('proposed'), v)} />
      {showExtra && (
        <label className="flex items-center gap-3 text-sm text-neutral-700">
          {el.extra!.label}
          <input type="text" inputMode="numeric" value={answers[key('extra')] ?? ''}
            onChange={e => setChapAnswer(key('extra'), e.target.value)}
            className="w-24 border border-neutral-300 rounded-lg px-2.5 py-1.5 text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-plot-300 focus:border-plot-400 bg-white" />
        </label>
      )}
    </div>
  )
}

export function StepChap() {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">CHAP Site Verification</h2>
        <p className="text-sm text-neutral-500 mt-0.5">For each item, pick the existing condition and the proposed work.</p>
      </div>
      {CHAP_ITEMS.map((item, i) => (
        <section key={item.title} className="rounded-2xl border border-neutral-200 bg-white p-4 flex flex-col gap-5">
          <h3 className="text-xs font-bold uppercase tracking-wide text-plot-700">Item {i + 1}: {item.title}</h3>
          {item.elements.map((el, j) => (
            <div key={el.id} className={cn(j > 0 && 'pt-5 border-t border-neutral-100')}>
              <ElementCard el={el} />
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}
