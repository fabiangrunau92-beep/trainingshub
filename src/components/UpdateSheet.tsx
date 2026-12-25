import { CircleCheck, Download, RefreshCw, TriangleAlert } from 'lucide-react'
import { BUILD, checkForUpdate, installUpdate, postponeUpdate } from '../lib/updater'
import { tick } from '../lib/haptics'
import { useUpdate, type RemoteBundle } from '../store/updateStore'
import { colors } from '../theme/tokens'
import { APK_URL } from '../lib/links'
import { Sheet } from './Sheet'

const when = (iso?: string) => (iso ? new Date(iso).toLocaleString('de-DE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) + ' Uhr' : null)
const mb = (n?: number) => (n ? `${(n / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB` : null)

const primary = 'min-h-12 flex-1 rounded-lg bg-text px-4 text-sm font-semibold text-bg active:opacity-80'
const second = 'min-h-12 flex-1 rounded-lg border border-line px-4 text-sm active:bg-line'

function News({ remote }: { remote: RemoteBundle }) {
  const n = remote.notes
  return (
    <>
      <h3 className="label mt-4 mb-2">{n && !n.exact ? 'Zuletzt geändert' : 'Das ist neu'}</h3>
      {n?.items.length ? (
        <ul className="space-y-2">
          {n.items.map((t) => (
            <li key={t} className="flex gap-2.5 text-[14px] leading-snug">
              <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: colors.recGreen }} aria-hidden />
              <span className="min-w-0 break-words hyphens-auto">{t}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[14px] leading-snug text-label">{n ? 'Kleine Verbesserungen im Hintergrund.' : 'Die Liste der Änderungen ist gerade nicht erreichbar.'}</p>
      )}
      {n?.native && (
        <p className="mt-3 rounded-lg border border-line p-3 text-[13px] leading-snug">
          Ein Teil davon braucht die neue App-Datei:{' '}
          <a href={APK_URL} target="_blank" rel="noreferrer" className="font-semibold underline">
            APK herunterladen
          </a>
        </p>
      )}
    </>
  )
}

/** Update-Blatt: Suche, „Das ist neu“, Nachfrage vor dem Installieren, Fortschritt, Ergebnis */
export function UpdateSheet() {
  const { open, status, remote, percent, error, set } = useUpdate()
  const busy = status === 'loading' || status === 'installing'
  const close = () => (status === 'available' ? postponeUpdate() : set({ open: false }))
  return (
    <Sheet open={open} onClose={close} title="App-Update">
      <div aria-live="polite">
        {(status === 'checking' || status === 'idle') && (
          <p className="flex items-center gap-3 py-4 text-[15px]">
            <RefreshCw size={20} className="shrink-0 animate-spin text-label" aria-hidden />
            Suche nach einer neuen Version …
          </p>
        )}
        {status === 'current' && remote && (
          <>
            <p className="flex items-center gap-3 text-lg font-bold">
              <CircleCheck size={24} className="shrink-0" style={{ color: colors.recGreen }} aria-hidden />
              Du hast die neueste Version
            </p>
            <p className="mt-1.5 text-[13px] text-label">
              Version {BUILD}
              {when(remote.date) && `, erschienen am ${when(remote.date)}`}
            </p>
            <button type="button" className={`${second} mt-5 w-full`} onClick={() => set({ open: false })}>
              Schließen
            </button>
          </>
        )}
        {(status === 'available' || busy) && remote && (
          <>
            <p className="flex items-center gap-3 text-lg font-bold">
              <Download size={22} className="shrink-0" style={{ color: colors.strain }} aria-hidden />
              Neue Version verfügbar
            </p>
            <p className="mt-1.5 text-[13px] text-label">{[when(remote.date), mb(remote.size)].filter(Boolean).join(' · ')}</p>
            <News remote={remote} />
            {busy ? (
              <div className="mt-5">
                <p className="mb-2 text-[14px] font-medium">{status === 'installing' ? 'Wird installiert, die App startet neu …' : `Wird geladen … ${percent} %`}</p>
                <div className="h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Fortschritt" aria-valuemin={0} aria-valuemax={100} aria-valuenow={status === 'installing' ? 100 : percent}>
                  <div className="h-full rounded-full transition-[width]" style={{ width: `${status === 'installing' ? 100 : percent}%`, background: colors.recGreen }} />
                </div>
              </div>
            ) : (
              <>
                <p className="mt-5 text-[14px] font-medium">Jetzt installieren?</p>
                <p className="mt-0.5 text-[13px] text-label">Die App startet dabei kurz neu. Deine Daten bleiben erhalten.</p>
                <div className="mt-3 flex gap-2">
                  <button type="button" className={second} onClick={() => (tick(), postponeUpdate())}>
                    Später
                  </button>
                  <button type="button" className={primary} onClick={() => (tick(), void installUpdate())}>
                    Installieren
                  </button>
                </div>
              </>
            )}
          </>
        )}
        {status === 'error' && (
          <>
            <p className="flex items-center gap-3 text-lg font-bold">
              <TriangleAlert size={22} className="shrink-0" style={{ color: colors.recYellow }} aria-hidden />
              Das hat nicht geklappt
            </p>
            <p className="mt-2 text-[14px] leading-snug break-words">{error}</p>
            <div className="mt-5 flex gap-2">
              <button type="button" className={second} onClick={() => set({ open: false })}>
                Schließen
              </button>
              <button type="button" className={primary} onClick={() => (tick(), void checkForUpdate(true))}>
                Erneut versuchen
              </button>
            </div>
          </>
        )}
      </div>
    </Sheet>
  )
}
