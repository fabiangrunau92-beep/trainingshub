/**
 * Worte verstehen: Umgangssprache, einfaches Deutsch und Tippfehler, bevor ein Muster die Frage liest.
 *
 * Kein Modell und keine Statistik: Ein unbekanntes Wort wird nur dann ersetzt, wenn genau ein bekanntes Wort sehr nah liegt
 * (ein Buchstabe anders, ab sieben Buchstaben zwei). Bekannte Wörter bleiben immer, wie sie sind. Ist es nicht eindeutig,
 * bleibt das Wort stehen, und der Coach fragt nach, statt zu raten.
 */

/** Kurzformen und Gesprochenes; Reihenfolge zählt */
const SAY: [RegExp, string][] = [
  [/^ (?:dann )?lieber (morgen|uebermorgen|am \w+tag) $/, ' verschieb es auf $1 '],
  [/ (wieviele|wievile|wievielle|wivil|wivile|wi viel|wi viele|wie vile|wie fiele|wifiel|wievil) /g, ' wie viele '], [/ (wieviel|wie vil|wie fiel|wi vil) /g, ' wie viel '], [/ wieviel(?=[a-z])/g, ' wie viel '],
  [/ (wi) /g, ' wie '], [/ (wielang|wie lang) /g, ' wie lange '], [/ (wieoft) /g, ' wie oft '], [/ (wieweit) /g, ' wie weit '],
  [/ (is|iss|isch) /g, ' ist '], [/ (nich|nit|net|ned|nix nicht) /g, ' nicht '], [/ (nix|nichs) /g, ' nichts '], [/ (un|u) (?=[a-z])/g, ' und '], [/ (ma) /g, ' mal '],
  [/ (ausm) /g, ' aus dem '], [/ (aufm) /g, ' auf dem '], [/ (beim) (training|lauf) /g, ' im $2 '], [/ (gabs) /g, ' gab es '], [/ (wars) /g, ' war es '], [/ (gehts) /g, ' geht es '], [/ (hats) /g, ' hat es '], [/ (habs|hab) /g, ' habe '],
  [/ (heut|heude|hoite|heuet) /g, ' heute '], [/ (gestan|gestarn|gesdern|gestren|gerstern|gersten|gestrn|gester) /g, ' gestern '], [/ (morge|morgn) /g, ' morgen '], [/ (jz|jetz|jezt|jetzt grad|grad|grade) /g, ' '],
  [/ (heist|heiss(?= das)|haist) /g, ' heisst '], [/ (weist|weiss) du /g, ' weisst du '], [/ (gehn) /g, ' gehen '], [/ (schlafn) /g, ' schlafen '], [/ (laufn) /g, ' laufen '], [/ (fahrn) /g, ' fahren '], [/ (machn) /g, ' machen '],
  [/ (schlaf|mach|fahr|trainier|lauf|brauch|geh|nehm|schaff|werd|wuerd|reagier|vertrag|verkraft) ich /g, ' $1e ich '], [/ (bock) /g, ' lust '], [/ (kp|ka|keine ahnung) /g, ' '], [/ (nen|nem|ne|ner|n) (?!$)/g, ' eine '],
  [/ (radln|radeln|biken|radfahrn) /g, ' radfahren '], [/ (joggn) /g, ' joggen '], [/ (trainiern|trainirn|treniren) /g, ' trainieren '], [/ (std|stdn) /g, ' stunden '], [/ (kilometa|klm|kilometr) /g, ' kilometer '], [/ (ruhe puls|ruhpuls) /g, ' ruhepuls '], [/ (h r v|hvr|hrf|hrw) /g, ' hrv '],
]
/** zweimal, weil sich benachbarte Kurzformen ein Leerzeichen teilen */
export const plain = (s: string) => [0, 1].reduce((x) => SAY.reduce((t, [a, b]) => t.replace(a, b), x), s)

/** Worte, auf die berichtigt werden darf: Tage, Messwerte, Sport, häufige Verben */
export const LEXICON = ('periodisierung regeneration ueberlastung superkompensation trainingsreiz intensitaet anaerob aerob heute gestern vorgestern morgen uebermorgen montag dienstag mittwoch donnerstag freitag samstag sonntag woche wochen monat monate jahr nacht tage wochenende ' +
  'schritte schritten schlaf schlafe schlafen geschlafen ruhepuls puls gewicht wiege kilometer hoehenmeter kalorien etagen stunden minuten erholung erholt fitness fitnesspunkte tageslast trainingslast belastung stress leistung schwelle tempo ' +
  'training trainieren trainiere trainiert einheit einheiten laufen gelaufen radfahren fahrrad gefahren joggen krafttraining intervalle workout uebungen dehnen stabilitaet becken ' +
  'muede erschoepft kaputt muskelkater schmerzen krank erkaeltet verletzt fieber knie ruecken huefte fortschritte verbessern schneller besser langsamer schlechter gesunken gestiegen niedrig hoeher niedriger weniger ' +
  'wochenplan plane pause ruhetag pausieren verschieben verschieb verschiebe kuerzer lockerer leichter haerter anstrengend warum wieso weshalb wann welche welcher welches vergleich vergleiche durchschnitt insgesamt ' +
  'nachtdienst uebertrainiert halbmarathon marathon wettkampf tageslimit motivation analysiere bedeutet regeneration kopfschmerzen abgenommen zugenommen abnehmen').split(' ')

/** alltägliche Wörter, die einem Wort aus der Liste ähneln und trotzdem richtig sind */
const COMMON = new Set(('aber alle allein alles also andere anders anfang arbeit arbeite auch auge augen baue beide beine bekomme bereit besonders besten bett bezug bild bitte bleib bleibe bleiben brauche brauchen bringen daheim danach daran darauf darum dauer deine denke denken deshalb deutsch dicht dinge direkt doch draussen durch eben ehrlich eigene einfach einige ende endlich energie erste erzaehl erzaehle essen etwas familie fehlt feier feiern fenster fertig film finde finden frage fragen frau freue freund frueh fuehle fuehlen fuehlt ganze ganzen garten geben gegen gehe gehen gekauft geladen gefallen gefahr genau genug gerne geschaffen gesund gewinnt gewonnen glaube gleich glueck grosse grund gutes habe haben haelt halte halten hause heisst helfen hilft hilfe hinten hunger hund idee immer jeder kaffee kalt kann kannst katze kaufe kaufen keine kennst kinder kleine koche kochen komme kommen komplett konnte kopf kurze laden lange langen lassen laeuft leben lecker leicht leichte leider lesen leute lieber liege liegt links macht machen machst manchmal mann meine mehr meinst meisten mensch menschen mich mittag moechte muessen musik musste mutter nachher naechste naechsten name nehmen neben neue nichts niemand noch nochmal normal nutze oben oder ohne okay partner passt passieren plan platz problem rechts regen reicht reise rest richtig rolle ruhig sache sachen sagen sagst schaffe schaffen schaue scherz scherzen schlagen schlaff schlafend schlau scharf schlecht schlechte schlimm schnell schnelle schoen schon schule schwer schwere sehen sehr seite seiten selbst setze sicher sieht sinn sitze sollte sonst spaet spaeter spass spiel spielen sprechen stadt starte stehe steht stelle stimmt strasse suche super tasche teil teile tragen treffen trinke trinken trotzdem tuer unter urlaub vater verstehe verstehen viele vielen vielleicht voll vorher wahl warm warte warten waere waren wasser wegen weiter weitere welt weltmeister wenig werde werden wetter wichtig wieder wiegen wirklich wissen wohin wohl wollen wuerde zeige zeigen zeit ziehen ziel ziele zimmer zuhause zurueck zusammen zuviel zwischen witz witze steuer steuern machte gemacht gesagt gesehen gegessen gegangen bewege bewegt bewegung stark staerker stunde minute monats monaten tagen tages jahre jahren letzte letzten letzter letztes laenger laengster laengste weitester kuerzen locker intensiv hart harte harten verletzung verbessere schwellen trainierte analysieren fortschritt wochenplaene intervall laufe lauf fahre fahren fahrt hoch hohe hoechste hoechster tiefe gehalten reagiere reagieren vertrage vertragen merke merken merk gewohnt gefuehl stand daten wert werte zahlen kurve liste tipp tipps ratschlag bring bringt leiste leisten laune lunge leber nieren finger schulter wade waden ferse zehen sohle').split(' '))

/** Abstand mit Vertauschen benachbarter Buchstaben, bricht über `max` ab */
export function dist(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let p2: number[] = [], p1 = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(p1[j] + 1, row[j - 1] + 1, p1[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, p2[j - 2] + 1)
      row.push(d)
    }
    if (Math.min(...row) > max) return max + 1
    p2 = p1
    p1 = row
  }
  return p1[b.length]
}
/** gleich geschrieben nach Gehör: doppelte Buchstaben, ie/i, v/f, tz/z, dt/t, ck/k, stummes h */
const ear = (w: string) => w.replace(/sch/g, 'S').replace(/ch/g, 'X').replace(/ph|v|w/g, 'f').replace(/ie|ih|y/g, 'i').replace(/ck|qu|c|q|g/g, 'k').replace(/tz|ts/g, 'z').replace(/dt|d/g, 't').replace(/b/g, 'p').replace(/ae|eh/g, 'e').replace(/([aeiou])h/g, '$1').replace(/(.)\1+/g, '$1')

export interface Fixed { s: string; /** berichtigte Wörter; `far` = nicht nur ein Buchstabe */ words: { from: string; to: string; far: boolean }[] }
/** `known`: weitere Wörter (Wortanfang mit *), die der Coach versteht und die deshalb nie geändert werden */
export function makeFixer(known: Iterable<string>) {
  const ok = new Set([...COMMON, ...LEXICON]), starts: string[] = []
  for (const k of known) if (k.endsWith('*')) { if (k.length > 4) starts.push(k.slice(0, -1)) } else ok.add(k)
  const lex = LEXICON.filter((w) => w.length >= 4), heard = lex.map(ear), memo = new Map<string, { to: string; far: boolean } | null>()
  const find = (t: string) => {
    if (t.length < 4 || /\d/.test(t) || ok.has(t) || starts.some((x) => t.startsWith(x))) return null
    const max = t.length >= 7 ? 2 : 1, e = ear(t)
    const l = lex.map((w, i) => ({ w, d: dist(t, w, 2), e: heard[i] === e })).filter((x) => (x.d <= max || (x.e && x.d <= 2)) && (x.w[0] === t[0] || (x.w[0] === t[1] && x.w[1] === t[0]) || x.e))
      .map((x) => ({ ...x, d: x.d - (x.e ? 0.75 : 0) })).sort((a, b) => a.d - b.d)
    if (!l.length || (l[1] && l[1].d === l[0].d)) return null
    return { to: l[0].w, far: dist(t, l[0].w, 2) > 1 && !l[0].e }
  }
  return {
    fix(s: string): Fixed {
      const words: Fixed['words'] = []
      const out = s.split(' ').map((t) => {
        if (!memo.has(t)) memo.set(t, find(t))
        const f = memo.get(t)
        if (!f) return t
        words.push({ from: t, ...f })
        return f.to
      }).join(' ')
      return { s: out, words }
    },
    knows: (t: string) => t.length < 4 || /\d/.test(t) || ok.has(t) || starts.some((x) => t.startsWith(x)),
  }
}
/** Wörter aus einem Muster lesen: Was eine Absicht versteht, gilt als bekannt */
export const wordsOf = (re: RegExp): string[] => [...re.source.replace(/\\[bdsSDB]/g, ' ').matchAll(/([a-z]{3,})(\\w[*+])?/g)].map((m) => m[1] + (m[2] ? '*' : ''))
