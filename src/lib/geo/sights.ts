/** Bekannte Sehenswürdigkeiten für die Karten, wichtigste zuerst */
export type SightKind = 'church' | 'tower' | 'castle' | 'dome' | 'temple' | 'pyramid' | 'mountain' | 'gate' | 'falls' | 'bridge'
export interface Sight {
  n: string
  kind: SightKind
  lat: number
  lon: number
  /** ein Satz für den Tipp auf das Symbol */
  fact: string
}
const s = (n: string, kind: SightKind, lat: number, lon: number, fact: string): Sight => ({ n, kind, lat, lon, fact })

export const SIGHTS: Sight[] = [
  s('Kölner Dom', 'church', 50.9413, 6.9583, 'Der Bau begann 1248 und wurde erst 1880 fertig. Die Türme sind rund 157 Meter hoch.'),
  s('Eiffelturm', 'tower', 48.8584, 2.2945, 'Gebaut zur Weltausstellung 1889. Mit Antennen ist er 330 Meter hoch.'),
  s('Pyramiden von Gizeh', 'pyramid', 29.9792, 31.1342, 'Die Cheops-Pyramide ist rund 4.500 Jahre alt und das letzte erhaltene der sieben antiken Weltwunder.'),
  s('Hagia Sophia', 'dome', 41.0086, 28.9802, 'Im Jahr 537 als Kirche geweiht, fast tausend Jahre lang die größte der Christenheit.'),
  s('Kolosseum', 'temple', 41.8902, 12.4922, 'Um das Jahr 80 eröffnet, mit Platz für rund 50.000 Zuschauer.'),
  s('Neuschwanstein', 'castle', 47.5576, 10.7498, 'König Ludwig II. ließ es ab 1869 bauen und wohnte dort nur rund ein halbes Jahr.'),
  s('Brandenburger Tor', 'gate', 52.5163, 13.3777, '1791 fertiggestellt, heute das Zeichen der deutschen Einheit.'),
  s('Big Ben', 'tower', 51.5007, -0.1246, 'So heißt eigentlich nur die große Glocke. Der Turm heißt Elizabeth Tower.'),
  s('Akropolis', 'temple', 37.9715, 23.7257, 'Der Parthenon-Tempel entstand ab 447 vor Christus.'),
  s('Grabeskirche', 'church', 31.7785, 35.2296, 'Sie steht an der Stelle, an der nach der Überlieferung Jesus gekreuzigt und begraben wurde.'),
  s('Loreley', 'mountain', 50.1394, 7.7286, 'Der Schieferfelsen ragt rund 130 Meter über einer der engsten Stellen des Rheins auf.'),
  s('Zugspitze', 'mountain', 47.4211, 10.9853, 'Mit 2.962 Metern der höchste Berg Deutschlands.'),
  s('Matterhorn', 'mountain', 45.9766, 7.6585, '4.478 Meter hoch, erst 1865 zum ersten Mal bestiegen.'),
  s('Stephansdom', 'church', 48.2085, 16.3731, 'Der Südturm ist rund 136 Meter hoch, sein Bau dauerte bis 1433.'),
  s('Heidelberger Schloss', 'castle', 49.4106, 8.7153, 'Im Keller liegt ein Weinfass für rund 220.000 Liter.'),
  s('Burg Eltz', 'castle', 50.2053, 7.3366, 'Seit über 800 Jahren im Besitz derselben Familie und nie zerstört.'),
  s('Drachenfels', 'castle', 50.6652, 7.2099, 'Vom Berg kamen Steine für den Kölner Dom. Die Zahnradbahn hinauf fährt seit 1883.'),
  s('Aachener Dom', 'dome', 50.7747, 6.0839, 'Karl der Große ließ ihn um 800 bauen und liegt dort begraben. 1978 wurde er als erste deutsche Stätte Welterbe.'),
  s('Zeche Zollverein', 'tower', 51.4863, 7.0455, 'Bis 1986 wurde hier Kohle gefördert, seit 2001 ist die Anlage Welterbe.'),
  s('Porta Nigra', 'gate', 49.7597, 6.6441, 'Das römische Stadttor von Trier ist über 1.800 Jahre alt.'),
  s('Atomium', 'tower', 50.8949, 4.3415, '102 Meter hoch, gebaut zur Weltausstellung 1958 als stark vergrößertes Eisenkristall.'),
  s('Nürnberger Burg', 'castle', 49.4579, 11.0758, 'Im Mittelalter hielten sich hier fast alle Kaiser des Reichs auf.'),
  s('Ulmer Münster', 'church', 48.3984, 9.9925, 'Der Turm misst 161,5 Meter und wurde 1890 fertig.'),
  s('Frauenkirche', 'dome', 51.0519, 13.7416, 'In Dresden 1945 zerstört und 2005 wieder geweiht.'),
  s('Wartburg', 'castle', 50.9661, 10.3064, 'Hier übersetzte Martin Luther ab 1521 das Neue Testament ins Deutsche.'),
  s('Brocken', 'mountain', 51.7991, 10.6156, 'Mit 1.141 Metern der höchste Berg im Harz und in Norddeutschland.'),
  s('Elbphilharmonie', 'tower', 53.5413, 9.9841, '110 Meter hoch, im Januar 2017 mit dem ersten Konzert eröffnet.'),
  s('Festung Hohensalzburg', 'castle', 47.7949, 13.0477, 'Der Bau begann 1077, damit gehört sie zu den ältesten großen Burgen Europas.'),
  s('Parlament Budapest', 'dome', 47.5071, 19.0457, 'Rund 268 Meter lang und 96 Meter hoch, direkt an der Donau.'),
  s('Prager Burg', 'castle', 50.0909, 14.4005, 'Sie gilt als größte geschlossene Burganlage der Welt.'),
  s('Schiefer Turm von Pisa', 'tower', 43.723, 10.3966, 'Er neigte sich schon während des Baus ab 1173, weil der Boden nachgab.'),
  s('Mont-Saint-Michel', 'castle', 48.636, -1.5115, 'Klosterberg im Wattenmeer, bei hohen Fluten ganz vom Wasser umgeben.'),
  s('Mont Blanc', 'mountain', 45.8326, 6.8652, 'Rund 4.806 Meter hoch, der höchste Berg der Alpen.'),
  s('Sagrada Família', 'church', 41.4036, 2.1744, 'An der Kirche in Barcelona wird seit 1882 gebaut.'),
  s('Alhambra', 'castle', 37.176, -3.5881, 'Palast und Festung der letzten maurischen Herrscher in Spanien.'),
  s('Stonehenge', 'temple', 51.1789, -1.8262, 'Die großen Steine stehen seit rund 4.500 Jahren.'),
  s('Dubrovnik', 'castle', 42.6403, 18.1083, 'Die Altstadt ist von einer rund zwei Kilometer langen Mauer umgeben.'),
  s('Kloster Rila', 'church', 42.1333, 23.3403, 'Das größte Kloster Bulgariens, gegründet im 10. Jahrhundert.'),
  s('Kappadokien', 'mountain', 38.6431, 34.8289, 'Tuffsteintürme mit Wohnungen und Kirchen, die in den Fels gehauen sind.'),
  s('Ararat', 'mountain', 39.7019, 44.2983, '5.137 Meter hoch, der höchste Berg der Türkei. Nach der Bibel landete die Arche Noah in den Bergen von Ararat.'),
  s('Petra', 'temple', 30.3285, 35.4444, 'Die Nabatäer schlugen die Stadt vor rund 2.000 Jahren in rosa Fels.'),
  s('Palmyra', 'temple', 34.5503, 38.2691, 'Antike Oasenstadt an den Karawanenwegen durch die syrische Wüste.'),
  s('Tal der Könige', 'pyramid', 25.7402, 32.6014, 'Hier fand Howard Carter 1922 das Grab von Tutanchamun.'),
  s('Abu Simbel', 'temple', 22.3372, 31.6258, 'Die Tempel wurden in den 1960er-Jahren zersägt und höher wieder aufgebaut, damit der Nassersee sie nicht überflutet.'),
  s('Pyramiden von Meroe', 'pyramid', 16.9381, 33.7492, 'Im Sudan stehen mehr Pyramiden als in Ägypten.'),
  s('Lalibela', 'church', 12.0317, 39.0411, 'Elf Kirchen, vor rund 800 Jahren aus einem Stück Fels gehauen.'),
  s('Mount Kenya', 'mountain', -0.1521, 37.3084, 'Mit 5.199 Metern der zweithöchste Berg Afrikas.'),
  s('Kilimandscharo', 'mountain', -3.0674, 37.3556, 'Mit 5.895 Metern der höchste Berg Afrikas.'),
  s('Victoriafälle', 'falls', -17.9243, 25.8572, 'Der Sambesi stürzt hier auf rund 1,7 Kilometern Breite bis zu 108 Meter tief.'),
  s('Tafelberg', 'mountain', -33.9628, 18.4098, 'Der flache Berg über Kapstadt ist 1.086 Meter hoch.'),
]
