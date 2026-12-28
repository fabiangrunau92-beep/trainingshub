import { execSync } from 'node:child_process'
const PKG = 'io.github.fabiangrunau92.fitnesshub'
const sh = (c, soft = true) => { try { return execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim() } catch (e) { if (!soft) throw e; return 'FEHLER ' + (e.stdout ?? '') + (e.stderr ?? '') } }
const adb = (c) => sh(`adb shell ${JSON.stringify(c)}`)
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000))
const log = (...a) => console.log('»', ...a)
const dump = () => { adb('uiautomator dump /sdcard/u.xml'); return adb('cat /sdcard/u.xml') }
/** Knopf im Android-Fenster antippen */
async function tap(re, tries = 8) {
  for (let i = 0; i < tries; i++) {
    const x = dump()
    for (const n of x.match(/<node [^>]*>/g) ?? []) {
      const t = /text="([^"]*)"/.exec(n)?.[1] ?? ''
      if (!re.test(t)) continue
      const [, a, b, c, d] = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(n)
      adb(`input tap ${(+a + +c) / 2 | 0} ${(+b + +d) / 2 | 0}`)
      log('getippt:', t)
      return true
    }
    await wait(1.5)
  }
  log('kein Fenster mit', String(re))
  return false
}
let ws, id = 0
const open = new Map()
async function connect() {
  for (let i = 0; i < 30; i++) {
    const pid = adb(`pidof ${PKG}`).split(' ')[0]
    if (/^\d+$/.test(pid)) {
      sh(`adb forward tcp:9222 localabstract:webview_devtools_remote_${pid}`)
      try {
        const p = (await (await fetch('http://localhost:9222/json')).json()).find((x) => x.type === 'page')
        ws = new WebSocket(p.webSocketDebuggerUrl)
        await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })
        ws.onmessage = (m) => { const d = JSON.parse(m.data); open.get(d.id)?.(d); open.delete(d.id) }
        return
      } catch { /* noch nicht bereit */ }
    }
    await wait(2)
  }
  throw new Error('WebView nicht erreichbar')
}
const js = (expression) => new Promise((r) => { const i = ++id; const t = setTimeout(() => r('ZEIT'), 15000); open.set(i, (d) => { clearTimeout(t); r(d.result?.result?.value ?? JSON.stringify(d.result ?? d.error)) }); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })) })
const click = (label) => js(`(()=>{const b=[...document.querySelectorAll('button')].filter(e=>e.offsetParent&&(e.getAttribute('aria-label')===${JSON.stringify(label)}||e.textContent.trim()===${JSON.stringify(label)}));if(!b.length)return 'fehlt';b[0].click();return 'ok'})()`)
const row = () => js(`(()=>{const e=[...document.querySelectorAll('span')].find(x=>x.textContent==='Dienste aus Kalender');return e?e.parentElement.parentElement.innerText.replace(/\\n/g,' | '):'Zeile fehlt'})()`)
const store = () => js(`(()=>{const s=JSON.parse(localStorage.getItem('fh-shifts')||'null')?.state;return s?JSON.stringify({granted:s.granted,asked:s.asked,hist:s.hist,n:s.shifts.length,erste:s.shifts.slice(0,3).map(x=>x.day+' '+x.kind)}):'leer'})()`)
const top = () => adb('dumpsys activity activities | grep -m1 -E "topResumedActivity|mResumedActivity"')
async function settings() { log('Einstellungen', await click('Einstellungen')); await wait(1.5); log('System', await click('System')); await wait(1.5); log('Zeile:', await row()) }

sh('adb root'); await wait(4); sh('adb wait-for-device')
// Kalender mit Diensten anlegen
const Q = 'caller_is_syncadapter=true&account_name=t&account_type=LOCAL'
log(adb(`content insert --uri 'content://com.android.calendar/calendars?${Q}' --bind account_name:s:t --bind account_type:s:LOCAL --bind name:s:t --bind calendar_displayName:s:t --bind calendar_color:i:1 --bind calendar_access_level:i:700 --bind ownerAccount:s:t --bind visible:i:1 --bind sync_events:i:1`))
const cal = /_id=(\d+)/.exec(adb("content query --uri content://com.android.calendar/calendars --projection _id"))?.[1]
log('Kalender', cal)
const d = new Date(); d.setHours(0, 0, 0, 0)
for (const [off, h, len, t] of [[-40, 8, 7.5, 'Frühdienst'], [-2, 13, 7, 'Spätdienst'], [1, 8, 7.5, 'Frühdienst'], [2, 9, 8, 'Z Dienst'], [3, 13, 7, 'Spätdienst']]) {
  const b = +d + off * 864e5 + h * 36e5
  adb(`content insert --uri content://com.android.calendar/events --bind calendar_id:i:${cal} --bind title:s:'${t}' --bind dtstart:l:${b} --bind dtend:l:${b + len * 36e5} --bind eventTimezone:s:UTC`)
}
log(adb('content query --uri content://com.android.calendar/events --projection title:dtstart'))
log(sh('adb install -r -t android/app/build/outputs/apk/release/app-release.apk'))
adb(`am start -W -n ${PKG}/.MainActivity`)
await connect(); await wait(10)
log('A) erster Start: Abfrage ablehnen', await tap(/don.t allow/i, 12)); await wait(3)
log(await store())
adb(`am start -W -a android.intent.action.VIEW -d fitnesshub://setup/smoketest-key ${PKG}`); await wait(8)
await js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))"); await wait(1)
await settings()
log('B) Knopf, zweites Ablehnen', await click('Freigeben')); await wait(2)
log(await tap(/don.t allow/i)); await wait(2); log('Zeile:', await row()); log(await store())
log('C) Knopf nach zweimal Ablehnen', await click('Freigeben')); await wait(4); log('vorn:', top())
adb(`pm grant ${PKG} android.permission.READ_CALENDAR`)
adb('input keyevent KEYCODE_BACK'); await wait(2)
adb(`am start -W -n ${PKG}/.MainActivity`); await wait(6)
log('D) nach Freigabe in den Einstellungen, vorn:', top()); log('Zeile:', await row()); log(await store())
log('E) frisch: Knopf und Zulassen')
adb(`pm clear ${PKG}`); await wait(2); adb(`am start -W -n ${PKG}/.MainActivity`); await connect(); await wait(8)
log('erlauben', await tap(/^allow$/i, 12)); await wait(5); log(await store())
await js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))"); await wait(1)
await settings()
log('Neu lesen', await click('Neu lesen')); await wait(3); log('Zeile:', await row()); log(await store())
log(sh('adb logcat -d | grep -E "FH-SHIFTS|FATAL|AndroidRuntime" | tail -20'))
process.exit(0)
