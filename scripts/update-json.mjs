/**
 * update.json fürs Live-Update (CI, liegt neben dem Web-Bundle im Release):
 * Version, Prüfsumme und die letzten Änderungen, damit die App „Das ist neu“ zeigen kann.
 * Aufruf: node scripts/update-json.mjs web-<sha>.zip > update.json   (braucht die Git-Historie)
 *
 * Texte: Zeilen „Neu: …“ in der Commit-Beschreibung, sonst die Betreffzeile.
 * Merges und Betreffzeilen mit „Intern:“, „CI:“ oder „Starttest“ erscheinen nicht.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'

const zip = process.argv[2]
const data = readFileSync(zip)
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 64e6 })
const nativeSet = new Set(git('log', '-200', '--format=%H', '--', 'android', 'capacitor.config.ts').split('\n').filter(Boolean))

const commits = git('log', '-200', '--topo-order', '--format=%H%x1f%P%x1f%s%x1f%b%x1e')
  .split('\x1e')
  .map((r) => r.trim())
  .filter(Boolean)
  .map((r) => {
    const [h, p, s, b = ''] = r.split('\x1f')
    const parents = p.split(' ').filter(Boolean)
    const neu = [...b.matchAll(/^Neu:\s*(.+)$/gm)].map((m) => m[1].trim())
    const hidden = parents.length > 1 || /^(Intern|CI|Merge|Starttest)\b/i.test(s)
    return { h: h.slice(0, 12), p: parents.map((x) => x.slice(0, 12)), t: neu.length ? neu : hidden ? [] : [s], ...(nativeSet.has(h) && { n: 1 }) }
  })

process.stdout.write(
  JSON.stringify({
    version: /^web-([0-9a-f]{7,40})\.zip$/.exec(basename(zip))[1],
    date: new Date().toISOString(),
    checksum: createHash('sha256').update(data).digest('hex'),
    size: data.length,
    commits,
  }),
)
