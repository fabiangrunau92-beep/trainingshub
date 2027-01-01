/** Ein Thema einer Seite. `title` ist die Frage, die der Abschnitt beantwortet */
export interface ChapterDef {
  id: string
  title?: string
  lead?: string
}

export interface ChapterGroup {
  id: string
  ids: string[]
}

/**
 * Ordnet Abschnitte so, dass jedes Thema zusammensteht. Die Reihenfolge der Themen ergibt sich aus ihrem ersten Abschnitt,
 * innerhalb eines Themas bleibt die eigene Reihenfolge. Es geht nichts verloren: jede id kommt genau einmal vor.
 */
export function byChapter(ids: string[], of: (id: string) => string | undefined): ChapterGroup[] {
  const out: ChapterGroup[] = []
  for (const id of ids) {
    const c = of(id) ?? ''
    const g = out.find((x) => x.id === c)
    if (g) g.ids.push(id)
    else out.push({ id: c, ids: [id] })
  }
  return out
}

/** Abschnitt an die Stelle eines anderen ziehen; in ein fremdes Thema gezogen, wandert das ganze Thema dorthin */
export function dropInChapters(ids: string[], id: string, over: string, of: (id: string) => string | undefined): string[] {
  const g = byChapter(ids, of)
  const a = g.findIndex((x) => x.ids.includes(id))
  const b = g.findIndex((x) => x.ids.includes(over))
  if (a < 0 || b < 0) return ids
  const move = <T,>(l: T[], from: number, to: number) => {
    const r = [...l]
    r.splice(to, 0, ...r.splice(from, 1))
    return r
  }
  if (a !== b) return move(g, a, b).flatMap((x) => x.ids)
  const l = g[a].ids
  return g.flatMap((x, i) => (i === a ? move(l, l.indexOf(id), l.indexOf(over)) : x.ids))
}

/** Abschnitt um eine Stelle verschieben; am Rand seines Themas tauscht das ganze Thema den Platz */
export function moveInChapters(ids: string[], id: string, dir: -1 | 1, of: (id: string) => string | undefined): string[] {
  const g = byChapter(ids, of)
  const gi = g.findIndex((x) => x.ids.includes(id))
  if (gi < 0) return ids
  const l = [...g[gi].ids]
  const i = l.indexOf(id)
  const j = i + dir
  if (j >= 0 && j < l.length) {
    ;[l[i], l[j]] = [l[j], l[i]]
    g[gi] = { ...g[gi], ids: l }
  } else {
    const k = gi + dir
    if (k < 0 || k >= g.length) return ids
    ;[g[gi], g[k]] = [g[k], g[gi]]
  }
  return g.flatMap((x) => x.ids)
}
