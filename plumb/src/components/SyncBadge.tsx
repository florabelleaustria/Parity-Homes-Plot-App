import { Cloud, CloudOff, RefreshCw, TriangleAlert } from 'lucide-react'
import { useSyncStatus, syncNow } from '@/lib/sync'

const LOOK = {
  synced:  { icon: Cloud,         label: 'Synced',     title: 'Everyone on the team sees these projects' },
  syncing: { icon: RefreshCw,     label: 'Syncing',    title: 'Sending and fetching changes…' },
  offline: { icon: CloudOff,      label: 'Offline',    title: 'Saved on this device — it will sync when you are back online' },
  error:   { icon: TriangleAlert, label: 'Not synced', title: 'Could not reach the team cloud — tap to try again' },
} as const

/** Team-sync state for the header; tap to sync now. Hidden when sync isn't set up. */
export function SyncBadge() {
  const status = useSyncStatus(s => s.status)
  if (status === 'off') return null
  const { icon: Icon, label, title } = LOOK[status]
  return (
    <button onClick={() => { void syncNow() }} title={title} aria-label={`${label}. ${title}`}
      className={`flex items-center gap-1.5 font-semibold px-2.5 py-2 rounded-full text-[13px] transition-colors ${
        status === 'error' ? 'text-amber-300' : 'text-neutral-100/70 hover:text-neutral-100'}`}>
      <Icon size={15} className={status === 'syncing' ? 'animate-spin' : ''} />
      <span className="hidden min-[400px]:inline">{label}</span>
    </button>
  )
}
