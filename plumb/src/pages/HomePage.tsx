import { useRef, useState } from 'react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { Logo } from '@/components/Logo'
import { SyncBadge } from '@/components/SyncBadge'
import { MiniPlanSVG } from '@/components/MiniPlanSVG'
import {
  Plus, Trash2, MapPin, Calendar, MoreVertical, Pencil, Eye, FilePenLine, X, ChevronLeft,
  CheckCircle2, Circle, ListChecks, LifeBuoy, Download, Upload, FileDown, FileSpreadsheet, Share2, DraftingCompass, RotateCcw, ChevronRight,
} from 'lucide-react'
import { surveySections, isFinished } from '@/lib/sections'
import { exportExcel } from '@/lib/measure'
import { exportDxf } from '@/lib/dxf'
import { mapsUrl } from '@/lib/maps'
import { downloadBackup, parseBackup } from '@/lib/backup'
import { TRASH_DAYS, trashDaysLeft } from '@/lib/storage'
import type { Survey } from '@/types/survey'

function formatDate(iso: string) {
  // e.g. "Sep 26, 2026, 3:42 PM"
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}

function SurveyCard({ survey, onOpen, onMenu, selectable, selected, onToggle, onEdit, onSummary, onExport }: {
  survey: Survey; onOpen: () => void; onMenu: () => void
  selectable?: boolean; selected?: boolean; onToggle?: () => void
  onEdit: () => void; onSummary: () => void; onExport: () => void
}) {
  const finished = isFinished(survey)
  const act = 'flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold border transition-colors'
  return (
    <div className={`relative bg-white border rounded-2xl shadow-card transition-all duration-200 ${
      selectable && selected ? 'border-plot-400 ring-2 ring-plot-200' : 'border-neutral-200/80 hover:shadow-float hover:border-plot-200'}`}>
      <div className="p-3.5 flex items-center gap-3.5 cursor-pointer" onClick={selectable ? onToggle : onOpen}>
        {selectable && (
          selected
            ? <CheckCircle2 size={22} className="text-plot-500 flex-shrink-0" />
            : <Circle size={22} className="text-neutral-300 flex-shrink-0" />
        )}
        <div className="w-[68px] h-[68px] flex-shrink-0 bg-neutral-50 rounded-xl flex items-center justify-center p-2 border border-neutral-100">
          <MiniPlanSVG layout={survey.layout} mirrored={survey.mirrored} outline={survey.outline} className="w-full h-full" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 text-neutral-900">
            {survey.address ? (
              // Pin opens the property in Google Maps (the card itself opens the survey).
              <a href={mapsUrl(survey.address)} target="_blank" rel="noopener noreferrer"
                onClick={e => e.stopPropagation()} title="Open in Google Maps"
                className="-m-1 p-1 rounded-md text-plot-500 hover:bg-plot-50 flex-shrink-0">
                <MapPin size={13} />
              </a>
            ) : <MapPin size={13} className="text-plot-500 flex-shrink-0" />}
            <span className="text-[15px] font-bold truncate">{survey.address || 'Untitled property'}</span>
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <span className="inline-flex items-center text-[11px] font-semibold text-neutral-600 bg-neutral-100 rounded-md px-2 py-0.5 capitalize">
              {survey.layout.replace('-', ' ')}{survey.mirrored ? ' · mirrored' : ''}
            </span>
            {finished && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-plot-700 bg-plot-50 rounded-md px-2 py-0.5">
                <CheckCircle2 size={11} /> Finished
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 text-xs text-neutral-400 mt-1.5">
            <Calendar size={11} />
            <span>Modified {formatDate(survey.updatedAt)}</span>
          </div>
        </div>
        {!selectable && (
          <button
            onClick={e => { e.stopPropagation(); onMenu() }}
            className="self-start p-1.5 -mr-1 -mt-1 rounded-lg text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors"
            aria-label="Project menu"
          >
            <MoreVertical size={18} />
          </button>
        )}
      </div>
      {/* Finished projects: jump straight to what you need — no stepping through every screen */}
      {finished && !selectable && (
        <div className="flex gap-2 px-3.5 pb-3.5 -mt-1">
          <button onClick={onEdit} className={`${act} border-plot-200 bg-plot-50 text-plot-700 hover:bg-plot-100`}><Pencil size={13} /> Edit</button>
          <button onClick={onSummary} className={`${act} border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50`}><Eye size={13} /> Summary</button>
          <button onClick={onExport} className={`${act} border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50`}><Share2 size={13} /> Export</button>
        </div>
      )}
    </div>
  )
}

function SheetAction({ icon: Icon, label, sub, onClick, danger }: {
  icon: typeof Pencil; label: string; sub?: string; onClick: () => void; danger?: boolean
}) {
  return (
    <button onClick={onClick}
      className={`flex items-center gap-3 w-full px-3 py-3 rounded-xl text-left transition-colors ${
        danger ? 'text-red-600 hover:bg-red-50' : 'text-neutral-800 hover:bg-neutral-50'}`}>
      <span className={`w-9 h-9 rounded-lg flex items-center justify-center ${danger ? 'bg-red-50 text-red-500' : 'bg-neutral-100 text-neutral-600'}`}>
        <Icon size={17} />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-semibold">{label}</span>
        {sub && <span className="block text-xs text-neutral-400 truncate">{sub}</span>}
      </span>
    </button>
  )
}

export function HomePage() {
  const { surveys, newSurvey, openSurvey, viewSurvey, editSurveyAt, exportPdf, renameSurvey, removeSurvey, removeSurveys, restoreSurveys, goLanding,
    trash, restoreFromTrash, deleteForever } = useSurveyStore()
  const [binOpen, setBinOpen] = useState(false)
  const noRoom = () => alert('Not enough storage on this device — download a backup first, then try again.')
  const [editFor, setEditFor] = useState<Survey | null>(null)
  const [exportFor, setExportFor] = useState<Survey | null>(null)
  const [backupOpen, setBackupOpen] = useState(false)
  const [backupMsg, setBackupMsg] = useState<string | null>(null)
  const restoreRef = useRef<HTMLInputElement>(null)

  const onRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const { added, skipped } = restoreSurveys(parseBackup(await file.text()))
      setBackupMsg(added
        ? `Restored ${added} project${added > 1 ? 's' : ''}${skipped ? ` (${skipped} already up to date)` : ''}.`
        : 'Everything in this backup is already here — nothing to restore.')
    } catch (err) {
      const full = err instanceof DOMException && err.name === 'QuotaExceededError'
      setBackupMsg(full ? 'Not enough storage on this device to restore this backup.' : 'That file is not a Plot backup.')
    }
  }
  const [menuFor, setMenuFor] = useState<Survey | null>(null)
  const [renaming, setRenaming] = useState<Survey | null>(null)
  const [renameVal, setRenameVal] = useState('')
  const [selectMode, setSelectMode] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const sorted = [...surveys].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))

  const startRename = (s: Survey) => { setMenuFor(null); setRenaming(s); setRenameVal(s.address) }
  const commitRename = () => {
    if (renaming) renameSurvey(renaming.id, renameVal.trim())
    setRenaming(null)
  }

  const exitSelect = () => { setSelectMode(false); setSelected(new Set()) }
  const toggleSelect = (id: string) => setSelected(prev => {
    const next = new Set(prev)
    next.has(id) ? next.delete(id) : next.add(id)
    return next
  })
  const deleteSelected = () => {
    const n = selected.size
    if (n === 0) return
    if (confirm(`Delete ${n} project${n > 1 ? 's' : ''}? ${n > 1 ? 'They stay' : 'It stays'} in Recently deleted for ${TRASH_DAYS} days.`)) {
      if (!removeSurveys([...selected])) return noRoom()
      exitSelect()
    }
  }

  return (
    <div className="flex flex-col min-h-screen bg-blueprint">
      {/* Header */}
      <header className="bg-neutral-800 px-4 py-3 sticky top-0 z-10">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-2">
          {selectMode ? (
            <>
              <span className="text-sm font-semibold text-neutral-100">
                {selected.size} selected
              </span>
              <button
                onClick={exitSelect}
                className="text-sm font-semibold text-neutral-100/80 hover:text-neutral-100 px-3 py-2 rounded-full transition-colors"
              >
                Cancel
              </button>
            </>
          ) : (
            <>
              <button onClick={goLanding} className="flex items-center gap-1 text-neutral-100/60 hover:text-neutral-100 transition-colors min-w-0">
                <ChevronLeft size={16} className="shrink-0" />
                <Logo size={20} tone="light" sub={false} />
              </button>
              <div className="flex items-center gap-1.5">
                <SyncBadge />
                <button
                  onClick={() => { setBackupMsg(null); setBackupOpen(true) }}
                  className="flex items-center gap-1.5 text-neutral-100/80 hover:text-neutral-100 ring-1 ring-neutral-100/25 hover:ring-neutral-100/50 font-semibold px-3 py-2 rounded-full text-[13px] transition-all active:scale-[0.98]"
                  aria-label="Backup"
                >
                  <LifeBuoy size={15} /> <span className="hidden min-[400px]:inline">Backup</span>
                </button>
                {surveys.length > 0 && (
                  <button
                    onClick={() => setSelectMode(true)}
                    className="flex items-center gap-1.5 text-neutral-100/80 hover:text-neutral-100 ring-1 ring-neutral-100/25 hover:ring-neutral-100/50 font-semibold px-3 py-2 rounded-full text-[13px] transition-all active:scale-[0.98]"
                    aria-label="Select"
                  >
                    <ListChecks size={15} /> <span className="hidden min-[400px]:inline">Select</span>
                  </button>
                )}
                <button
                  onClick={newSurvey}
                  className="flex items-center gap-1.5 bg-plot-300 hover:bg-plot-200 text-neutral-800 font-semibold px-3.5 py-2 rounded-full text-[13px] transition-all active:scale-[0.98]"
                >
                  <Plus size={15} strokeWidth={2.5} /> New
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-xl mx-auto w-full px-4 py-5">
        <div className="flex items-baseline justify-between mb-4 px-1">
          <h1 className="text-xl font-extrabold text-neutral-900 tracking-tight">Projects</h1>
          <span className="text-xs font-medium text-neutral-400">
            {surveys.length} {surveys.length === 1 ? 'project' : 'projects'}
          </span>
        </div>

        {sorted.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-20 gap-5 animate-fade">
            <div className="w-20 h-20 rounded-2xl bg-white border border-neutral-200 shadow-card flex items-center justify-center">
              <Logo size={44} showText={false} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-neutral-900">No projects yet</h2>
              <p className="text-neutral-500 text-sm mt-1.5 max-w-xs">
                Create your first survey to start capturing measurements.
              </p>
            </div>
            <button onClick={newSurvey}
              className="flex items-center gap-2 bg-plot-500 hover:bg-plot-600 text-white font-semibold px-6 py-3 rounded-xl transition-all shadow-float active:scale-[0.98]">
              <Plus size={18} /> New Project
            </button>
          </div>
        ) : (
          <div className={`flex flex-col gap-3 ${selectMode ? 'pb-24' : ''}`}>
            {sorted.map((s, i) => (
              <div key={s.id} className="animate-rise" style={{ animationDelay: `${Math.min(i * 40, 200)}ms` }}>
                <SurveyCard
                  survey={s}
                  onOpen={() => openSurvey(s.id)}
                  onMenu={() => setMenuFor(s)}
                  selectable={selectMode}
                  selected={selected.has(s.id)}
                  onToggle={() => toggleSelect(s.id)}
                  onEdit={() => setEditFor(s)}
                  onSummary={() => viewSurvey(s.id)}
                  onExport={() => setExportFor(s)}
                />
              </div>
            ))}
          </div>
        )}

        {trash.length > 0 && !selectMode && (
          <button onClick={() => setBinOpen(true)}
            className="mt-5 w-full flex items-center gap-2.5 px-3.5 py-3 rounded-2xl border border-dashed border-neutral-300 text-neutral-600 hover:bg-white/70 hover:border-neutral-400 transition-colors">
            <Trash2 size={16} className="text-neutral-400" />
            <span className="flex-1 text-left text-sm font-semibold">Recently deleted</span>
            <span className="text-xs font-medium text-neutral-400">{trash.length}</span>
            <ChevronRight size={16} className="text-neutral-400" />
          </button>
        )}
      </main>

      {/* Batch-delete bar (selection mode) */}
      {selectMode && (
        <div className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur border-t border-neutral-200 px-4 py-3 shadow-[0_-1px_3px_rgba(16,24,40,0.04)]">
          <div className="max-w-xl mx-auto">
            <button
              onClick={deleteSelected}
              disabled={selected.size === 0}
              className={`w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold transition-colors ${
                selected.size === 0
                  ? 'bg-neutral-100 text-neutral-400 cursor-not-allowed'
                  : 'bg-red-600 hover:bg-red-700 text-white'}`}
            >
              <Trash2 size={16} /> Delete {selected.size > 0 ? `(${selected.size})` : 'selected'}
            </button>
          </div>
        </div>
      )}

      {/* Project action sheet */}
      {menuFor && (
        <>
          <div className="fixed inset-0 z-40 bg-black/30 animate-fade" onClick={() => setMenuFor(null)} />
          <div className="fixed bottom-0 left-0 right-0 z-50 animate-rise">
            <div className="max-w-xl mx-auto bg-white rounded-t-3xl shadow-lift border-t border-neutral-200 p-4 pb-6">
              <div className="flex items-center gap-3 px-1 pb-3 mb-1 border-b border-neutral-100">
                <div className="w-11 h-11 flex-shrink-0 bg-neutral-50 rounded-lg flex items-center justify-center p-1.5 border border-neutral-100">
                  <MiniPlanSVG layout={menuFor.layout} mirrored={menuFor.mirrored} outline={menuFor.outline} className="w-full h-full" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold text-neutral-900 truncate">{menuFor.address || 'Untitled property'}</div>
                  <div className="text-xs text-neutral-400 capitalize">{menuFor.layout.replace('-', ' ')}</div>
                </div>
                <button onClick={() => setMenuFor(null)} className="text-neutral-400 hover:text-neutral-700 p-1"><X size={18} /></button>
              </div>
              <SheetAction icon={FilePenLine} label="Open & edit" sub="Continue the survey" onClick={() => { const s = menuFor; setMenuFor(null); openSurvey(s.id) }} />
              <SheetAction icon={Eye} label="View summary" sub="Read-only review & export" onClick={() => { const s = menuFor; setMenuFor(null); viewSurvey(s.id) }} />
              <SheetAction icon={Pencil} label="Rename" sub="Change the address" onClick={() => startRename(menuFor)} />
              <SheetAction icon={Download} label="Download backup" sub="Save a recovery file of this project" onClick={() => { const s = menuFor; setMenuFor(null); downloadBackup([s], s.address) }} />
              <div className="my-1.5 h-px bg-neutral-100" />
              <SheetAction icon={Trash2} label="Delete project" sub={`Kept in Recently deleted for ${TRASH_DAYS} days`} danger
                onClick={() => { const s = menuFor; setMenuFor(null); if (confirm(`Delete this project? It stays in Recently deleted for ${TRASH_DAYS} days.`) && !removeSurvey(s.id)) noRoom() }} />
            </div>
          </div>
        </>
      )}

      {/* Edit a finished project — pick the section to jump into */}
      {editFor && (
        <>
          <div className="fixed inset-0 z-40 bg-black/30 animate-fade" onClick={() => setEditFor(null)} />
          <div className="fixed bottom-0 left-0 right-0 z-50 animate-rise">
            <div className="max-w-xl mx-auto bg-white rounded-t-3xl shadow-lift border-t border-neutral-200 p-4 pb-6">
              <div className="flex items-center justify-between px-1 pb-3 mb-2 border-b border-neutral-100">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-neutral-900">Edit project</h3>
                  <p className="text-xs text-neutral-400 mt-0.5 truncate">{editFor.address || 'Untitled property'} · go straight to the part to change</p>
                </div>
                <button onClick={() => setEditFor(null)} className="text-neutral-400 hover:text-neutral-700 p-1"><X size={18} /></button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {surveySections(editFor).map(sec => (
                  <button key={sec.label} onClick={() => { const s = editFor; setEditFor(null); editSurveyAt(s.id, sec.floor, sec.step) }}
                    className="py-3 rounded-xl border border-plot-200 bg-plot-50 text-plot-700 hover:bg-plot-100 text-sm font-semibold transition-colors">
                    {sec.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Export a finished project */}
      {exportFor && (
        <>
          <div className="fixed inset-0 z-40 bg-black/30 animate-fade" onClick={() => setExportFor(null)} />
          <div className="fixed bottom-0 left-0 right-0 z-50 animate-rise">
            <div className="max-w-xl mx-auto bg-white rounded-t-3xl shadow-lift border-t border-neutral-200 p-4 pb-6">
              <div className="flex items-center justify-between px-1 pb-3 mb-1 border-b border-neutral-100">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-neutral-900">Export</h3>
                  <p className="text-xs text-neutral-400 mt-0.5 truncate">{exportFor.address || 'Untitled property'}</p>
                </div>
                <button onClick={() => setExportFor(null)} className="text-neutral-400 hover:text-neutral-700 p-1"><X size={18} /></button>
              </div>
              <SheetAction icon={FileDown} label="PDF report" sub="Opens the print dialog — choose Save as PDF"
                onClick={() => { const s = exportFor; setExportFor(null); exportPdf(s.id) }} />
              <SheetAction icon={FileSpreadsheet} label="Excel spreadsheet" sub="All measurements, one sheet per section"
                onClick={() => { const s = exportFor; setExportFor(null); exportExcel(s) }} />
              <SheetAction icon={DraftingCompass} label="CAD drawing (.dxf)" sub="Floor plans with wall lengths — opens in AutoCAD, save as .dwg there"
                onClick={() => { const s = exportFor; setExportFor(null); exportDxf(s) }} />
              <SheetAction icon={Download} label="Backup file" sub="Recovery copy of this project"
                onClick={() => { const s = exportFor; setExportFor(null); downloadBackup([s], s.address) }} />
            </div>
          </div>
        </>
      )}

      {/* Backup & restore sheet */}
      {backupOpen && (
        <>
          <div className="fixed inset-0 z-40 bg-black/30 animate-fade" onClick={() => setBackupOpen(false)} />
          <div className="fixed bottom-0 left-0 right-0 z-50 animate-rise">
            <div className="max-w-xl mx-auto bg-white rounded-t-3xl shadow-lift border-t border-neutral-200 p-4 pb-6">
              <div className="flex items-center justify-between px-1 pb-3 mb-1 border-b border-neutral-100">
                <div>
                  <h3 className="text-base font-bold text-neutral-900">Backup &amp; recovery</h3>
                  <p className="text-xs text-neutral-400 mt-0.5">Keep a recovery file somewhere safe (Files, Drive, email) in case this device loses its data.</p>
                </div>
                <button onClick={() => setBackupOpen(false)} className="text-neutral-400 hover:text-neutral-700 p-1"><X size={18} /></button>
              </div>
              <SheetAction icon={Download} label="Download backup of all projects"
                sub={surveys.length ? `${surveys.length} project${surveys.length === 1 ? '' : 's'}, photos included` : 'No projects yet'}
                onClick={() => { if (surveys.length) downloadBackup(surveys) }} />
              <SheetAction icon={Upload} label="Restore from backup file" sub="Bring projects back from a .json backup"
                onClick={() => restoreRef.current?.click()} />
              {trash.length > 0 && (
                <SheetAction icon={Trash2} label="Recently deleted" sub={`${trash.length} project${trash.length === 1 ? '' : 's'} — restore within ${TRASH_DAYS} days`}
                  onClick={() => { setBackupOpen(false); setBinOpen(true) }} />
              )}
              <input ref={restoreRef} type="file" accept="application/json,.json" className="hidden" onChange={onRestoreFile} />
              {backupMsg && <p className="mt-2 px-3 text-sm font-medium text-plot-700">{backupMsg}</p>}
            </div>
          </div>
        </>
      )}

      {/* Recently deleted (bin) */}
      {binOpen && (
        <>
          <div className="fixed inset-0 z-40 bg-black/30 animate-fade" onClick={() => setBinOpen(false)} />
          <div className="fixed bottom-0 left-0 right-0 z-50 animate-rise">
            <div className="max-w-xl mx-auto bg-white rounded-t-3xl shadow-lift border-t border-neutral-200 p-4 pb-6 max-h-[85vh] flex flex-col">
              <div className="flex items-start justify-between gap-3 px-1 pb-3 mb-1 border-b border-neutral-100">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-neutral-900">Recently deleted</h3>
                  <p className="text-xs text-neutral-400 mt-0.5">Projects are removed for good {TRASH_DAYS} days after they were deleted.</p>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  {trash.length > 0 && (
                    <button onClick={() => { if (confirm(`Permanently delete all ${trash.length} project${trash.length === 1 ? '' : 's'} in Recently deleted? This cannot be undone.`)) deleteForever(trash.map(t => t.survey.id)) }}
                      className="text-xs font-semibold text-red-600 hover:bg-red-50 px-2.5 py-1.5 rounded-lg transition-colors">
                      Empty
                    </button>
                  )}
                  <button onClick={() => setBinOpen(false)} className="text-neutral-400 hover:text-neutral-700 p-1"><X size={18} /></button>
                </div>
              </div>
              {trash.length === 0 ? (
                <p className="py-8 text-center text-sm text-neutral-400">Nothing here.</p>
              ) : (
                <div className="overflow-y-auto -mx-1 px-1">
                  {trash.map(t => {
                    const days = trashDaysLeft(t)
                    return (
                      <div key={t.survey.id} className="flex items-center gap-3 py-2.5 border-b border-neutral-100 last:border-0">
                        <div className="w-11 h-11 flex-shrink-0 bg-neutral-50 rounded-lg flex items-center justify-center p-1.5 border border-neutral-100">
                          <MiniPlanSVG layout={t.survey.layout} mirrored={t.survey.mirrored} outline={t.survey.outline} className="w-full h-full" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-bold text-neutral-900 truncate">{t.survey.address || 'Untitled property'}</div>
                          <div className={`text-xs ${days <= 3 ? 'text-red-500' : 'text-neutral-400'}`}>
                            {days} day{days === 1 ? '' : 's'} left
                          </div>
                        </div>
                        <button onClick={() => { if (!restoreFromTrash([t.survey.id])) noRoom() }}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-plot-200 bg-plot-50 text-plot-700 hover:bg-plot-100 text-xs font-semibold transition-colors">
                          <RotateCcw size={13} /> Restore
                        </button>
                        <button onClick={() => { if (confirm('Permanently delete this project? This cannot be undone.')) deleteForever([t.survey.id]) }}
                          className="p-2 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 transition-colors" aria-label="Delete forever">
                          <Trash2 size={15} />
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Rename sheet */}
      {renaming && (
        <>
          <div className="fixed inset-0 z-40 bg-black/30 animate-fade" onClick={() => setRenaming(null)} />
          <div className="fixed bottom-0 left-0 right-0 z-50 animate-rise">
            <div className="max-w-xl mx-auto bg-white rounded-t-3xl shadow-lift border-t border-neutral-200 p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-neutral-900">Rename project</h3>
                <button onClick={() => setRenaming(null)} className="text-neutral-400 hover:text-neutral-700"><X size={18} /></button>
              </div>
              <label className="block text-xs font-semibold text-neutral-500 mb-1.5">Property address</label>
              <input
                autoFocus
                value={renameVal}
                onChange={e => setRenameVal(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') commitRename() }}
                placeholder="e.g. 1426 N Calvert St"
                className="w-full border border-neutral-300 rounded-xl px-3.5 py-3 text-[15px] text-neutral-900 placeholder:text-neutral-400 focus:border-plot-400 focus:ring-2 focus:ring-plot-100 outline-none transition-all"
              />
              <div className="flex gap-2 mt-4">
                <button onClick={() => setRenaming(null)}
                  className="flex-1 py-3 rounded-xl border border-neutral-200 text-neutral-600 font-semibold text-sm hover:bg-neutral-50 transition-colors">
                  Cancel
                </button>
                <button onClick={commitRename}
                  className="flex-1 py-3 rounded-xl bg-plot-500 hover:bg-plot-600 text-white font-semibold text-sm transition-colors">
                  Save
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
