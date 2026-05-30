import { useSurveyStore } from '@/store/useSurveyStore'
import { Logo } from '@/components/Logo'
import { StepIndicator } from '@/components/StepIndicator'
import { FloorNav } from '@/components/FloorNav'
import { StepNotes } from '@/components/StepNotes'
import { Step1Layout } from '@/steps/Step1Layout'
import { Step2Orientation } from '@/steps/Step2Orientation'
import { Step3Outline } from '@/steps/Step3Outline'
import { Step6Measurements } from '@/steps/Step6Measurements'
import { Step7Interior } from '@/steps/Step7Interior'
import { Step8Chimney } from '@/steps/Step8Chimney'
import { Step9Staircase } from '@/steps/Step9Staircase'
import { StepFinal } from '@/steps/StepFinal'
import { PrintAllFloors } from '@/components/PrintAllFloors'
import { ArrowLeft, ArrowRight, LogOut } from 'lucide-react'
import { floorKeysFor, FLOOR_LABEL } from '@/types/survey'
import { cn } from '@/lib/utils'

// Step map (1-based, F1):
//   1 Layout · 2 Orient · 3 Outline · 4 Openings · 5 Vestibule · 6 Chimney · 7 Staircase · 8 Final
const TOTAL_STEPS    = 8
const OPENINGS_STEP  = 4
const VESTIBULE_STEP = 5
const CHIMNEY_STEP   = 6
const STAIRCASE_STEP = 7
const FINAL_STEP     = 8

function StepContent({ step, layout, onSkip }: { step: number; layout: string; onSkip: () => void }) {
  if (step === 1)            return <Step1Layout />
  if (step === 2)            return layout === 'flatback' ? <Step3Outline /> : <Step2Orientation />
  if (step === 3)            return <Step3Outline />
  if (step === OPENINGS_STEP)  return <Step6Measurements />
  if (step === VESTIBULE_STEP) return <Step7Interior />
  if (step === CHIMNEY_STEP)   return <Step8Chimney onSkip={onSkip} />
  if (step === STAIRCASE_STEP) return <Step9Staircase onSkip={onSkip} />
  if (step === FINAL_STEP)     return <StepFinal />
  return null
}

export function SurveyPage() {
  const {
    activeSurvey, activeStep, activeFloor,
    goHome, nextStep, prevStep, setFloor, setStep, completeSurvey,
  } = useSurveyStore()

  const survey = activeSurvey()
  if (!survey) return null

  const layout     = survey.layout
  const keys       = floorKeysFor(survey)
  const isF1       = activeFloor === 'f1'
  const floorIdx   = keys.indexOf(activeFloor)
  const isLastFloor = floorIdx === keys.length - 1
  const onFinal    = activeStep === FINAL_STEP

  const canGoBack = onFinal
    ? true                                      // always can go back from Final
    : isF1
      ? activeStep > 1
      : (activeStep > OPENINGS_STEP || floorIdx > 0)

  const handleNext = () => {
    if (onFinal) { completeSurvey(); return }

    if (isF1) {
      if (layout === 'flatback' && activeStep === 1) { setStep(3); return }
      if (activeStep < STAIRCASE_STEP) { nextStep(); return }
      // After staircase: next floor if exists, else go to Final step
      const next = keys[floorIdx + 1]
      if (next) setFloor(next)
      else setStep(FINAL_STEP)
    } else {
      // Non-F1: Openings → Chimney → Staircase, then next floor or Final
      if (activeStep === OPENINGS_STEP) { setStep(CHIMNEY_STEP); return }
      if (activeStep < STAIRCASE_STEP)  { nextStep(); return }
      const next = keys[floorIdx + 1]
      if (next) setFloor(next)
      else setStep(FINAL_STEP)
    }
  }

  const handlePrev = () => {
    if (onFinal) {
      // Go back to last floor's staircase step
      setFloor(keys[keys.length - 1])
      setStep(STAIRCASE_STEP)
      return
    }
    if (isF1) {
      if (layout === 'flatback' && activeStep === 3) { setStep(1); return }
      prevStep()
    } else {
      if (activeStep === CHIMNEY_STEP) { setStep(OPENINGS_STEP); return }
      if (activeStep > OPENINGS_STEP)  { prevStep(); return }
      const prev = keys[floorIdx - 1]
      if (prev) setFloor(prev)
    }
  }

  const nextLabel = onFinal
    ? 'Finish Survey'
    : isLastFloor && activeStep === STAIRCASE_STEP
      ? 'Final Details'
      : isF1
        ? 'Next'
        : isLastFloor && activeStep === STAIRCASE_STEP
          ? 'Final Details'
          : 'Next'

  return (
    <div className="flex flex-col min-h-screen bg-neutral-50">
      {/* Printable view */}
      <div className="print-only">
        <PrintAllFloors survey={survey} />
      </div>

      {/* Screen UI */}
      <header className="bg-white/85 backdrop-blur border-b border-neutral-200 px-4 py-3 no-print sticky top-0 z-20">
        <div className="max-w-2xl mx-auto flex items-center gap-3">
          <div className="flex-1 min-w-0"><Logo size={22} /></div>
          <button onClick={goHome}
            className="flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-neutral-900 bg-white border border-neutral-200 hover:border-neutral-300 px-3 py-1.5 rounded-lg shadow-card transition-all active:scale-[0.98]">
            <LogOut size={13} /> Save &amp; Exit
          </button>
        </div>
      </header>

      <div className="bg-white border-b border-neutral-100 px-4 py-2 no-print">
        <div className="max-w-2xl mx-auto flex flex-col gap-2">
          {survey.address && <p className="text-xs text-neutral-500 truncate">{survey.address}</p>}
          {/* Hide floor nav on final step — it's survey-wide */}
          {!onFinal && <FloorNav keys={keys} current={activeFloor} onChange={setFloor} />}
        </div>
      </div>

      {isF1 && (
        <div className="bg-white border-b border-neutral-100 px-4 py-3 no-print">
          <div className="max-w-2xl mx-auto">
            <StepIndicator
              currentStep={activeStep}
              layout={layout}
              onStepClick={setStep}
              completedUpTo={activeStep - 1}
            />
          </div>
        </div>
      )}

      <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-5 no-print">
        {onFinal ? (
          // Final step is survey-wide, not per-floor
          <StepFinal />
        ) : isF1 ? (
          <>
            <StepContent step={activeStep} layout={layout} onSkip={handleNext} />
            <StepNotes />
          </>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-neutral-500">
              {FLOOR_LABEL[activeFloor]} shares the {activeFloor === 'f3' ? 'rectangular' : 'same'} footprint as Floor 1.
            </p>
            {activeStep === OPENINGS_STEP  && <Step6Measurements />}
            {activeStep === CHIMNEY_STEP   && <Step8Chimney   onSkip={handleNext} />}
            {activeStep === STAIRCASE_STEP && <Step9Staircase onSkip={handleNext} />}
            <StepNotes />
          </div>
        )}
      </main>

      <footer className="bg-white/90 backdrop-blur border-t border-neutral-200 px-4 py-3 no-print sticky bottom-0 z-20 shadow-[0_-1px_3px_rgba(16,24,40,0.04)]">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <button
            onClick={handlePrev}
            disabled={!canGoBack}
            className={cn(
              'flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all active:scale-[0.98]',
              !canGoBack
                ? 'text-neutral-300 cursor-not-allowed'
                : 'text-neutral-600 hover:text-neutral-900 border border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50',
            )}
          >
            <ArrowLeft size={15} /> Back
          </button>

          <div className="text-[11px] font-medium text-neutral-400 text-center">
            {onFinal
              ? 'Final Details'
              : isF1
                ? `Step ${activeStep} of ${TOTAL_STEPS}`
                : FLOOR_LABEL[activeFloor]}
          </div>

          <button
            onClick={handleNext}
            className={cn(
              'flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold transition-all shadow-float active:scale-[0.98]',
              onFinal
                ? 'bg-plot-600 hover:bg-plot-700 text-white'
                : 'bg-plot-500 hover:bg-plot-600 text-white',
            )}
          >
            {nextLabel} <ArrowRight size={15} />
          </button>
        </div>
      </footer>
    </div>
  )
}
