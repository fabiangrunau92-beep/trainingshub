/** Eintrag aus update.json (scripts/update-json.mjs): Commit, Eltern, Texte, n = ändert native Teile */
export interface UpdateCommit {
  h: string
  p: string[]
  t: string[]
  n?: 1
}

export interface UpdateNotes {
  items: string[]
  /** true = genau die Änderungen seit der installierten Version, false = nur die letzten */
  exact: boolean
  /** seit der installierten Version wurden native Teile geändert → APK nötig */
  native: boolean
}

/** gleiche Version? (kurze und lange Commit-Kürzel vergleichbar) */
export const sameVersion = (a: string, b: string) => !!a && !!b && (a.startsWith(b) || b.startsWith(a))

/** Alles, was in der neuen Version steckt, in der installierten aber noch nicht (über Merges hinweg) */
export function notesSince(commits: UpdateCommit[], build: string): UpdateNotes {
  const have = new Set<string>()
  const byId = new Map(commits.map((c) => [c.h, c]))
  const start = commits.find((c) => sameVersion(c.h, build))
  const todo = start ? [start.h] : []
  for (let h = todo.pop(); h; h = todo.pop()) {
    if (have.has(h)) continue
    have.add(h)
    todo.push(...(byId.get(h)?.p ?? []))
  }
  const fresh = commits.filter((c) => !have.has(c.h))
  const items = [...new Set(fresh.flatMap((c) => c.t))]
  return start ? { items, exact: true, native: fresh.some((c) => c.n) } : { items: items.slice(0, 6), exact: false, native: /^[0-9a-f]{7,}$/.test(build) && fresh.some((c) => c.n) }
}
