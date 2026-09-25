import { useEffect, useRef, useState } from 'react'
import { MapPin, History, Search } from 'lucide-react'

// Type-ahead address field. Online: free OpenStreetMap search (Photon — built
// for search-as-you-type, no API key), biased toward Baltimore. Offline: the
// addresses already used in other projects on this device. Tap a suggestion
// to fill the field.

const PHOTON = 'https://photon.komoot.io/api/'
const BALTIMORE = { lat: 39.29, lon: -76.61 }
const BALTIMORE_BBOX = '-76.95,39.12,-76.35,39.55'   // Baltimore City + inner county (minLon,minLat,maxLon,maxLat)

const STATE_ABBR: Record<string, string> = {
  Maryland: 'MD', Virginia: 'VA', Pennsylvania: 'PA', Delaware: 'DE',
  'District of Columbia': 'DC', 'West Virginia': 'WV', 'New Jersey': 'NJ', 'New York': 'NY',
}
const STREET_ABBR: [RegExp, string][] = [
  [/^North /, 'N '], [/^South /, 'S '], [/^East /, 'E '], [/^West /, 'W '],
  [/ Street$/, ' St'], [/ Avenue$/, ' Ave'], [/ Road$/, ' Rd'], [/ Boulevard$/, ' Blvd'],
  [/ Drive$/, ' Dr'], [/ Place$/, ' Pl'], [/ Court$/, ' Ct'], [/ Lane$/, ' Ln'], [/ Terrace$/, ' Ter'],
]
const shortStreet = (s: string) => STREET_ABBR.reduce((acc, [re, to]) => acc.replace(re, to), s)

interface PhotonProps {
  type?: string; housenumber?: string; name?: string; street?: string
  city?: string; state?: string; postcode?: string; countrycode?: string
}

/** "1426 N Calvert St, Baltimore, MD 21202". A street match takes the house
 *  number the surveyor typed — OSM rarely has every rowhouse number. */
function formatHit(p: PhotonProps, typedNumber: string | null): string | null {
  if (p.countrycode && p.countrycode !== 'US') return null
  const street = p.type === 'street' ? p.name : p.street
  if (!street) return null
  const number = p.housenumber ?? typedNumber   // no number typed yet → just the street
  const place = [p.city, [p.state ? (STATE_ABBR[p.state] ?? p.state) : '', p.postcode ?? ''].filter(Boolean).join(' ')]
    .filter(Boolean).join(', ')
  return `${number ? `${number} ` : ''}${shortStreet(street)}${place ? `, ${place}` : ''}`
}

interface Suggestion { label: string; source: 'past' | 'map' }

export function AddressInput({ value, onChange, pastAddresses }: {
  value: string; onChange: (v: string) => void; pastAddresses: string[]
}) {
  const [open, setOpen] = useState(false)
  const [remote, setRemote] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const lastPicked = useRef<string | null>(null)

  // Online suggestions, fetched once typing pauses; stale requests are aborted.
  useEffect(() => {
    const q = value.trim()
    if (!open || q.length < 3 || q === lastPicked.current || !navigator.onLine) { setRemote([]); return }
    const ctrl = new AbortController()
    const t = setTimeout(async () => {
      setLoading(true)
      try {
        const typedNumber = q.match(/^(\d+[A-Za-z]?)\s/)?.[1] ?? null
        const search = async (extra: string) => {
          const url = `${PHOTON}?q=${encodeURIComponent(q)}&limit=8&lang=en&lat=${BALTIMORE.lat}&lon=${BALTIMORE.lon}&layer=house&layer=street${extra}`
          const json = await (await fetch(url, { signal: ctrl.signal })).json() as { features?: { properties: PhotonProps }[] }
          return [...new Set((json.features ?? []).map(f => formatHit(f.properties, typedNumber)).filter((l): l is string => !!l))]
        }
        // Baltimore area first (so "N Char…" means Charles St, not Charlotte NC);
        // only look further afield when nothing local matches.
        let labels = await search(`&bbox=${BALTIMORE_BBOX}`)
        if (!labels.length) labels = await search('')
        setRemote(labels.slice(0, 5))
      } catch { /* offline / aborted — keep showing past addresses */ }
      finally { setLoading(false) }
    }, 300)
    return () => { clearTimeout(t); ctrl.abort() }
  }, [value, open])

  const q = value.trim().toLowerCase()
  const past = pastAddresses.filter(a => !q || a.toLowerCase().includes(q)).filter(a => a !== value).slice(0, 3)
  const suggestions: Suggestion[] = [
    ...past.map(label => ({ label, source: 'past' as const })),
    ...remote.filter(l => !past.includes(l) && l !== value).map(label => ({ label, source: 'map' as const })),
  ]

  const pick = (label: string) => { lastPicked.current = label; onChange(label); setOpen(false) }

  return (
    <div className="relative mt-2">
      <MapPin size={16} className="absolute left-3 top-[1.35rem] -translate-y-1/2 text-neutral-400" />
      <input
        type="text"
        autoComplete="off"
        value={value}
        onChange={e => { lastPicked.current = null; onChange(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="e.g. 1234 N Charles St, Baltimore, MD"
        className="w-full border border-neutral-300 rounded-xl pl-9 pr-3 py-2.5 text-sm text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-plot-300 focus:border-plot-400 transition-all bg-white"
      />
      {open && (suggestions.length > 0 || loading) && (
        <ul className="absolute z-20 left-0 right-0 mt-1 bg-white border border-neutral-200 rounded-xl shadow-lg overflow-hidden">
          {suggestions.map(s => (
            <li key={`${s.source}-${s.label}`}>
              {/* pointerdown fires before the input's blur, so the tap always lands */}
              <button type="button" onPointerDown={e => { e.preventDefault(); pick(s.label) }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 text-left text-sm text-neutral-800 hover:bg-plot-50 active:bg-plot-100">
                {s.source === 'past'
                  ? <History size={14} className="text-neutral-400 shrink-0" />
                  : <Search size={14} className="text-plot-500 shrink-0" />}
                <span className="truncate">{s.label}</span>
              </button>
            </li>
          ))}
          {loading && suggestions.length === 0 && (
            <li className="px-3 py-2.5 text-xs text-neutral-400">Searching…</li>
          )}
        </ul>
      )}
    </div>
  )
}

