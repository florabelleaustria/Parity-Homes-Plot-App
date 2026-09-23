import { useSurveyStore } from '@/store/useSurveyStore'
import { PhotoStrip } from '@/components/PhotoStrip'

export function StepFinal() {
  const { activeSurvey, setAttachments, setFinalComments } = useSurveyStore()
  const survey = activeSurvey()
  if (!survey) return null

  const photos = survey.attachments ?? []


  return (
    <div className="flex flex-col gap-7">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Final Details</h2>
        <p className="text-sm text-neutral-500 mt-0.5">Any further comments, then site photos, before finishing.</p>
      </div>

      {/* ── Further comments (optional) ──────────────────────────── */}
      <div>
        <h3 className="text-sm font-semibold text-neutral-800 mb-1">Further Comments <span className="font-normal text-neutral-400">(optional)</span></h3>
        <p className="text-xs text-neutral-400 mb-3">
          Anything else worth noting about the property before exporting.
        </p>
        <textarea
          value={survey.finalComments ?? ''}
          onChange={e => setFinalComments(e.target.value)}
          placeholder="Further comments…"
          rows={4}
          className="w-full border border-neutral-300 rounded-xl px-3 py-2.5 text-sm text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-plot-300 focus:border-plot-400 transition-all bg-white resize-none"
        />
      </div>
      {/* ── Site & property photos (optional, bulk, no fixed slots) ── */}
      <div>
        <h3 className="text-sm font-semibold text-neutral-800 mb-1">Site Photos <span className="font-normal text-neutral-400">(optional)</span></h3>
        <p className="text-xs text-neutral-400 mb-3">
          Upload any photos of the site or property — facade, rear, side, interior, whatever's useful. Up to 5 photos.
        </p>
        <PhotoStrip photos={photos} label="Add site photos" onChange={setAttachments} />
      </div>

    </div>
  )
}
