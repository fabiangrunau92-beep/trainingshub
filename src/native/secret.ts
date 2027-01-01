/**
 * API-Key verschlüsselt ablegen (Android Keystore, ab nativeVersion 5). Läuft vor dem ersten Zeichnen der App.
 * Aus localStorage verschwindet er erst, wenn das Zurücklesen denselben Wert ergab. Ältere App-Datei oder Browser: alles wie bisher.
 */
import { setKeyInStore, useSettings } from '../store/settingsStore'
import { FhNative, isNative, nativeVersion } from './native'

export const SECRET_NATIVE = 5

const save = async (value: string) => {
  await FhNative.secretSet({ value })
  if ((await FhNative.secretGet()).value !== value) throw new Error('Zurücklesen ergab einen anderen Wert')
}

export async function loadSecret(): Promise<void> {
  if (!isNative() || (await nativeVersion()) < SECRET_NATIVE) return
  try {
    const { value } = await FhNative.secretGet()
    // Klartext gibt es nur nach dem Umstieg, einem Import oder einem gescheiterten Speichern: dann ist er der neuere
    const plain = useSettings.getState().apiKey
    if (plain && plain !== value) await save(plain)
    setKeyInStore(false)
    useSettings.setState({ apiKey: plain || value })
    localStorage.removeItem('th2-key')
    useSettings.subscribe((s, p) => {
      if (s.apiKey === p.apiKey) return
      save(s.apiKey).catch(() => {
        // lieber lesbar gespeichert als beim nächsten Start verloren
        setKeyInStore(true)
        useSettings.setState({})
      })
    })
    console.info(`FH-SECRET ${plain || value ? 1 : 0}`)
  } catch {
    /* bleibt in localStorage */
  }
}
