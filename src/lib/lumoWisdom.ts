/**
 * Lumos Gedanken: kurze, predigtartige Sätze (eigene Texte, teils mit Bibelstelle).
 * Themen: rest (Ruhe), effort (Einsatz), patience (Geduld), joy (Freude), thanks (Dank),
 * humility (Demut), discipline (Treue im Kleinen), hope (Hoffnung), body (Leib), night (Schlaf).
 */
export type Theme = 'rest' | 'effort' | 'patience' | 'joy' | 'thanks' | 'humility' | 'discipline' | 'hope' | 'body' | 'night'

export const WISDOM: { t: string; th: Theme; ref?: string }[] = [
  // Ruhe
  { th: 'rest', t: 'Auch Gott hat am siebten Tag geruht – nicht aus Schwäche, sondern weil Ruhe zur Schöpfung gehört.', ref: '1. Mose 2,2' },
  { th: 'rest', t: 'Der Acker, der brach liegt, trägt im nächsten Jahr mehr Frucht.' },
  { th: 'rest', t: 'Stärke wächst nicht im Training, sondern in der Pause danach. Das ist Gnade im Muskel.' },
  { th: 'rest', t: 'Jesus schickte seine Jünger nach dem Einsatz an einen stillen Ort. Ausruhen ist Teil des Auftrags.', ref: 'Markus 6,31' },
  { th: 'rest', t: 'Wer nie anhält, verliert die Richtung. Stillstand für einen Tag ist kein Rückschritt.' },
  { th: 'rest', t: 'Ein ruhiges Herz ist des Leibes Leben – das gilt für die Seele und für die HRV.', ref: 'Sprüche 14,30' },
  { th: 'rest', t: 'Der Hirte führt zum frischen Wasser, nicht zum nächsten Intervall.', ref: 'Psalm 23,2' },
  { th: 'rest', t: 'Manchmal ist der mutigste Schritt, keinen zu machen.' },
  { th: 'rest', t: 'Ruhe ist kein Lohn für erledigte Arbeit. Sie ist die Voraussetzung für gute Arbeit.' },
  { th: 'rest', t: 'Die Saite, die immer gespannt ist, reißt. Die gestimmte klingt.' },
  { th: 'rest', t: 'In der Stille hört man, was im Lärm untergeht – auch die Signale des eigenen Körpers.' },
  { th: 'rest', t: 'Seid stille und erkennt: Nicht alles hängt an dir.', ref: 'Psalm 46,11' },
  // Einsatz
  { th: 'effort', t: 'Lauft so, dass ihr den Preis gewinnt – mit Ziel, nicht ins Blaue.', ref: '1. Korinther 9,24' },
  { th: 'effort', t: 'Gaben wollen gebraucht werden. Ein Talent im Boden vergraben bringt keinen Zins.', ref: 'Matthäus 25,25' },
  { th: 'effort', t: 'Was du tust, tu von Herzen – auch die vierte Wiederholung.', ref: 'Kolosser 3,23' },
  { th: 'effort', t: 'Die Kraft kommt beim Gehen. Wer wartet, bis er sich bereit fühlt, wartet lange.' },
  { th: 'effort', t: 'Heute ist ein geschenkter Tag mit vollem Akku. Nutze ihn, ohne ihn zu verschwenden.' },
  { th: 'effort', t: 'Eisen schärft Eisen. Such dir Strecken und Menschen, die dich fordern.', ref: 'Sprüche 27,17' },
  { th: 'effort', t: 'Mut heißt nicht, keine Angst vor dem Anstieg zu haben, sondern trotzdem zu schalten.' },
  { th: 'effort', t: 'Sei getrost und unverzagt – der Weg ist lang, aber du gehst ihn nicht allein.', ref: 'Josua 1,9' },
  { th: 'effort', t: 'Ein guter Tag zum Fordern ist ein Geschenk. Nimm es dankbar und mit Maß an.' },
  { th: 'effort', t: 'Wer Adlerflügel will, muss den Aufwind suchen – heute weht er.', ref: 'Jesaja 40,31' },
  { th: 'effort', t: 'Treue zeigt sich nicht im Rekord, sondern im Wiederkommen.' },
  { th: 'effort', t: 'Gott rüstet mit Kraft – aber gehen musst du selbst.', ref: 'Psalm 18,33' },
  // Geduld
  { th: 'patience', t: 'Geduld bringt Bewährung, Bewährung bringt Hoffnung. Form entsteht genauso.', ref: 'Römer 5,4' },
  { th: 'patience', t: 'Der Bauer wartet auf die Frucht der Erde. Fitness ist Saat, keine Ernte von heute auf morgen.', ref: 'Jakobus 5,7' },
  { th: 'patience', t: 'Ein jegliches hat seine Zeit – Aufbau hat seine Zeit, Spitzenform hat ihre Zeit.', ref: 'Prediger 3,1' },
  { th: 'patience', t: 'Bäume wachsen nicht schneller, wenn man an ihnen zieht.' },
  { th: 'patience', t: 'Zehn Prozent mehr pro Woche fühlen sich nach wenig an. Nach einem Jahr sind sie ein anderer Mensch.' },
  { th: 'patience', t: 'Wer im Kleinen treu ist, wird über Großes gesetzt. Die lockere Stunde zählt.', ref: 'Lukas 16,10' },
  { th: 'patience', t: 'Die Grundlage sieht niemand, aber auf ihr steht alles – wie ein Fundament.', ref: 'Matthäus 7,24' },
  { th: 'patience', t: 'Lasst uns laufen mit Geduld. Ein Marathon wird in Monaten gewonnen, nicht am Renntag.', ref: 'Hebräer 12,1' },
  { th: 'patience', t: 'Langsam ist nicht verloren. Verloren ist nur, wer stehen bleibt.' },
  { th: 'patience', t: 'Hoffnung, die man sieht, ist keine Hoffnung. Vertraue dem Prozess, auch wenn die Kurve noch flach ist.', ref: 'Römer 8,24' },
  // Freude
  { th: 'joy', t: 'Die Freude am Herrn ist eure Stärke – und Freude an der Bewegung ist der beste Trainingsplan.', ref: 'Nehemia 8,10' },
  { th: 'joy', t: 'Dies ist der Tag, den der Herr macht. Er wird nicht wiederholt – lauf ihn bewusst.', ref: 'Psalm 118,24' },
  { th: 'joy', t: 'Ein fröhliches Herz tut dem Leib gut. Lachen ist auch Regeneration.', ref: 'Sprüche 17,22' },
  { th: 'joy', t: 'Du musst nicht schneller sein als andere. Du darfst dich freuen, dass du laufen kannst.' },
  { th: 'joy', t: 'Fortschritt ist ein Grund zum Feiern, nicht zum Vergleichen.' },
  { th: 'joy', t: 'Wer dankbar läuft, läuft leichter.' },
  { th: 'joy', t: 'Freut euch allewege – auch an den kleinen Zahlen, die nach oben zeigen.', ref: 'Philipper 4,4' },
  // Dank
  { th: 'thanks', t: 'Seid dankbar in allen Dingen – auch für einen Körper, der heute müde ist und trotzdem trägt.', ref: '1. Thessalonicher 5,18' },
  { th: 'thanks', t: 'Jeder Atemzug ist geliehen. Wer das weiß, trainiert mit Dank statt mit Druck.' },
  { th: 'thanks', t: 'Alles, was Odem hat, lobe den Herrn. Auch der schnelle Atem am Berg.', ref: 'Psalm 150,6' },
  { th: 'thanks', t: 'Dankbarkeit verändert nicht die Zahl, aber den Blick auf sie.' },
  { th: 'thanks', t: 'Vergiss nicht, was er dir Gutes getan hat – die Kilometer hinter dir sind auch Geschenk.', ref: 'Psalm 103,2' },
  // Demut
  { th: 'humility', t: 'Hochmut kommt vor dem Fall – auch vor dem Übertraining.', ref: 'Sprüche 16,18' },
  { th: 'humility', t: 'Der Körper lügt nicht. Wer auf ihn hört, hört auf Gottes gute Ordnung.' },
  { th: 'humility', t: 'Grenzen sind keine Niederlage. Sie zeigen dir, wo Wachstum beginnt.' },
  { th: 'humility', t: 'Meine Kraft ist in den Schwachen mächtig. Ein schwacher Tag ist kein wertloser Tag.', ref: '2. Korinther 12,9' },
  { th: 'humility', t: 'Wer sich mit dem gestrigen Ich misst, bleibt demütig und wird trotzdem besser.' },
  { th: 'humility', t: 'Der Weise baut sein Haus auf Fels – und seinen Plan auf Daten statt auf Ego.' },
  // Treue im Kleinen
  { th: 'discipline', t: 'Gott hat uns den Geist der Kraft, der Liebe und der Besonnenheit gegeben. Besonnenheit heißt: Plan halten.', ref: '2. Timotheus 1,7' },
  { th: 'discipline', t: 'Jeder Wettkämpfer übt Enthaltsamkeit in allem. Das Glas Wasser vor dem Schlaf gehört dazu.', ref: '1. Korinther 9,25' },
  { th: 'discipline', t: 'Gewohnheiten sind Gebete mit den Füßen.' },
  { th: 'discipline', t: 'Kleine Entscheidungen am Abend schreiben die Erholung von morgen.' },
  { th: 'discipline', t: 'Befiehl dem Herrn deine Werke – und dann tu sie, Schritt für Schritt.', ref: 'Sprüche 16,3' },
  { th: 'discipline', t: 'Lehre uns unsere Tage zählen. Auch die Trainingstage – damit wir klug werden.', ref: 'Psalm 90,12' },
  { th: 'discipline', t: 'Ordnung ist nicht Zwang, sondern Raum, in dem Freiheit wachsen kann.' },
  // Hoffnung
  { th: 'hope', t: 'Seine Barmherzigkeit ist alle Morgen neu – und jeder Morgen ist ein neuer Start.', ref: 'Klagelieder 3,23' },
  { th: 'hope', t: 'Siehe, ich mache alles neu. Auch eine schwache Woche ist nicht das letzte Wort.', ref: 'Offenbarung 21,5' },
  { th: 'hope', t: 'Bei Gott ist kein Ding unmöglich – aber die meisten Dinge brauchen Zeit.', ref: 'Lukas 1,37' },
  { th: 'hope', t: 'Ein Rückschlag ist ein Komma, kein Punkt.' },
  { th: 'hope', t: 'Wer auf den Herrn harrt, kriegt neue Kraft. Das gilt nach der Krankheit genauso wie nach der Pause.', ref: 'Jesaja 40,31' },
  { th: 'hope', t: 'Das Licht scheint in der Finsternis – auch in einer Woche mit schlechten Werten.', ref: 'Johannes 1,5' },
  { th: 'hope', t: 'Abstieg ist nur die Vorbereitung auf den nächsten Aufstieg.' },
  // Leib
  { th: 'body', t: 'Dein Leib ist ein Tempel. Pflege ihn wie etwas, das dir anvertraut ist, nicht wie eine Maschine.', ref: '1. Korinther 6,19' },
  { th: 'body', t: 'Ich danke dir, dass ich wunderbar gemacht bin – Herz, Lunge, jede Faser.', ref: 'Psalm 139,14' },
  { th: 'body', t: 'Leibliche Übung ist wenig nütze, sagt Paulus – wenig, nicht nichts. Und sie trägt die Seele.', ref: '1. Timotheus 4,8' },
  { th: 'body', t: 'Das Herz ist der treueste Mitarbeiter, den du hast. Er verdient eine gute Führung.' },
  { th: 'body', t: 'Der Körper merkt sich jede Einheit – und jede Nacht.' },
  { th: 'body', t: 'Gesundheit ist nicht der Gott, aber ein Geschenk, für das man Verantwortung trägt.' },
  // Inspiriert von Liedmotiven (eigene Worte, keine Liedzeilen)
  { th: 'rest', t: 'Zwischen zwei Intervallen, zwischen zwei Terminen: vergiss nicht zu atmen. Er sieht nicht die Pace, er sieht dein Herz.' },
  { th: 'rest', t: 'Du musst heute nichts beweisen. Erst atmen, dann laufen – die Reihenfolge stimmt.' },
  { th: 'body', t: 'Gott blies dem Menschen den Odem ein. Wer bewusst atmet, erinnert sich, wem er gehört.', ref: '1. Mose 2,7' },
  { th: 'hope', t: 'Aus Wunden werden Wunder: Der Muskel reißt im Kleinen und heilt stärker zurück. So arbeitet Gnade auch an dir.' },
  { th: 'patience', t: 'Narben sind keine Schwäche. Sie zeigen, wo du durchgekommen bist – im Training und im Leben.' },
  { th: 'hope', t: 'Durch die Flut, nicht um sie herum: Schwere Wochen trägt man nicht allein.', ref: 'Jesaja 43,2' },
  { th: 'hope', t: 'Wenn das Wasser bis zum Hals steht, zählt nur der nächste Atemzug. Der Rest kommt mit der Ebbe.' },
  { th: 'hope', t: 'Am Horizont sieht man noch kein Ziel, nur Licht. Das reicht für den nächsten Kilometer.' },
  { th: 'joy', t: 'Licht am Morgen, Licht im Herzen: Ein guter Tag beginnt nicht mit der Uhr, sondern mit dem Blick nach oben.', ref: 'Johannes 8,12' },
  { th: 'humility', t: 'Kein Hype, kein Filter: Die Daten zeigen, wie es wirklich ist – und echt ist besser als perfekt.' },
  { th: 'humility', t: 'Real Life hat keine Bestenliste. Gott misst Treue, nicht Watt.' },
  { th: 'patience', t: 'Going my way: Geh deinen Weg im eigenen Tempo. Wer ständig auf die Bahn neben sich schaut, stolpert.' },
  { th: 'discipline', t: 'Unterschätzt zu werden ist kein Problem. Treu weitermachen ist die beste Antwort.' },
  { th: 'hope', t: 'Egal was auch passiert – Formkurve hoch oder runter: Dein Wert hängt nicht an der Kurve.', ref: 'Römer 8,38' },
  { th: 'effort', t: 'Whatever it takes – aber mit Verstand: Hingabe heißt auch, dem Körper die Pause zu gönnen.' },
  { th: 'thanks', t: 'Meine Seele ruft, nicht nur mein Körper. Heute vielleicht ein ruhiger Lauf mit Gebet statt Puls im roten Bereich.' },
  { th: 'thanks', t: 'Oh my soul: Lobe den Herrn, meine Seele, und vergiss nicht, was er dir Gutes getan hat – auch die Nacht mit gutem Schlaf.', ref: 'Psalm 103,2' },
  { th: 'joy', t: 'Wo du bist, da ist genug. Auch der Hügel, an dem du langsam wirst.', ref: 'Psalm 139,9-10' },
  { th: 'humility', t: 'Amen, Bruder: Gemeinsam trainiert es sich leichter – und gemeinsam glaubt es sich auch leichter.', ref: 'Prediger 4,9' },
  { th: 'night', t: 'Wenn ich heute geh, dann geh ich in Frieden ins Bett. Was offen ist, liegt in besseren Händen.' },
  { th: 'joy', t: 'Blessed ist kein Hashtag. Es ist der Puls, der morgens ruhig schlägt, und die Beine, die dich tragen.' },
  { th: 'hope', t: 'Bis in den Tod und darüber hinaus: Die Liebe, die dich hält, braucht keine Bestzeit.', ref: 'Römer 8,39' },
  // Schlaf
  { th: 'night', t: 'Seinen Freunden gibt er es im Schlaf. Was du heute Nacht verschläfst, baut dich auf.', ref: 'Psalm 127,2' },
  { th: 'night', t: 'Ich liege und schlafe ganz mit Frieden. Leg die Sorgen auf den Nachttisch – nicht ins Bett.', ref: 'Psalm 4,9' },
  { th: 'night', t: 'Der Hüter Israels schläft nicht. Du darfst.', ref: 'Psalm 121,4' },
  { th: 'night', t: 'Lasst die Sonne nicht über eurem Zorn untergehen – und nicht über eurem Handy.', ref: 'Epheser 4,26' },
  { th: 'night', t: 'Schlaf ist Vertrauen: Die Welt dreht sich weiter, ohne dass du sie hältst.' },
  { th: 'night', t: 'Wer früh ins Bett geht, schenkt dem Morgen einen besseren Menschen.' },
  { th: 'night', t: 'Am Abend zählt nicht, was du geschafft hast, sondern dass du in guten Händen ruhst.' },
  { th: 'night', t: 'Jede Stunde Schlaf ist eine stille Einheit Training – nur ohne Schweiß.' },
  { th: 'night', t: 'Wenn ich mich zu Bette lege, denke ich an dich. Ein guter letzter Gedanke ist der beste Einschlafhelfer.', ref: 'Psalm 63,7' },
  { th: 'night', t: 'Sorget nicht für den andern Morgen. Der Wecker klingelt früh genug.', ref: 'Matthäus 6,34' },
]

/** Bibelweisheit des Tages in eigenen, heutigen Worten (nur Einträge mit Bibelstelle, „frei nach …“) */
export function wisdomFor(date: string, themes: Theme[], salt = 0): { t: string; ref: string } {
  const pool = WISDOM.filter((w) => w.ref && themes.includes(w.th))
  const all = pool.length ? pool : WISDOM.filter((w) => w.ref)
  let h = salt * 31
  for (const ch of date + themes.join()) h = (h * 33 + ch.charCodeAt(0)) >>> 0
  const w = all[h % all.length]
  return { t: w.t, ref: w.ref! }
}
