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
import { StepFloorHeight } from '@/steps/StepFloorHeight'
import { StepFinal } from '@/steps/StepFinal'
import { StepChap } from '@/steps/StepChap'
import { PrintAllFloors } from '@/components/PrintAllFloors'
import { ArrowLeft, ArrowRight, LogOut } from 'lucide-react'
import { floorKeysFor, FLOOR_LABEL, ftInToInches, emptyFtIn, basementWindowsFor, sideOpeningsAnswer } from '@/types/survey'
import type { FloorKey } from '@/types/survey'
import { cn } from '@/lib/utils'

// Step map (1-based, F1):
//   1 General (setup) · 2 Orient · 3 Outline · 4 Front Door · 5 Rear Door · 6 Side Openings
//   · 7 Chimney · 8 Staircase · 9 Partitions · 10 Floor-to-floor height
//   then survey-wide: 12 CHAP Site Verification → 11 Final
// Step 1 is the "General" tab (name/address/structure/layout); Side Openings (6)
// is F1-only. Non-F1 floors open on a plan overview (6).
const FRONTDOOR_STEP = 4
const REARDOOR_STEP  = 5
const SIDEOPEN_STEP  = 6
const FLOORINTRO_STEP = 6   // upper floors reuse step 6 as the plan overview
const CHIMNEY_STEP   = 7
const STAIRCASE_STEP = 8
const PARTITION_STEP = 9
const HEIGHT_STEP    = 10   // floor-to-floor height — its own screen, per floor
const FINAL_STEP     = 11
const CHAP_STEP      = 12   // survey-wide, shown after the last floor and before Final
const UPPER_SIDE_STEP = 13  // 2nd/3rd floor Side Openings — between the plan overview (6) and Chimney (7)

function StepContent({ step, layout, onAnsweredNo }: { step: number; layout: string; onAnsweredNo: () => void }) {
  if (step === 1)               return <Step1Layout />
  if (step === 2)               return layout === 'flatback' ? <Step3Outline /> : <Step2Orientation />
  if (step === 3)               return <Step3Outline />
  if (step === FRONTDOOR_STEP)  return <Step4FrontDoor />
  if (step === REARDOOR_STEP)   return <Step5RearDoor />
  if (step === SIDEOPEN_STEP)   return <Step11SideOpenings />
  if (step === CHIMNEY_STEP)    return <Step8Chimney onAnsweredNo={onAnsweredNo} />
  if (step === STAIRCASE_STEP)  return <Step9Staircase onAnsweredNo={onAnsweredNo} />
  if (step === PARTITION_STEP)  return <Step10Partitions />
  if (step === HEIGHT_STEP)     return <StepFloorHeight />
  if (step === FINAL_STEP)      return <StepFinal />
  return null
}

export function SurveyPage() {
  const {
    activeSurvey, activeFloorData, activeStep, activeFloor,
    goHome, nextStep, prevStep, setFloor, setStep, completeSurvey, setFloorLocked,
    chapElevation, setChapElevation,
  } = useSurveyStore()

  const survey = activeSurvey()
  if (!survey) return null
  const fd = activeFloorData()

  const layout     = survey.layout
  const keys       = floorKeysFor(survey)
  const isF1       = activeFloor === 'f1'
  const floorIdx   = keys.indexOf(activeFloor)
  const isLastFloor = floorIdx === keys.length - 1
  const onFinal    = activeStep === FINAL_STEP
  const onChap     = activeStep === CHAP_STEP
  const surveyWide = onFinal || onChap   // not tied to any floor

  const onBasement = activeFloor === 'basement'
  const isGeneral = isF1 && activeStep === 1   // the "General" setup tab

  const nameFilled = !!survey.surveyorName?.trim()
  const addressFilled = !!survey.address?.trim()

  // ── Required-field gating ──────────────────────────────────────────
  // Blocks Next until each screen's core survey data is captured — notes and
  // photos stay optional everywhere; this only gates the primary decision(s)
  // (and headline measurements) each screen exists to record.
  const answered = (no: boolean | undefined, count: number) => no !== undefined || count > 0
  const ceilingSet = (key: FloorKey) => ftInToInches(survey.ceilingHeights?.[key] ?? emptyFtIn()) > 0
  const heightModeSet = (key: FloorKey) => !!survey.heightModes?.[key]
  // "Not applicable" has nothing to measure, so choosing it completes the height.
  const heightDone = (key: FloorKey) => heightModeSet(key) && (survey.heightModes?.[key] === 'no-flooring' || ceilingSet(key))

  let stepIncomplete = false
  let incompleteMessage = ''

  if (isGeneral) {
    stepIncomplete = !nameFilled || !addressFilled
    incompleteMessage = 'Enter name & address to continue'
  } else if (onBasement) {
    // The window size is pre-filled with defaults — those count until changed.
    const bw = basementWindowsFor(survey)
    const ok = (w: { width: typeof bw.front.width; height: typeof bw.front.height }) => ftInToInches(w.width) > 0 && ftInToInches(w.height) > 0
    const winSet = ok(bw.front) && (!survey.basementRearWindows || ok(bw.rear))
    stepIncomplete = !winSet || !heightDone('basement')
    incompleteMessage = !winSet ? 'Enter the window size to continue'
      : !heightModeSet('basement') ? 'Choose how the height is measured to continue'
      : 'Enter the height to continue'
  } else if (isF1 && activeStep === 3) {
    stepIncomplete = ftInToInches(survey.outline.width) <= 0 || ftInToInches(survey.outline.length) <= 0
    incompleteMessage = 'Enter the width & length to continue'
  } else if (isF1 && activeStep === FRONTDOOR_STEP) {
    stepIncomplete = !survey.frontDoorSet
    incompleteMessage = 'Choose the front door side to continue'
  } else if (isF1 && activeStep === REARDOOR_STEP) {
    const rebuildUnmarked = survey.rearWallStable === false && !(survey.rebuildWalls ?? []).length
    stepIncomplete = !survey.rearDoorSet || survey.rearWallStable === undefined || rebuildUnmarked
    incompleteMessage = !survey.rearDoorSet ? 'Choose the rear door side to continue'
      : survey.rearWallStable === undefined ? 'Answer the rear wall condition to continue'
      : 'Tap the walls to be rebuilt to continue'
  } else if ((isF1 && activeStep === SIDEOPEN_STEP) || (!isF1 && activeStep === UPPER_SIDE_STEP)) {
    stepIncomplete = sideOpeningsAnswer(survey, activeFloor) === undefined
    incompleteMessage = 'Answer the side openings question to continue'
  } else if (activeStep === FLOORINTRO_STEP && activeFloor === 'f3' && layout !== 'flatback') {
    stepIncomplete = survey.thirdFloorFootprint === undefined
    incompleteMessage = 'Choose a footprint to continue'
  } else if (activeStep === CHIMNEY_STEP && fd) {
    // Existing chimneys: place each one (or tap "No chimney"), then say whether it stays.
    const chs = fd.interiorFeatures.chimneys
    const placedOrNone = fd.interiorFeatures.noChimneys === true || chs.length > 0
    stepIncomplete = !placedOrNone || chs.some(c => !c.action)
    incompleteMessage = fd.interiorFeatures.noChimneys === undefined && !chs.length ? 'Answer the chimney question to continue'
      : !placedOrNone ? 'Add the chimney, or tap No chimney' : 'Choose retain or demolish for each chimney'
  } else if (activeStep === STAIRCASE_STEP && fd) {
    stepIncomplete = !answered(fd.interiorFeatures.noStaircases, (fd.interiorFeatures.staircases ?? []).length)
    incompleteMessage = 'Answer the staircase question to continue'
  } else if (activeStep === PARTITION_STEP && fd) {
    stepIncomplete = !answered(fd.interiorFeatures.noPartitions, (fd.interiorFeatures.partitions ?? []).length)
    incompleteMessage = 'Answer the partitions question to continue'
  } else if (activeStep === HEIGHT_STEP) {
    stepIncomplete = !heightDone(activeFloor)
    incompleteMessage = !heightModeSet(activeFloor) ? 'Choose how the height is measured to continue' : 'Enter the height to continue'
  }

  // Top section tabs: General Info · 1st Floor · Basement · 2nd Floor · 3rd Floor · CHAP · Final
  const navItems = [
    { key: 'general', label: 'General Info', active: isGeneral && !surveyWide },
    ...keys.map(k => ({
      key: k,
      label: FLOOR_LABEL[k],
      active: !surveyWide && (k === 'f1' ? (isF1 && !isGeneral) : activeFloor === k),
      done: !!survey.floorLocked?.[k],
    })),
    { key: 'chap', label: 'CHAP Verification', active: onChap },
    { key: 'final', label: 'Final', active: onFinal },
  ]
  const goSection = (key: string) => {
    if (key === 'general') { if (!isGeneral) { setFloor('f1'); setStep(1) } }
    else if (key === 'f1') { if (!isF1 || isGeneral) { setFloor('f1'); setStep(layout === 'flatback' ? 3 : 2) } }
    else if (key === 'chap') { setStep(CHAP_STEP) }
    else if (key === 'final') { setStep(FINAL_STEP) }
    else setFloor(key as FloorKey)
  }

  const canGoBack = surveyWide
    ? true
    : isF1
      ? activeStep > 1
      : onBasement
        ? true
        : (activeStep > FLOORINTRO_STEP || floorIdx > 0)

  // Move forward one step/floor, no required-field gate. handleNext adds the
  // gate; the chimney/staircase "No" answers call this directly (answering No
  // IS completing the step, so there's nothing to gate and nothing more to show).
  const advance = () => {
    if (onFinal) { completeSurvey(); return }
    // CHAP is answered in two halves: front elevation → rear elevation → Final.
    if (onChap) {
      if (chapElevation === 'front') { setChapElevation('rear'); window.scrollTo({ top: 0, behavior: 'smooth' }); return }
      setStep(FINAL_STEP); return
    }
    // Basement is a single step — leaving it marks it done, same as any other floor.
    if (onBasement) {
      setFloorLocked('basement', true)
      const next = keys[floorIdx + 1]
      if (next) setFloor(next); else { setChapElevation('front'); setStep(CHAP_STEP) }
      return
    }

    if (isF1) {
      if (layout === 'flatback' && activeStep === 1) { setStep(3); return }
    } else {
      // Upper floors: plan overview → Side Openings → Chimney
      if (activeStep === FLOORINTRO_STEP) { setStep(UPPER_SIDE_STEP); return }
      if (activeStep === UPPER_SIDE_STEP) { setStep(CHIMNEY_STEP); return }
    }
    // Chimney → Staircase → Partitions → Floor-to-floor height, then next floor
    // or CHAP Site Verification → Final (every floor).
    if (activeStep < HEIGHT_STEP) { nextStep(); return }
    // Leaving the height step = this floor is done. Mark it saved/complete (data
    // is already persisted continuously — this is a visible checkpoint so the
    // surveyor knows this floor's inputs are locked in) before moving on.
    setFloorLocked(activeFloor, true)
    const next = keys[floorIdx + 1]
    if (next) setFloor(next)
    else { setChapElevation('front'); setStep(CHAP_STEP) }
  }

  const handleNext = () => {
    if (stepIncomplete) return   // this screen's required data isn't filled in yet
    advance()
  }

  const handlePrev = () => {
    if (onFinal) { setStep(CHAP_STEP); return }
    if (onChap && chapElevation === 'rear') { setChapElevation('front'); window.scrollTo({ top: 0, behavior: 'smooth' }); return }
    if (onChap) {
      // Go back to the last floor's height step (its final per-floor screen)
      setFloor(keys[keys.length - 1])
      setStep(HEIGHT_STEP)
      return
    }
    if (onBasement) { setFloor('f1'); setStep(PARTITION_STEP); return }
    if (isF1) {
      if (layout === 'flatback' && activeStep === 3) { setStep(1); return }
      prevStep()
    } else {
      if (activeStep === UPPER_SIDE_STEP) { setStep(FLOORINTRO_STEP); return }
      if (activeStep === CHIMNEY_STEP) { setStep(UPPER_SIDE_STEP); return }
      if (activeStep > FLOORINTRO_STEP) { prevStep(); return }
      // At the plan overview on non-F1 → back to previous floor
      const prev = keys[floorIdx - 1]
      if (prev) setFloor(prev)
    }
  }

  const nextLabel = onFinal
    ? 'Finish Survey'
    : onChap
      ? (chapElevation === 'front' ? 'Rear Elevation' : 'Final Details')
    : onBasement
      ? 'Finish Basement'
      : isLastFloor && activeStep === HEIGHT_STEP
        ? 'CHAP Verification'
        : activeStep === HEIGHT_STEP
          ? `Finish ${FLOOR_LABEL[activeFloor]}`
          : 'Next'

  return (
    <div className="flex flex-col min-h-screen bg-neutral-50">
      {/* Printable view */}
      <div className="print-only">
        <PrintAllFloors survey={survey} />
      </div>

      {/* Screen UI */}
      <header className="bg-neutral-800 px-4 py-3 no-print sticky top-0 z-20">
        <div className="max-w-2xl mx-auto flex items-center gap-3">
          <div className="flex-1 min-w-0"><Logo size={20} tone="light" /></div>
          <button onClick={goHome}
            className="flex items-center gap-1.5 text-xs font-semibold text-neutral-100/80 hover:text-neutral-100 ring-1 ring-neutral-100/25 hover:ring-neutral-100/50 px-3.5 py-1.5 rounded-full transition-all active:scale-[0.98]">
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

      {!isGeneral && !surveyWide && !onBasement && (
        <div className="bg-white border-b border-neutral-100 px-4 py-3 no-print">
          <div className="max-w-2xl mx-auto">
            <StepIndicator
              currentStep={activeStep}
              layout={layout}
              upper={!isF1}
              onStepClick={setStep}
            />
          </div>
        </div>
      )}

      <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-5 no-print">
        {onFinal ? (
          // Final step is survey-wide, not per-floor
          <StepFinal />
        ) : onChap ? (
          <StepChap />
        ) : isF1 ? (
          <>
            <StepContent step={activeStep} layout={layout} onAnsweredNo={advance} />
          </>
        ) : onBasement ? (
          <div className="flex flex-col gap-3">
            <Step12BasementDoor />
          </div>
        ) : activeStep === FLOORINTRO_STEP ? (
          <StepFloorIntro />
        ) : (
          <div className="flex flex-col gap-3">
            {activeStep !== HEIGHT_STEP && (
              <p className="text-xs text-neutral-500">
                {FLOOR_LABEL[activeFloor]} shares the same footprint as Floor 1.
              </p>
            )}
            {activeStep === UPPER_SIDE_STEP && <Step11SideOpenings key={activeFloor} />}
            {activeStep === CHIMNEY_STEP   && <Step8Chimney onAnsweredNo={advance} />}
            {activeStep === STAIRCASE_STEP && <Step9Staircase onAnsweredNo={advance} />}
            {activeStep === PARTITION_STEP && <Step10Partitions />}
            {activeStep === HEIGHT_STEP    && <StepFloorHeight />}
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
            {stepIncomplete ? (
              <span className="text-red-500 font-semibold">{incompleteMessage}</span>
            ) : (
              <span className="text-neutral-400">
                {onFinal
                  ? 'Final Details'
                  : onChap
                    ? 'CHAP Site Verification'
                  : isGeneral
                    ? 'General Info'
                    : isF1
                      ? '1st Floor'
                      : FLOOR_LABEL[activeFloor]}
              </span>
            )}
          </div>

          <button
            onClick={handleNext}
            disabled={stepIncomplete}
            className={cn(
              'flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-all shadow-float active:scale-[0.98]',
              stepIncomplete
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
