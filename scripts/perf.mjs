/**
 * Prüfung auf flüssigen Lauf, aufgerufen über layout-check.mjs (gleiche erfundene Daten):
 *   npm run check:perf     (Vorschau muss laufen: npx vite preview --port 4173)
 * Der Prozessor wird 4-fach gebremst, um ein Handy anzunähern (kein Ersatz für das echte Gerät).
 *  - Start: bis die Reiter da sind, und längste Blockade danach (Historie über 16 Jahre)
 *  - Reiterwechsel: Tippen bis zum nächsten gezeichneten Bild
 *  - Scrollen: längste Blockade des Hauptthreads und Anteil Bilder über 50 ms
 *  - Ruhe: wie viel der Hauptthread rechnet, wenn niemand etwas tut
 * Grenzen in LIMIT; überschritten → Befund, Exit-Code 1. Es zählt der Median aus RUNS Durchgängen.
 */
export const LIMIT = { start: 6000, boot: 2500, tab: 500, block: 200, slow: 25, idle: 40 }
const RUNS = 3
const med = (l) => [...l].sort((a, b) => a - b)[l.length >> 1]

export async function perf(p, url, tabs) {
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('Performance.enable')
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  const busy = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration').value * 1000
  const out = []
  const add = (where, kind, val, unit, max) => out.push({ where, kind, val: Math.round(val), unit, max, bad: val > max })

  await p.addInitScript(() => { window.__long = []; new PerformanceObserver((l) => window.__long.push(...l.getEntries().map((e) => e.duration))).observe({ type: 'longtask', buffered: true }) })
  const starts = []
  for (let i = 0; i < RUNS; i++) {
    const t = Date.now()
    await p.goto(url)
    await p.getByRole('tab', { name: 'Heute', exact: true }).first().waitFor({ timeout: 30000 })
    starts.push(Date.now() - t)
  }
  add('App', 'Start', med(starts), 'ms', LIMIT.start)
  await p.waitForTimeout(8000) // Startbild und Vorab-Aufbau der Reiter abwarten
  add('App', 'Blockade beim Start', await p.evaluate(() => Math.max(0, ...window.__long)), 'ms', LIMIT.boot)

  const m = Object.fromEntries(tabs.map((t) => [t, { tab: [], block: [], slow: [], idle: [] }]))
  for (let i = 0; i < RUNS; i++) for (const t of tabs) {
    // sonst bliebe ab der zweiten Runde der Bericht offen und zählte als Fitness
    if (t === 'Fitness' && i) await p.evaluate(() => [...document.querySelectorAll('main [role="tab"]')].find((e) => e.textContent.trim() === 'Stand')?.click())
    m[t].tab.push(await p.evaluate((name) => new Promise((ok, no) => {
      // Bericht ist ein Unterreiter von Fitness, das in der Reihe direkt davor kommt
      const el = [...document.querySelectorAll(name === 'Bericht' ? 'main [role="tab"]' : 'nav [role="tab"]')].filter((e) => e.offsetParent !== null).find((e) => (e.getAttribute('aria-label') || e.innerText).trim() === name)
      if (!el) return no(new Error('Reiter fehlt: ' + name))
      const t0 = performance.now()
      el.click()
      requestAnimationFrame(() => requestAnimationFrame(() => ok(performance.now() - t0)))
    }), t))
    await p.waitForTimeout(1500)
    const b0 = await busy()
    await p.waitForTimeout(1500)
    m[t].idle.push(((await busy()) - b0) / 15)
    const s = await p.evaluate(() => new Promise((ok) => {
      const box = [...document.querySelectorAll('main, main *')].find((e) => e.offsetParent !== null && e.scrollHeight > e.clientHeight + 10 && /auto|scroll/.test(getComputedStyle(e).overflowY)) || document.scrollingElement
      const long = []
      const po = new PerformanceObserver((l) => long.push(...l.getEntries().map((e) => e.duration)))
      po.observe({ type: 'longtask' })
      const gaps = []
      const y0 = box.scrollTop
      let last = performance.now()
      const t0 = last
      const step = (now) => {
        gaps.push(now - last)
        last = now
        box.scrollTop += 25
        if (now - t0 < 2500) return requestAnimationFrame(step)
        const moved = box.scrollTop - y0
        setTimeout(() => { po.disconnect(); box.scrollTop = 0; ok({ block: Math.max(0, ...long), slow: (100 * gaps.filter((g) => g > 50).length) / gaps.length, moved, fits: box.scrollHeight <= box.clientHeight + 10 }) }, 100)
      }
      requestAnimationFrame(step)
    }))
    if (!s.moved && !s.fits) throw new Error(`${t}: Seite ließ sich nicht scrollen, Messung wertlos`)
    m[t].block.push(s.block)
    m[t].slow.push(s.slow)
  }
  for (const t of tabs) {
    add(t, 'Reiterwechsel', med(m[t].tab), 'ms', LIMIT.tab)
    add(t, 'Blockade beim Scrollen', med(m[t].block), 'ms', LIMIT.block)
    add(t, 'langsame Bilder', med(m[t].slow), '%', LIMIT.slow)
    add(t, 'Last in Ruhe', med(m[t].idle), '%', LIMIT.idle)
  }
  return out
}
