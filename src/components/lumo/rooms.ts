/** Ruhige Hintergründe für Lumos Szenen (Feld 100 × 100, Boden bei y = 88). Bewusst wenige, matte Flächen. */
const r = (x: number, y: number, w: number, h: number, f: string, rx = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}"/>`
const c = (x: number, y: number, q: number, f: string) => `<circle cx="${x}" cy="${y}" r="${q}" fill="${f}"/>`
const d = (v: string, f: string) => `<path d="${v}" fill="${f}"/>`
const s = (v: string, f: string, w = 1.2) => `<path d="${v}" fill="none" stroke="${f}" stroke-width="${w}" stroke-linecap="round"/>`
const fir = (x: number, y: number, h: number, f: string) => d(`M${x} ${y - h}l${h * 0.32} ${h}h${-h * 0.64}z`, f)
const tree = (x: number, y: number, q: number) => r(x - 1, y, 2, 12, '#6d5744') + c(x, y - q * 0.4, q, '#6f9f80')
const wall = (a: string, floor: string) => r(0, 0, 100, 100, a) + r(0, 82, 100, 18, floor)

const SKY = '#a8c8dc'
const PEAKS = r(0, 0, 100, 100, SKY) + d('M0 74L24 34 42 58 66 20 100 70V100H0z', '#8796ad') + d('M24 34l7 10-5-1-4 4-5-3zM66 20l10 14-6-2-5 5-5-5-5 2z', '#eef3f8') + d('M0 78Q50 64 100 74V100H0z', '#7ba688')
const ROAD = r(0, 84, 100, 16, '#6b7386') + s('M6 95h12M34 95h12M62 95h12M90 95h8', '#c9cfdb', 1.4)
export const ROOMS = {
  road: r(0, 0, 100, 100, SKY) + c(82, 17, 7, '#f3dc9c') + d('M0 66Q26 48 52 62T100 56V100H0z', '#8fb59a') + d('M0 76Q40 66 100 74V100H0z', '#7ba688') + ROAD,
  pass: PEAKS + ROAD,
  trail: PEAKS + d('M0 88Q50 80 100 86V100H0z', '#cdbb9d'),
  park: r(0, 0, 100, 100, SKY) + tree(14, 58, 11) + tree(88, 54, 13) + d('M0 72Q50 62 100 70V100H0z', '#86b093') + d('M0 86Q50 80 100 85V100H0z', '#cdbb9d'),
  track: r(0, 0, 100, 100, SKY) + r(0, 58, 100, 10, '#9fb0c4') + r(0, 67, 100, 12, '#86b093') + r(0, 78, 100, 22, '#b9695a') + s('M0 84h100M0 95h100', '#e6d3cb', 0.9),
  gym: wall('#56617c', '#3d465e') + r(8, 20, 34, 40, '#6f7c99', 2) + s('M14 50l16-24M22 54l14-21', '#8490aa', 1.4) + r(64, 58, 30, 2.4, '#2c3448') + r(64, 72, 30, 2.4, '#2c3448') + [68, 78, 88].map((x) => c(x, 55, 3, '#2c3448') + c(x, 69, 3, '#2c3448')).join(''),
  room: wall('#66728e', '#8a715d') + r(62, 16, 28, 32, '#a8c8dc', 1.5) + s('M76 16v32M62 32h28', '#dfe5ee', 1.6),
  studio: wall('#8d93a8', '#9c8068') + c(50, 42, 27, '#a3a8ba'),
  pool: r(0, 0, 100, 100, '#b5d3e0') + s('M0 22h100M0 40h100M25 0v22M75 0v22M50 22v18', '#a3c5d4', 1) + r(0, 58, 100, 42, '#5ba3c9') + s('M0 66h100', '#8fc4de', 1.4),
  snow: r(0, 0, 100, 100, '#b9cfe0') + d('M0 62L28 36 50 58 76 30 100 56V100H0z', '#dde8f1') + fir(12, 78, 26, '#58806f') + fir(90, 76, 32, '#58806f') + d('M0 78Q50 70 100 76V100H0z', '#f2f6fa'),
  night: wall('#2b355a', '#3a3350') + r(64, 12, 26, 30, '#131c3c', 1.5) + c(80, 23, 5.5, '#f0e2b4') + c(82.5, 21.5, 4.6, '#131c3c') + c(70, 20, 0.8, '#f0e2b4') + c(72, 34, 0.8, '#f0e2b4') + s('M77 12v30M64 27h26', '#56618c', 1.3),
  morning: wall('#6d7ba3', '#8a7282') + r(64, 12, 26, 30, '#f0cfa4', 1.5) + c(77, 37, 8, '#f6e3b0') + r(62, 42, 30, 2, '#56618c') + s('M77 12v30M64 27h26', '#aab4d0', 1.3),
  living: wall('#6f6a80', '#7c6555') + r(12, 16, 24, 18, '#9fb7b0', 1) + d('M12 34l8-9 6 6 4-4 6 7z', '#7d9b8e') + s('M84 82V44', '#3d3a4c', 1.6) + d('M77 44l3-12h8l3 12z', '#ecd59c'),
  lab: wall('#7486a0', '#56617c') + r(8, 30, 30, 2, '#47526b') + d('M14 30v-5l-3-0v0l3 0v-4h3v4l3 5z', '#8fc9b2') + r(25, 19, 4, 11, '#d99ab8', 1) + r(31, 22, 4, 8, '#a8c8dc', 1) + r(66, 14, 26, 20, '#e6ebf3', 1) + s('M70 29l6-6 5 3 7-8', '#7f9fd0', 1.6),
  kitchen: wall('#8b9aa6', '#7c6555') + r(8, 24, 32, 2, '#5c6673') + r(12, 15, 6, 9, '#d9c1a0', 1) + r(21, 17, 5, 7, '#c98f8f', 1) + r(30, 14, 5, 10, '#8fb59a', 1) + r(64, 12, 26, 26, SKY, 1.5) + s('M77 12v26', '#dfe5ee', 1.6),
  quiet: r(0, 0, 100, 100, '#8ea3c4') + r(0, 34, 100, 30, '#c3b3bf') + r(0, 52, 100, 20, '#e6cba9') + c(50, 62, 11, '#f5e3b6') + d('M0 70Q30 60 58 68T100 64V100H0z', '#71917f') + d('M0 84Q50 78 100 83V100H0z', '#5f7f6f'),
  stage: wall('#4b5578', '#39415e') + d('M0 8Q50 22 100 8V6Q50 19 0 6z', '#8b94b4') + [14, 32, 50, 68, 86].map((x, i) => d(`M${x - 5} ${[10.8, 13.4, 14.4, 13.4, 10.8][i]}h10l-5 9z`, ['#d9a85f', '#7f9fd0', '#c97f9f', '#7ab096', '#d9a85f'][i])).join(''),
} satisfies Record<string, string>
export type RoomId = keyof typeof ROOMS
