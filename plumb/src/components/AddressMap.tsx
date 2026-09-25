import { useEffect, useState } from 'react'
import { ExternalLink, WifiOff } from 'lucide-react'
import { mapsUrl, mapsEmbedUrl } from '@/lib/maps'

/** Tracks the browser's online/offline state. */
function useOnline(): boolean {
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false)
    window.addEventListener('online', on); window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])
  return online
}

/**
 * Map preview under the address field. Waits for typing to pause before
 * loading, and shows a plain note instead when the device is offline — the
 * address itself is still saved and can be opened in Google Maps later.
 */
export function AddressMap({ address }: { address: string }) {
  const online = useOnline()
  const [shown, setShown] = useState(address.trim())
  useEffect(() => {
    const t = setTimeout(() => setShown(address.trim()), 900)
    return () => clearTimeout(t)
  }, [address])

  if (address.trim().length < 5) return null

  return (
    <div className="mt-2 flex flex-col gap-2">
      {online && shown.length >= 5 ? (
        <iframe
          title="Property location"
          src={mapsEmbedUrl(shown)}
          className="w-full h-48 rounded-xl border border-neutral-200 bg-neutral-100"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      ) : !online ? (
        <div className="flex items-center gap-2 rounded-xl border border-dashed border-neutral-300 bg-neutral-50 px-3 py-3 text-xs text-neutral-500">
          <WifiOff size={14} className="shrink-0" />
          No internet — the map will show once you're back online. The address is saved.
        </div>
      ) : null}
      <a href={mapsUrl(address)} target="_blank" rel="noopener noreferrer"
        className="self-start inline-flex items-center gap-1.5 text-xs font-semibold text-plot-600 hover:text-plot-700">
        <ExternalLink size={13} /> Open in Google Maps
      </a>
    </div>
  )
}
