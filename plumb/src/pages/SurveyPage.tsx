import { useSurveyStore } from '@/store/useSurveyStore'
import { Logo } from '@/components/Logo'
import { StepIndicator } from '@/components/StepIndicator'
import { FloorNav } from '@/components/FloorNav'
import { Step1Layout } from '@/steps/Step1Layout'
import { Step2Orientation } from '@/steps/Step2Orientation'
import { Step3Outline } from '@/steps/Step3Outline'
import { Step4FrontDoor } from '@/steps/Step4FrontDoor'
import { Step5RearDoor } from '@/steps/Step5RearDoor'
import { Step8Chimney } from '@/steps/Step8Chimney'
import { Step9Staircase } from '@/steps/Step9Staircase'
import { Step10Partitions } from '@/steps/Step10Partitions'
import { Step11SideOpenings } from '@/steps/Step11SideOpenings'
import { Step12BasementDoor } from '@/steps/Step12BasementDoor'
import { StepFloorIntro } from '@/steps/StepFloorIntro'
import { StepFinal } from '@/steps/StepFinal'
import { PrintAllFloors } from '@/components/PrintAllFloors'
import { ArrowLeft, ArrowRight, LogOut } from 'lucide-react'
import { floorKeysFor, FLOOR_LABEL } from '@/types/survey'
import type { FloorKey } from '@/types/survey'
import { cn } from '@/lib/utils'

// Step map (1-based, F1):
//   1 General (setup) · 2 Orient · 3 Outline · 4 Front Door · 5 Rear Door · 6 Side Openings
//   · 7 Chimney · 8 Staircase · 9 Partitions · 10 Final
// Step 1 is the "General" tab (name/address/structure/layout); Side Openings (6)
// is F1-only and skipped on flatback. Non-F1 floors open on a plan overview (6).
const FRONTDOOR_STEP = 4
const REARDOOR_STEP  = 5
const SIDEOPEN_STEP  = 6
const FLOORINTRO_STEP = 6   // upper floors reuse step 6 as the plan overview
const CHIMNEY_STEP   = 7
const STAIRCASE_STEP = 8
const PARTITION_STEP = 9
const FINAL_STEP     = 10

function StepContent({ step, layout, onSkip }: { step: number; layout: string; onSkip: () => void }) {
  if (step === 1)               return <Step1Layout />
  if (step === 2)               return layout === 'flatback' ? <Step3Outline /> : <Step2Orientation />
  if (step === 3)               return <Step3Outline />
  if (step === FRONTDOOR_STEP)  return <Step4FrontDoor />
  if (step === REARDOOR_STEP)   return <Step5RearDoor />
  if (step === SIDEOPEN_STEP)   return <Step11SideOpenings onSkip={onSkip} />
  if (step === CHIMNEY_STEP)    return <Step8Chimney onSkip={onSkip} />
  if (step === STAIRCASE_STEP)  return <Step9Staircase onSkip={onSkip} />
  if (step === PARTITION_STEP)  return <Step10Partitions onSkip={onSkip} />
  if (step === FINAL_STEP)      return <StepFinal />
  return null
}

export function SurveyPage() {
  const {
    activeSurvey, activeStep, activeFloor,
    goHome, nextStep, prevStep, setFloor, setStep, completeSurvey, setFloorLocked,
  } = useSurveyStore()

  const survey = activeSurvey()
  if (!survey) return null

  const layout     = survey.layout
  const keys       = floorKeysFor(survey)
  const isF1       = activeFloor === 'f1'
  const floorIdx   = keys.indexOf(activeFloor)
  const isLastFloor = floorIdx === keys.length - 1
  const onFinal    = activeStep === FINAL_STEP

  const onBasement = activeFloor === 'basement'
  const isGeneral = isF1 && activeStep === 1   // the "General" setup tab

  // Name + property address are required before leaving the General tab.
  const nameFilled = !!survey.surveyorName?.trim()
  const addressFilled = !!survey.address?.trim()
  const generalIncomplete = isGeneral && (!nameFilled || !addressFilled)

  // Top section tabs: General · 1st · Basement · 2nd · 3rd
  const SHORT: Record<string, string> = { f1: '1st', basement: 'Basement', f2: '2nd', f3: '3rd' }
  const navItems = [
    { key: 'general', label: 'General', active: isGeneral && !onFinal },
    ...keys.map(k => ({
      key: k,
      label: SHORT[k] ?? k,
      active: !onFinal && (k === 'f1' ? (isF1 && !isGeneral) : activeFloor === k),
      done: !!survey.floorLocked?.[k],
    })),
  ]
  const goSection = (key: string) => {
    if (key === 'general') { if (!isGeneral) { setFloor('f1'); setStep(1) } }
    else if (key === 'f1') { if (!isF1 || isGeneral) { setFloor('f1'); setStep(layout === 'flatback' ? 3 : 2) } }
    else setFloor(key as FloorKey)
  }

  const canGoBack = onFinal
    ? true
    : isF1
      ? activeStep > 1
      : onBasement
        ? true
        : (activeStep > FLOORINTRO_STEP || floorIdx > 0)

  const handleNext = () => {
    if (generalIncomplete) return   // name + address required before leaving General
    if (onFinal) { completeSurvey(); return }
    // Basement sits between 1st and 2nd — advance to the next floor (or Final).
    if (onBasement) {
      const next = keys[floorIdx + 1]
      if (next) setFloor(next); else setStep(FINAL_STEP)
      return
    }

    if (isF1) {
      if (layout === 'flatback' && activeStep === 1) { setStep(3); return }
      // Flatback has no rear bump-out → skip Side Openings (rear door → chimney)
      if (layout === 'flatback' && activeStep === REARDOOR_STEP) { setStep(CHIMNEY_STEP); return }
      if (activeStep < PARTITION_STEP) { nextStep(); return }
      // Leaving Partitions = the 1st floor is done. Mark it saved/complete (data
      // is already persisted continuously — this is a visible checkpoint so the
      // surveyor knows the 1st floor's inputs are locked in) before moving on.
      setFloorLocked('f1', true)
      const next = keys[floorIdx + 1]
      if (next) setFloor(next)
      else setStep(FINAL_STEP)
    } else {
      // Non-F1: Chimney → Staircase → Partitions, then next floor or Final
      if (activeStep < PARTITION_STEP) { nextStep(); return }
      const next = keys[floorIdx + 1]
      if (next) setFloor(next)
      else setStep(FINAL_STEP)
    }
  }

  const handlePrev = () => {
    if (onFinal) {
      // Go back to last floor's partitions step
      setFloor(keys[keys.length - 1])
      setStep(PARTITION_STEP)
      return
    }
    if (onBasement) { setFloor('f1'); setStep(PARTITION_STEP); return }
    if (isF1) {
      if (layout === 'flatback' && activeStep === 3) { setStep(1); return }
      // Flatback skips Side Openings → chimney steps back to rear door
      if (layout === 'flatback' && activeStep === CHIMNEY_STEP) { setStep(REARDOOR_STEP); return }
      prevStep()
    } else {
      if (activeStep > FLOORINTRO_STEP) { prevStep(); return }
      // At the plan overview on non-F1 → back to previous floor
      const prev = keys[floorIdx - 1]
      if (prev) setFloor(prev)
    }
  }

  const nextLabel = onFinal
    ? 'Finish Survey'
    : isLastFloor && activeStep === PARTITION_STEP
      ? 'Final Details'
      : isF1 && activeStep === PARTITION_STEP
        ? 'Finish 1st Floor'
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
          {/* Hide section nav on final step — it's survey-wide */}
          {!onFinal && <FloorNav items={navItems} onSelect={goSection} />}
        </div>
      </div>

      {isF1 && !isGeneral && !onFinal && (
        <div className="bg-white border-b border-neutral-100 px-4 py-3 no-print">
          <div className="max-w-2xl mx-auto">
            <StepIndicator
              currentStep={activeStep}
              layout={layout}
              onStepClick={setStep}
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
          </>
        ) : onBasement ? (
          <div className="flex flex-col gap-3">
            <Step12BasementDoor />
          </div>
        ) : activeStep === FLOORINTRO_STEP ? (
          <StepFloorIntro />
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-neutral-500">
              {FLOOR_LABEL[activeFloor]} shares the same footprint as Floor 1.
            </p>
            {activeStep === CHIMNEY_STEP   && <Step8Chimney    onSkip={handleNext} />}
            {activeStep === STAIRCASE_STEP && <Step9Staircase  onSkip={handleNext} />}
            {activeStep === PARTITION_STEP && <Step10Partitions onSkip={handleNext} />}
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

          <div className="text-[11px] font-medium text-center">
            {generalIncomplete ? (
              <span className="text-red-500 font-semibold">Enter name &amp; address to continue</span>
            ) : (
              <span className="text-neutral-400">
                {onFinal
                  ? 'Final Details'
                  : isGeneral
                    ? 'General'
                    : isF1
                      ? '1st Floor'
                      : FLOOR_LABEL[activeFloor]}
              </span>
            )}
          </div>

          <button
            onClick={handleNext}
            disabled={generalIncomplete}
            className={cn(
              'flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold transition-all shadow-float active:scale-[0.98]',
              generalIncomplete
                ? 'bg-neutral-200 text-neutral-400 cursor-not-allowed shadow-none'
                : onFinal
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
