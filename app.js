/* Trainings Hub — eigenständige Trainings-App auf Basis von Intervals.icu
   Alle Kennzahlen werden aus Intervals.icu-Daten berechnet. Rechenwege stehen in jeder Detailansicht. */
'use strict';

/* ============================ Werkzeuge ============================ */
const $ = id => document.getElementById(id);
const el = (t, c, h) => { const n = document.createElement(t); if (c) n.className = c; if (h != null) n.innerHTML = h; return n; };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const num = v => { v = +v; return Number.isFinite(v) ? v : NaN; };
const sum = a => a.reduce((x, y) => x + (Number.isFinite(y) ? y : 0), 0);
const mean = a => { const f = a.filter(Number.isFinite); return f.length ? sum(f) / f.length : NaN; };
const sd = a => { const f = a.filter(Number.isFinite); if (f.length < 2) return NaN; const m = mean(f); return Math.sqrt(sum(f.map(x => (x - m) ** 2)) / (f.length - 1)); };
const med = a => { const f = a.filter(Number.isFinite).sort((x, y) => x - y); if (!f.length) return NaN; const i = f.length >> 1; return f.length % 2 ? f[i] : (f[i - 1] + f[i]) / 2; };
const fx = (v, d = 0) => Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '–';
const fkm = m => Number.isFinite(m) ? (m / 1000).toFixed(m < 10000 ? 1 : 0).replace('.', ',') : '–';
const hm = s => { if (!Number.isFinite(s)) return '–'; const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? h + ':' + String(m).padStart(2, '0') + ' h' : m + ' min'; };
const hmShort = s => { if (!Number.isFinite(s)) return '–'; const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? h + ':' + String(m).padStart(2, '0') : '0:' + String(m).padStart(2, '0'); };
const pace = s => { if (!Number.isFinite(s) || s <= 0) return '–'; const m = Math.floor(s / 60); return m + ':' + String(Math.round(s % 60)).padStart(2, '0'); };

const DAY = 864e5;
const TZ = 'Europe/Berlin';
const dayKey = d => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const todayKey = () => dayKey(new Date());
const addDays = (k, n) => { const [y, m, d] = k.split('-').map(Number); const t = new Date(y, m - 1, d + n); return dayKey(t); };
const diffDays = (a, b) => Math.round((Date.parse(a + 'T12:00') - Date.parse(b + 'T12:00')) / DAY);
const monday = k => { const [y, m, d] = k.split('-').map(Number); const t = new Date(y, m - 1, d); const w = (t.getDay() + 6) % 7; t.setDate(t.getDate() - w); return dayKey(t); };
const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const dm = k => { const [, m, d] = k.split('-'); return +d + '. ' + MON[+m - 1]; };
const wdOf = k => { const [y, m, d] = k.split('-').map(Number); return WD[(new Date(y, m - 1, d).getDay() + 6) % 7]; };
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const store = {
  get(k, d) { try { const v = localStorage.getItem('th2-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('th2-' + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem('th2-' + k); } catch (e) {} }
};

/* ============================ Zustand ============================ */
const S = {
  key: store.get('key', ''),
  cfg: store.get('cfg', {}),
  ath: null, ss: null, w: {}, acts: [],
  wDays: [], loaded: false, busy: false, err: null, stamp: store.get('stamp', 0),
  view: store.get('view', 'today'),
  range: store.get('range', 90), from: null, deep: null,
  sport: store.get('sport', 'all'),
  fenced: 0
};

/* ============================ Intervals.icu ============================ */
const API = 'https://intervals.icu/api/v1/';
async function api(path) {
  if (!S.key) throw { code: 'nokey' };
  let r;
  try {
    r = await fetch(API + path, { headers: { Authorization: 'Basic ' + btoa('API_KEY:' + S.key), Accept: 'application/json' } });
  } catch (e) { throw { code: 'net', msg: String(e) }; }
  if (r.status === 401 || r.status === 403) throw { code: 'badkey' };
  if (r.status === 429) throw { code: 'rate' };
  if (!r.ok) throw { code: 'http', msg: 'HTTP ' + r.status };
  return r.json();
}

/* Aktivität auf die gebrauchten Felder eindampfen (hält den Zwischenspeicher klein) */
function slimAct(a) {
  const dur = num(a.moving_time) || num(a.elapsed_time);
  const local = String(a.start_date_local || '').slice(0, 19);
  const day = local.slice(0, 10);
  const fenced = (a.source === 'STRAVA') && !(dur > 0);
  return {
    id: String(a.id), day, t: local.slice(11, 16), type: a.type || '', name: a.name || '',
    src: a.source || '', trn: !!a.trainer, fenced,
    dur, dist: num(a.distance), elev: num(a.total_elevation_gain), kcal: num(a.calories),
    hr: num(a.average_heartrate), hrMax: num(a.max_heartrate),
    pw: num(a.icu_average_watts ?? a.average_watts), np: num(a.icu_weighted_avg_watts),
    load: num(a.icu_training_load), trimp: num(a.trimp), inten: num(a.icu_intensity),
    ef: num(a.icu_efficiency_factor), dec: num(a.decoupling), pol: num(a.polarization_index),
    vi: num(a.icu_variability_index), hrr: num(a.icu_hrr), kg: num(a.kg_lifted),
    spd: num(a.average_speed), gap: num(a.gap), cad: num(a.average_cadence),
    hrz: Array.isArray(a.icu_hr_zone_times) ? a.icu_hr_zone_times : null,
    pz: Array.isArray(a.icu_zone_times) ? a.icu_zone_times.map(z => (z && typeof z === 'object') ? num(z.secs) : num(z)) : null,
    feel: num(a.feel), rpe: num(a.icu_rpe ?? a.perceived_exertion)
  };
}
function slimWell(w) {
  return {
    date: w.id, hrv: num(w.hrv), rhr: num(w.restingHR), shr: num(w.avgSleepingHR),
    sleep: Number.isFinite(num(w.sleepSecs)) ? num(w.sleepSecs) / 60 : NaN,
    sscore: num(w.sleepScore), squal: num(w.sleepQuality),
    ctl: num(w.ctl), atl: num(w.atl), ramp: num(w.rampRate),
    kg: num(w.weight), steps: num(w.steps), vo2: num(w.vo2max),
    waist: num(w.abdomen), fat: num(w.bodyFat), resp: num(w.respiration), spo2: num(w.spO2),
    read: num(w.readiness)
  };
}

const SPAN_FIRST = 400;            // erste, schnelle Ladung
const SPAN_MAX = 2000;             // danach im Hintergrund: gut fünf Jahre
const SPAN_W = SPAN_MAX, SPAN_A = SPAN_MAX;
function saveActs(acts, from, until) {
  for (const keep of [acts, acts.slice(-1200), acts.slice(-600)]) {
    if (store.set('acts', { v: 3, from: keep.length < acts.length ? keep[0].day : from, until, a: keep })) return;
  }
}
function mergeActs(list) {
  const map = new Map(S.acts.map(x => [x.id, x]));
  list.forEach(a => { const n = slimAct(a); map.set(n.id, n); });
  const out = [...map.values()].sort((a, b) => (a.day + a.t) < (b.day + b.t) ? 1 : -1);
  S.acts = out; S.fenced = out.filter(a => a.fenced).length;
  return out;
}
async function loadAll(force) {
  S.busy = true; S.err = null; paint();
  const today = todayKey();
  const cached = force ? null : store.get('acts', null);
  try {
    const [ath, ss] = await Promise.all([api('athlete/0'), api('athlete/0/sport-settings').catch(() => null)]);
    S.ath = ath; S.ss = ss;

    const haveFrom = (cached && cached.v === 3 && cached.from) ? cached.from : null;
    const wFrom = haveFrom || addDays(today, -SPAN_FIRST);
    const wRaw = await api(`athlete/0/wellness?oldest=${wFrom}&newest=${today}`);
    const w = force ? {} : Object.assign({}, store.get('well', {}));
    (wRaw || []).forEach(x => { if (x && /^\d{4}-\d\d-\d\d$/.test(x.id)) w[x.id] = slimWell(x); });
    S.w = w;

    if (cached && cached.v === 3 && Array.isArray(cached.a) && cached.a.length) {
      S.acts = cached.a; S.from = cached.from;
      const since = addDays(cached.until || addDays(today, -7), -4);
      mergeActs(await api(`athlete/0/activities?oldest=${since}&newest=${today}`) || []);
    } else {
      S.from = addDays(today, -SPAN_FIRST);
      S.acts = [];
      mergeActs(await api(`athlete/0/activities?oldest=${S.from}&newest=${today}`) || []);
    }
    saveActs(S.acts, S.from, today);
    store.set('well', w);
    S.stamp = Date.now(); store.set('stamp', S.stamp);
    S.loaded = true;
  } catch (e) {
    S.err = e && e.code ? e : { code: 'net' };
    const ca = store.get('acts', null), cw = store.get('well', null);
    if (ca && ca.a && !S.acts.length) { S.acts = ca.a; S.from = ca.from; S.fenced = ca.a.filter(a => a.fenced).length; S.loaded = true; }
    if (cw && !Object.keys(S.w).length) { S.w = cw; S.loaded = true; }
  }
  S.busy = false; compute(); paint();
  if (!S.err) deepen();
}

/* Ältere Jahre nachladen, ohne die Bedienung zu blockieren */
let deepening = false;
async function deepen() {
  if (deepening || !S.key) return;
  const today = todayKey(), limit = addDays(today, -SPAN_MAX);
  if (!S.from || S.from <= limit) return;
  deepening = true;
  let empty = 0;
  try {
    while (S.from > limit) {
      const to = addDays(S.from, -1), from = addDays(S.from, -400) < limit ? limit : addDays(S.from, -400);
      S.deep = 'Lade ' + from.slice(0, 4) + ' …'; paint();
      const [wRaw, aRaw] = await Promise.all([
        api(`athlete/0/wellness?oldest=${from}&newest=${to}`).catch(() => []),
        api(`athlete/0/activities?oldest=${from}&newest=${to}`).catch(() => [])
      ]);
      (wRaw || []).forEach(x => { if (x && /^\d{4}-\d\d-\d\d$/.test(x.id)) S.w[x.id] = slimWell(x); });
      mergeActs(aRaw || []);
      S.from = from;
      saveActs(S.acts, S.from, today); store.set('well', S.w);
      if (!(aRaw || []).length && !(wRaw || []).length) { empty++; if (empty >= 2) { S.from = limit; break; } } else empty = 0;
      compute(); S.deep = null; paint();
      await new Promise(r => setTimeout(r, 400));
    }
  } catch (e) { /* stilles Nachladen */ }
  S.deep = null; deepening = false; paint();
}

/* ============================ Stammdaten ============================ */
const SPORT = {
  ride: { n: 'Rad', e: '🚲', c: '#4c8dff', m: /^(Ride|VirtualRide|GravelRide|MountainBikeRide|TrackRide|Cyclocross|EBikeRide|Handcycle|Velomobile)$/i },
  run: { n: 'Laufen', e: '👟', c: '#2ecc9b', m: /^(Run|VirtualRun|TrailRun)$/i },
  swim: { n: 'Schwimmen', e: '🏊', c: '#35c8e8', m: /^(Swim|OpenWaterSwim)$/i },
  strength: { n: 'Kraft', e: '🏋️', c: '#ff7a59', m: /^(WeightTraining|Workout|Crossfit|Yoga|Pilates)$/i },
  walk: { n: 'Gehen', e: '🚶', c: '#8a93a3', m: /^(Walk|Hike|Snowshoe)$/i },
  other: { n: 'Sonstiges', e: '•', c: '#8b7bff', m: /.^/ }
};
const sportOf = t => { for (const k in SPORT) if (SPORT[k].m.test(t || '')) return k; return 'other'; };
const isTrain = a => a.sport !== 'walk' && a.dur >= 420 && !a.fenced;

function prof() {
  const c = S.cfg, a = S.ath || {};
  let birth = num(c.birth);
  if (!Number.isFinite(birth) && a.icu_date_of_birth) birth = +String(a.icu_date_of_birth).slice(0, 4);
  const age = Number.isFinite(birth) ? new Date().getFullYear() - birth : NaN;
  const wk = Object.keys(S.w).sort();
  const lastW = f => { for (let i = wk.length - 1; i >= 0; i--) { const v = S.w[wk[i]][f]; if (Number.isFinite(v)) return v; } return NaN; };
  const weight = num(c.weight) || lastW('kg') || num(a.icu_weight) || num(a.weight);
  const waist = num(c.waist) || lastW('waist');
  const height = num(c.height) || num(a.height) * (a.height && a.height < 3 ? 100 : 1);
  let ftp = NaN, lthr = NaN, hrMax = NaN;
  (S.ss || []).forEach(s => {
    const ty = (s.types || []).join(' ');
    if (/Ride/i.test(ty)) { ftp = num(s.ftp) || ftp; lthr = num(s.lthr) || lthr; hrMax = num(s.max_hr) || hrMax; }
    else { hrMax = hrMax || num(s.max_hr); lthr = lthr || num(s.lthr); }
  });
  if (!Number.isFinite(hrMax)) hrMax = Math.max(...S.acts.map(a2 => a2.hrMax).filter(Number.isFinite), Number.isFinite(age) ? Math.round(208 - 0.7 * age) : 0) || NaN;
  return { age, birth, weight, waist, height, ftp, lthr, hrMax, sex: (a.sex || 'M').toUpperCase() };
}

/* ============================ Berechnung ============================ */
const M = {};
function compute() {
  const T = todayKey();
  M.today = T;
  M.p = prof();
  S.acts.forEach(a => { a.sport = sportOf(a.type); });

  /* --- Tagesreihe über 400 Tage --- */
  const byDay = {};
  S.acts.forEach(a => { (byDay[a.day] = byDay[a.day] || []).push(a); });
  M.byDay = byDay;
  const days = [];
  for (let i = SPAN_A; i >= 0; i--) {
    const k = addDays(T, -i), as = byDay[k] || [], w = S.w[k] || {};
    const ld = as.map(a => Number.isFinite(a.load) ? a.load : (Number.isFinite(a.trimp) ? a.trimp : 0));
    days.push({ k, acts: as, load: sum(ld), dur: sum(as.map(a => a.dur)), w });
  }
  M.days = days;
  const dIdx = {}; days.forEach((d, i) => dIdx[d.k] = i); M.dIdx = dIdx;

  /* --- CTL / ATL: Intervals wenn vorhanden, sonst eigene EWMA --- */
  let ctl = 0, atl = 0; let seeded = false;
  days.forEach(d => {
    if (!seeded) { const w0 = d.w; if (Number.isFinite(w0.ctl)) { ctl = w0.ctl; atl = Number.isFinite(w0.atl) ? w0.atl : w0.ctl; seeded = true; } }
    ctl = ctl + (d.load - ctl) / 42;
    atl = atl + (d.load - atl) / 7;
    d.ctlC = ctl; d.atlC = atl;
    d.ctl = Number.isFinite(d.w.ctl) ? d.w.ctl : ctl;
    d.atl = Number.isFinite(d.w.atl) ? d.w.atl : atl;
    d.form = d.ctl - d.atl;
    d.acwr = d.ctl > 3 ? d.atl / d.ctl : NaN;
  });
  const last = days[days.length - 1];
  M.ctl = last.ctl; M.atl = last.atl; M.form = last.form; M.acwr = last.acwr;
  const d7 = days[days.length - 8], d28 = days[days.length - 29];
  M.ramp = d7 ? (M.ctl - d7.ctl) : NaN;
  M.ramp28 = d28 ? (M.ctl - d28.ctl) / 4 : NaN;

  /* --- Basislinien HRV (lnRMSSD) und Ruhepuls --- */
  const wk = Object.keys(S.w).filter(k => k <= T).sort();
  const hrvRows = wk.map(k => ({ k, v: S.w[k].hrv })).filter(x => x.v > 0);
  const rhrRows = wk.map(k => ({ k, v: S.w[k].rhr })).filter(x => x.v >= 25 && x.v <= 110);
  const slRows = wk.map(k => ({ k, m: S.w[k].sleep, s: S.w[k].sscore })).filter(x => x.m > 60);
  M.hrvRows = hrvRows; M.rhrRows = rhrRows; M.slRows = slRows;

  const win = (rows, n, end) => rows.filter(r => diffDays(end, r.k) >= 0 && diffDays(end, r.k) < n);
  const hb = win(hrvRows, 60, T).map(r => Math.log(r.v));
  M.hrv = {
    n: hb.length, base: mean(hb), sd: sd(hb),
    last: hrvRows.length ? hrvRows[hrvRows.length - 1] : null,
    r7: mean(win(hrvRows, 7, T).map(r => Math.log(r.v)))
  };
  M.hrv.swc = Number.isFinite(M.hrv.sd) ? 0.5 * M.hrv.sd : NaN;
  const rb = win(rhrRows, 60, T).map(r => r.v);
  M.rhr = { n: rb.length, base: mean(rb), sd: sd(rb), last: rhrRows.length ? rhrRows[rhrRows.length - 1] : null, r7: mean(win(rhrRows, 7, T).map(r => r.v)) };
  const sb = win(slRows, 30, T);
  M.sleep = { n: sb.length, base: mean(sb.map(r => r.m)), last: slRows.length ? slRows[slRows.length - 1] : null, need: num(S.cfg.sleepNeed) || 480 };

  /* --- Erholung 0–100 (HRV 50 %, Ruhepuls 25 %, Schlaf 25 %, Abzug für gestern) --- */
  M.rec = recovery(T);

  /* --- Tagesbelastung 0–21, logarithmisch --- */
  M.strain = strainOf(last.load, M.ctl);
  M.strainY = strainOf(days[days.length - 2] ? days[days.length - 2].load : 0, M.ctl);
  M.target = targetStrain(M.rec.score, M.ctl);
  M.energy = energyOf(M.rec.score, last.load, M.ctl);

  /* --- Monotonie und Wochenbelastung nach Foster --- */
  const l7 = days.slice(-7).map(d => d.load);
  const m7 = mean(l7), s7 = sd(l7);
  M.mono = s7 > 0 ? m7 / s7 : NaN;
  M.weekLoad = sum(l7);
  M.fosterStrain = Number.isFinite(M.mono) ? M.weekLoad * M.mono : NaN;
  M.load7 = sum(l7); M.load28 = sum(days.slice(-28).map(d => d.load));

  /* --- Zonen --- */
  M.zones = zoneStats(28);
  M.zones7 = zoneStats(7);

  /* --- Leistungswerte --- */
  M.vo2 = vo2Estimates();
  M.fitAge = fitnessAge();
  M.ef = efTrend();

  /* --- Wochen (Grundlage für Stand und Spiel-Ebene) --- */
  M.weeks = weekRows(80);

  /* --- Trainingsstand --- */
  M.status = trainingStatus();

  /* --- Spiel-Ebene --- */
  M.game = gamify();
}

function recovery(T) {
  const w = S.w[T] || {};
  const parts = [], detail = [];
  let conf = 'gut';
  const hv = Number.isFinite(w.hrv) ? w.hrv : (M.hrv.last && diffDays(T, M.hrv.last.k) <= 1 ? M.hrv.last.v : NaN);
  const rh = Number.isFinite(w.rhr) ? w.rhr : (M.rhr.last && diffDays(T, M.rhr.last.k) <= 1 ? M.rhr.last.v : NaN);
  const sl = Number.isFinite(w.sleep) ? w.sleep : (M.sleep.last && diffDays(T, M.sleep.last.k) <= 1 ? M.sleep.last.m : NaN);
  const ss = Number.isFinite(w.sscore) ? w.sscore : (M.sleep.last && diffDays(T, M.sleep.last.k) <= 1 ? M.sleep.last.s : NaN);

  if (Number.isFinite(hv) && Number.isFinite(M.hrv.base) && M.hrv.n >= 4) {
    const sdv = Number.isFinite(M.hrv.sd) && M.hrv.sd > .02 ? M.hrv.sd : .12;
    const z = (Math.log(hv) - M.hrv.base) / sdv;
    const sc = clamp(50 + 22 * z, 0, 100);
    parts.push({ k: 'hrv', w: .5, v: sc, z });
    detail.push({ n: 'HRV', v: fx(hv, 0) + ' ms', b: 'Ø ' + fx(Math.exp(M.hrv.base), 0) + ' ms', z, sc });
  }
  if (Number.isFinite(rh) && Number.isFinite(M.rhr.base) && M.rhr.n >= 4) {
    const sdv = Number.isFinite(M.rhr.sd) && M.rhr.sd > .5 ? M.rhr.sd : 2.5;
    const z = (M.rhr.base - rh) / sdv;
    const sc = clamp(50 + 22 * z, 0, 100);
    parts.push({ k: 'rhr', w: .25, v: sc, z });
    detail.push({ n: 'Ruhepuls', v: fx(rh, 0) + ' bpm', b: 'Ø ' + fx(M.rhr.base, 0) + ' bpm', z, sc });
  }
  let slSc = NaN;
  if (Number.isFinite(ss)) slSc = ss;
  else if (Number.isFinite(sl)) slSc = clamp(sl / M.sleep.need * 100, 0, 100);
  if (Number.isFinite(slSc)) {
    parts.push({ k: 'sleep', w: .25, v: slSc });
    detail.push({ n: 'Schlaf', v: Number.isFinite(sl) ? hmShort(sl * 60) + ' h' : fx(slSc, 0), b: Number.isFinite(ss) ? 'Score ' + fx(ss, 0) : 'Ziel ' + hmShort(M.sleep.need * 60) + ' h', sc: slSc });
  }
  if (!parts.length) return { score: NaN, parts: [], detail, conf: 'keine', pen: 0, missing: true };

  const wsum = sum(parts.map(p => p.w));
  let score = sum(parts.map(p => p.v * p.w)) / wsum;

  // Abzug, wenn gestern deutlich mehr Last anlag als die Grundfitness
  const yd = M.days[M.days.length - 2];
  let pen = 0;
  if (yd && M.ctl > 5) { const r = yd.load / M.ctl; if (r > 1) pen = clamp((r - 1) * 9, 0, 12); }
  score = clamp(score - pen, 0, 100);

  const nMin = Math.min(M.hrv.n, M.rhr.n);
  conf = nMin >= 28 ? 'gut' : nMin >= 14 ? 'mittel' : nMin >= 4 ? 'im Aufbau' : 'zu wenig';
  return { score, parts, detail, conf, pen, nBase: nMin, hv, rh, sl, ss };
}

const STRAIN_K = 2.2, STRAIN_MAXR = 3.2;
function strainOf(load, ctl) {
  const ref = Math.max(ctl, 18);
  const r = (load || 0) / ref;
  const v = 21 * Math.log(1 + STRAIN_K * r) / Math.log(1 + STRAIN_K * STRAIN_MAXR);
  return clamp(v, 0, 21);
}
function loadForStrain(s, ctl) {
  const ref = Math.max(ctl, 18);
  const r = (Math.exp(s / 21 * Math.log(1 + STRAIN_K * STRAIN_MAXR)) - 1) / STRAIN_K;
  return r * ref;
}
const strainBand = s => !Number.isFinite(s) ? { n: '–', c: '' } : s < 10 ? { n: 'Leicht', c: 'ok' } : s < 14 ? { n: 'Moderat', c: 'ok' } : s < 18 ? { n: 'Hoch', c: 'warn' } : { n: 'Voll am Anschlag', c: 'bad' };

function targetStrain(rec, ctl) {
  const r = Number.isFinite(rec) ? rec : 60;
  const relLoad = 0.4 + 1.25 * (r / 100);
  const mid = strainOf(relLoad * Math.max(ctl, 18), ctl);
  return { mid, lo: clamp(mid - 1.6, 0, 21), hi: clamp(mid + 1.6, 0, 21), load: relLoad * Math.max(ctl, 18) };
}
function energyOf(rec, load, ctl) {
  if (!Number.isFinite(rec)) return NaN;
  const start = 22 + 0.78 * rec;
  const drain = 72 * (load / (1.25 * Math.max(ctl, 18) + 22));
  const h = new Date().getHours() + new Date().getMinutes() / 60;
  const base = 8 * clamp((h - 7) / 14, 0, 1);
  return clamp(start - drain - base, 3, 100);
}

function zoneStats(nDays) {
  const T = todayKey(), from = addDays(T, -nDays + 1);
  const acts = S.acts.filter(a => a.day >= from && a.day <= T && !a.fenced);
  const z = [0, 0, 0, 0, 0, 0, 0]; let src = 'hr', any = false;
  acts.forEach(a => { if (a.hrz) { a.hrz.forEach((s, i) => { if (i < 7) z[i] += num(s) || 0; }); any = true; } });
  if (!any) { acts.forEach(a => { if (a.pz) { a.pz.forEach((s, i) => { if (i < 7) z[i] += num(s) || 0; }); any = true; } }); src = 'power'; }
  const tot = sum(z);
  // 3-Zonen-Modell: leicht (Z1–2), mittel (Z3), hart (Z4+)
  const easy = z[0] + z[1], mid = z[2], hard = z[3] + z[4] + z[5] + z[6];
  const names = (src === 'hr'
    ? ['Erholung', 'Aerob', 'Tempo', 'Schwelle', 'Über Schwelle', 'Aerobe Kapazität', 'Anaerob']
    : ['Erholung', 'Grundlage', 'Tempo', 'Schwelle', 'VO2max', 'Anaerob', 'Neuromuskulär']);
  const cols = ['#3c4654', '#2ecc9b', '#9bd14a', '#f2c14e', '#ff9a3c', '#ff5f56', '#d14aff'];
  return { z, tot, easy, mid, hard, src, names, cols, any, nDays, pol: tot > 0 ? (easy / tot) : NaN };
}

function paIndex() {
  const T = todayKey(), from = addDays(T, -56);
  const tr = S.acts.filter(a => a.day >= from && isTrain(a));
  const perWeek = tr.length / 8;
  const freq = perWeek < 0.5 ? 0 : perWeek < 1.5 ? 1 : perWeek < 3.5 ? 2.5 : 5;
  const mins = med(tr.map(a => a.dur / 60));
  const dur = !Number.isFinite(mins) ? 0.1 : mins < 15 ? 0.1 : mins < 30 ? 0.38 : mins <= 60 ? 0.75 : 1;
  const z = M.zones || zoneStats(56);
  const hardShare = z.tot > 0 ? (z.mid + z.hard) / z.tot : 0;
  const inten = hardShare < 0.1 ? 1 : hardShare < 0.3 ? 2 : 3;
  // Jurca-Stufe 0 bis 4 aus Häufigkeit, mit Zuschlag für lange und intensive Einheiten
  let lvl = perWeek < 0.5 ? 0 : perWeek < 1.5 ? 1 : perWeek < 2.5 ? 2 : perWeek < 4 ? 3 : 4;
  if (lvl > 0 && Number.isFinite(mins) && mins > 45 && hardShare > 0.2) lvl = Math.min(4, lvl + 1);
  const JD = [0, 0.81, 1.17, 2.16, 3.05];
  return { pa: clamp(freq * dur * inten, 0, 15), freq, dur, inten, perWeek, mins, hardShare, lvl, jd: JD[lvl] };
}

function vo2Estimates() {
  const p = M.p, out = [];
  const rhr = Number.isFinite(M.rhr.r7) ? M.rhr.r7 : M.rhr.base;
  const pa = paIndex(); M.pa = pa;
  const bmi = (Number.isFinite(p.weight) && Number.isFinite(p.height) && p.height > 100) ? p.weight / ((p.height / 100) ** 2) : NaN;
  M.bmi = bmi;
  if (Number.isFinite(p.ftp) && Number.isFinite(p.weight) && p.weight > 30) {
    const pMax = p.ftp / 0.78;
    out.push({ k: 'ftp', n: 'Aus der Radleistung', v: (10.8 * pMax / p.weight) + 7, d: `FTP ${fx(p.ftp, 0)} W ÷ 0,78 = ${fx(pMax, 0)} W bei VO2max\n10,8 × ${fx(pMax, 0)} ÷ ${fx(p.weight, 1)} kg + 7` });
  }
  if (Number.isFinite(p.hrMax) && Number.isFinite(rhr) && rhr > 25)
    out.push({ k: 'uth', n: 'Aus Puls (Uth)', v: 15.3 * p.hrMax / rhr, d: `15,3 × ${fx(p.hrMax, 0)} ÷ ${fx(rhr, 0)}` });
  if (Number.isFinite(p.age) && Number.isFinite(bmi) && Number.isFinite(rhr)) {
    const mets = 18.81 + (p.sex === 'F' ? 0 : 2.49) - 0.08 * p.age - 0.17 * bmi - 0.05 * rhr + pa.jd;
    out.push({ k: 'jurca', n: 'Aus BMI und Puls (Jurca)', v: mets * 3.5, d: `(18,81 + ${p.sex === 'F' ? '0' : '2,49'} − 0,08×${fx(p.age, 0)} − 0,17×${fx(bmi, 1)} − 0,05×${fx(rhr, 0)} + ${fx(pa.jd, 2)}) × 3,5` });
  }
  if (Number.isFinite(p.age) && Number.isFinite(p.waist) && Number.isFinite(rhr)) {
    const v = p.sex === 'F'
      ? 74.736 - 0.247 * p.age - 0.259 * p.waist - 0.114 * rhr + 0.198 * pa.pa
      : 100.27 - 0.296 * p.age - 0.369 * p.waist - 0.155 * rhr + 0.226 * pa.pa;
    out.push({ k: 'hunt', n: 'HUNT-Formel', v, d: `100,27 − 0,296×${fx(p.age, 0)} − 0,369×${fx(p.waist, 0)} − 0,155×${fx(rhr, 0)} + 0,226×${fx(pa.pa, 1)}` });
  }
  const vals = out.map(o => o.v).filter(Number.isFinite);
  return { list: out, best: vals.length ? med(vals) : NaN, spread: vals.length > 1 ? Math.max(...vals) - Math.min(...vals) : NaN, pa };
}

const HUNT_NORM = { M: [[24, 54.4, 8.4], [34, 49.1, 7.5], [44, 47.2, 7.7], [54, 42.6, 7.4], [64, 39.2, 6.7], [75, 35.3, 6.5]], F: [[24, 43.0, 7.7], [34, 40.0, 6.8], [44, 38.4, 6.9], [54, 34.4, 5.7], [64, 31.1, 5.1], [75, 28.3, 5.2]] };
function normVO2(age, sex) {
  const t = HUNT_NORM[sex === 'F' ? 'F' : 'M'];
  if (age <= t[0][0]) return { v: t[0][1], sd: t[0][2] };
  if (age >= t[t.length - 1][0]) return { v: t[t.length - 1][1], sd: t[t.length - 1][2] };
  for (let i = 1; i < t.length; i++) if (age <= t[i][0]) {
    const [a0, v0, s0] = t[i - 1], [a1, v1, s1] = t[i], f = (age - a0) / (a1 - a0);
    return { v: v0 + f * (v1 - v0), sd: s0 + f * (s1 - s0) };
  }
  return { v: t[t.length - 1][1], sd: t[t.length - 1][2] };
}
function missingFor() {
  const p = M.p, out = [];
  if (!Number.isFinite(p.age)) out.push('dein Geburtsjahr');
  if (!Number.isFinite(p.weight)) out.push('dein Gewicht');
  if (!Number.isFinite(p.height)) out.push('deine Größe');
  return out;
}
function fitnessAge() {
  const p = M.p, v = M.vo2.best;
  if (!Number.isFinite(v) || !Number.isFinite(p.age)) return { age: NaN, v, need: missingFor() };
  const t = HUNT_NORM[p.sex === 'F' ? 'F' : 'M'];
  let fa = NaN;
  for (let a = 20; a <= 80; a += 0.25) { const n = normVO2(a, p.sex); if (n.v <= v) { fa = a; break; } }
  if (!Number.isFinite(fa)) fa = 80;
  if (v > t[0][1]) fa = Math.max(20, 20 - (v - t[0][1]) / 0.35);
  const norm = normVO2(p.age, p.sex);
  const pct = Number.isFinite(norm.sd) ? clamp(50 + 34.1 * ((v - norm.v) / norm.sd) * 0.98, 1, 99) : NaN;
  return { age: fa, v, norm: norm.v, sd: norm.sd, pct, delta: p.age - fa };
}

function efTrend() {
  const rows = S.acts.filter(a => Number.isFinite(a.ef) && a.ef > 0 && isTrain(a)).slice(0, 80).reverse()
    .map(a => ({ k: a.day, v: a.ef, sport: a.sport }));
  if (rows.length < 4) return { rows, slope: NaN };
  const n = rows.length, xs = rows.map((_, i) => i), ys = rows.map(r => r.v);
  const mx = mean(xs), my = mean(ys);
  const slope = sum(xs.map((x, i) => (x - mx) * (ys[i] - my))) / sum(xs.map(x => (x - mx) ** 2));
  return { rows, slope, first: mean(ys.slice(0, Math.max(3, n >> 2))), lastv: mean(ys.slice(-Math.max(3, n >> 2))) };
}

function trainingStatus() {
  const parts = [];
  const hist = M.days.map(d => d.ctl).filter(Number.isFinite);
  const best = Math.max(...hist, 1);
  // 1. Grundlage: eigene Bestmarke und absolute Höhe
  const rel = clamp(M.ctl / best, 0, 1), abs = clamp(M.ctl / 80, 0, 1);
  parts.push({ k: 'base', n: 'Grundlage', v: 100 * (0.6 * rel + 0.4 * abs), hint: 'Fitness ' + fx(M.ctl, 0) + ', Bestwert ' + fx(best, 0) });
  // 2. Aufbau: Rampe über 4 Wochen, Zielkorridor +1 bis +5
  const r = Number.isFinite(M.ramp28) ? M.ramp28 : 0;
  const build = r < -3 ? 15 : r < 0 ? 40 + (r + 3) * 8 : r <= 5 ? 70 + r * 6 : clamp(100 - (r - 5) * 12, 25, 100);
  parts.push({ k: 'build', n: 'Aufbau', v: clamp(build, 0, 100), hint: (r >= 0 ? '+' : '−') + fx(Math.abs(r), 1) + ' Fitness pro Woche' });
  // 3. Konstanz: Trainingstage pro Woche über 8 Wochen und längste Lücke
  const w8 = M.weeks.slice(-8);
  const dpw = w8.length ? mean(w8.map(w => w.days)) : 0;
  let gap = 0, run = 0;
  M.days.slice(-56).forEach(d => { if (d.acts.some(isTrain)) run = 0; else { run++; gap = Math.max(gap, run); } });
  const cons = clamp(dpw / 4 * 100, 0, 100) * (gap > 10 ? 0.6 : gap > 6 ? 0.82 : 1);
  parts.push({ k: 'cons', n: 'Konstanz', v: cons, hint: fx(dpw, 1) + ' Trainingstage pro Woche, längste Pause ' + gap + ' Tage' });
  // 4. Balance: Belastungsverhältnis und Monotonie
  const a = M.acwr, mo = M.mono;
  let bal = 70;
  if (Number.isFinite(a)) bal = a >= 0.8 && a <= 1.3 ? 100 : a < 0.8 ? clamp(100 - (0.8 - a) * 110, 25, 100) : clamp(100 - (a - 1.3) * 130, 10, 100);
  if (Number.isFinite(mo) && mo > 2) bal = clamp(bal - (mo - 2) * 30, 10, 100);
  parts.push({ k: 'bal', n: 'Balance', v: bal, hint: 'Verhältnis ' + fx(a, 2) + ', Monotonie ' + fx(mo, 2) });

  const score = clamp(mean(parts.map(p => p.v)), 0, 100);
  const band = score >= 80 ? { t: 'Sehr solide', c: 'ok' } : score >= 65 ? { t: 'Gut aufgestellt', c: 'ok' }
    : score >= 48 ? { t: 'Ausbaufähig', c: 'warn' } : { t: 'Da geht mehr', c: 'bad' };
  const weak = parts.slice().sort((x, y) => x.v - y.v)[0];
  const tips = {
    base: 'Deine Grundlage ist der Hebel. Mehr ruhige Stunden pro Woche bauen sie am verlässlichsten auf.',
    build: r > 5 ? 'Du steigerst gerade sehr schnell. Eine ruhigere Woche beugt Überlastung vor.' : 'Die Last steigt kaum noch. Eine Einheit mehr pro Woche oder längere Grundlagen bringen dich weiter.',
    cons: 'Regelmäßigkeit bringt mehr als einzelne harte Tage. Drei bis vier feste Termine pro Woche sind das Ziel.',
    bal: 'Das Verhältnis von frischer zu gewohnter Last passt nicht. Abwechslung zwischen harten und wirklich leichten Tagen hilft.'
  };
  return { score, parts, band, weak, text: `Am schwächsten steht gerade ${weak.n.toLowerCase()}. ${tips[weak.k]}` };
}

function weekRows(n) {
  const T = todayKey(), out = [];
  for (let i = n - 1; i >= 0; i--) {
    const w0 = addDays(monday(T), -7 * i);
    const ds = M.days.filter(d => d.k >= w0 && d.k < addDays(w0, 7));
    if (!ds.length) continue;
    const acts = ds.flatMap(d => d.acts).filter(a => !a.fenced);
    out.push({
      k: w0, load: sum(ds.map(d => d.load)), dur: sum(acts.map(a => a.dur)),
      dist: sum(acts.map(a => a.dist)), n: acts.filter(isTrain).length,
      days: ds.filter(d => d.acts.some(isTrain)).length,
      ctl: ds[ds.length - 1].ctl
    });
  }
  return out;
}

/* ============================ Spiel-Ebene ============================ */
function activeDay(d) {
  if (d.acts.some(isTrain)) return 2;
  const st = d.w && d.w.steps;
  if (Number.isFinite(st) && st >= 7500) return 1;
  if (d.load > 0) return 1;
  return 0;
}
function gamify() {
  const days = M.days, T = todayKey();
  const xp = Math.round(sum(days.map(d => d.load)) + 12 * days.filter(d => activeDay(d) === 2).length);
  const lvlOf = x => Math.max(1, Math.floor(Math.sqrt(Math.max(0, x) / 130)));
  const xpFor = l => Math.round(130 * l * l);
  const lvl = lvlOf(xp);
  const cur = xpFor(lvl), nxt = xpFor(lvl + 1);

  // Serie: zurück ab gestern, heute zählt nur wenn schon aktiv
  let streak = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    const a = activeDay(days[i]);
    if (i === days.length - 1 && a === 0) continue;
    if (a > 0) streak++; else break;
  }
  let best = 0, run = 0;
  days.forEach(d => { if (activeDay(d) > 0) { run++; best = Math.max(best, run); } else run = 0; });

  const wk = days.filter(d => d.k >= monday(T));
  const wLoad = sum(wk.map(d => d.load));
  const wTarget = Math.max(140, Math.round(M.ctl * 7));
  const wDays = wk.filter(d => activeDay(d) === 2).length;
  const wSleep = wk.filter(d => d.w && d.w.sleep >= 420).length;
  const rings = [
    { n: 'Belastung', v: wLoad, t: wTarget, c: 'var(--strain)', u: '' },
    { n: 'Trainingstage', v: wDays, t: 4, c: 'var(--rec)', u: '' },
    { n: 'Nächte ≥ 7 h', v: wSleep, t: 5, c: 'var(--sleep)', u: '' }
  ];

  const weeks = M.weeks || [];
  const maxCtl = Math.max(...days.map(d => d.ctl).filter(Number.isFinite), 0);
  const maxHrv = Math.max(...M.hrvRows.map(r => r.v), 0);
  const longRide = Math.max(...S.acts.filter(a => a.sport === 'ride' && !a.fenced).map(a => a.dist || 0), 0);
  const longRun = Math.max(...S.acts.filter(a => a.sport === 'run' && !a.fenced).map(a => a.dist || 0), 0);
  const wkBest = weeks.length ? weeks[weeks.length - 1] : null;
  let inRow = 0; for (let i = weeks.length - 1; i >= 0; i--) { if (weeks[i].n >= 3) inRow++; else break; }
  const maxStrain = Math.max(...days.slice(-90).map(d => strainOf(d.load, M.ctl)), 0);

  const B = (e, n, d, on) => ({ e, n, d, on: !!on });
  const badges = [
    B('🔥', 'Serie 7 Tage', '7 aktive Tage am Stück', best >= 7),
    B('🔥', 'Serie 14 Tage', '14 aktive Tage am Stück', best >= 14),
    B('🔥', 'Serie 30 Tage', '30 aktive Tage am Stück', best >= 30),
    B('🎯', 'Verlässlich', '4 Wochen mit je 3 Einheiten', inRow >= 4),
    B('⏱️', '5-Stunden-Woche', '5 h Training in einer Woche', weeks.some(w => w.dur >= 18000)),
    B('⏱️', '10-Stunden-Woche', '10 h Training in einer Woche', weeks.some(w => w.dur >= 36000)),
    B('🚲', '100-km-Woche', '100 km auf dem Rad in einer Woche', weeks.some(w => w.dist >= 1e5)),
    B('🚲', 'Lange Ausfahrt', 'Eine Fahrt über 80 km', longRide >= 8e4),
    B('👟', 'Zehner', 'Ein Lauf über 10 km', longRun >= 1e4),
    B('👟', 'Halbmarathon', 'Ein Lauf über 21,1 km', longRun >= 21097),
    B('⚡', 'Vollgas', 'Eine Tagesbelastung über 16', maxStrain >= 16),
    B('📈', 'Bestform', 'Fitness über 40', maxCtl >= 40),
    B('📈', 'Starke Fitness', 'Fitness über 70', maxCtl >= 70),
    B('🌙', 'Ausgeschlafen', '5 Nächte mit 7 h in einer Woche', wSleep >= 5),
    B('💚', 'Toperholt', 'Erholung über 90', Number.isFinite(M.rec.score) && M.rec.score >= 90),
    B('🧘', 'Ruhiger Puls', 'Ruhepuls unter 50', Number.isFinite(M.rhr.r7) && M.rhr.r7 < 50),
    B('🫀', 'HRV über 60', 'HRV-Bestwert über 60 ms', maxHrv >= 60),
    B('🏔️', 'Bergfest', '1000 Höhenmeter in einer Woche', weeks.some(w => sum((M.days.filter(d => d.k >= w.k && d.k < addDays(w.k, 7)).flatMap(d => d.acts)).map(a => a.elev)) >= 1000))
  ];
  return { xp, lvl, cur, nxt, pct: clamp((xp - cur) / Math.max(1, nxt - cur), 0, 1), streak, best, rings, badges, inRow, wLoad, wTarget };
}

/* ============================ Diagramme (scharf, ohne Glättung) ============================ */
const CH = {};
const cssv = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
function baseOpts(o = {}) {
  const line = 'rgba(255,255,255,.07)', mut = '#8a93a3';
  return {
    responsive: true, maintainAspectRatio: false,
    devicePixelRatio: Math.max(2, window.devicePixelRatio || 1),
    animation: false, normalized: true,
    interaction: { mode: 'index', intersect: false },
    layout: { padding: { top: 4, right: 2, bottom: 0, left: 0 } },
    elements: {
      line: { tension: 0, borderJoinStyle: 'miter', borderCapStyle: 'butt', borderWidth: 1.6 },
      point: { radius: 0, hoverRadius: 3.5, hitRadius: 10, borderWidth: 0 },
      bar: { borderRadius: 0, borderSkipped: false }
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#11151b', borderColor: 'rgba(255,255,255,.18)', borderWidth: 1,
        cornerRadius: 3, padding: 8, displayColors: true, boxWidth: 8, boxHeight: 8,
        titleFont: { size: 11, weight: '600' }, bodyFont: { size: 12 },
        callbacks: o.tip || {}
      }
    },
    scales: {
      x: {
        grid: { color: line, drawTicks: false, lineWidth: 1 },
        border: { color: 'rgba(255,255,255,.14)' },
        ticks: { color: mut, font: { size: 10 }, maxRotation: 0, autoSkipPadding: 14, padding: 5 },
        ...(o.x || {})
      },
      y: {
        grid: { color: line, drawTicks: false, lineWidth: 1 },
        border: { display: false },
        ticks: { color: mut, font: { size: 10 }, padding: 6, maxTicksLimit: 5 },
        ...(o.y || {})
      },
      ...extraScales(o)
    }
  };
}
function extraScales(o) {
  const out = {};
  Object.keys(o || {}).forEach(k => {
    if (k === 'x' || k === 'y' || k === 'tip') return;
    out[k] = Object.assign({
      grid: { display: false }, border: { display: false },
      ticks: { color: '#8a93a3', font: { size: 10 }, maxTicksLimit: 4 }
    }, o[k]);
  });
  return out;
}
function chart(cv, type, data, opts) {
  if (!cv || typeof Chart === 'undefined') return null;
  const id = cv.id || (cv.id = 'c' + Math.random().toString(36).slice(2));
  if (CH[id]) { CH[id].destroy(); delete CH[id]; }
  CH[id] = new Chart(cv, { type, data, options: opts });
  return CH[id];
}
function chBox(h, id) { return `<div class="chw" style="height:${h}px"><canvas id="${id}"></canvas></div>`; }

/* Mini-Sparkline als SVG — gestochen scharf, ohne Rundung */
function spark(vals, color, h = 22) {
  const f = vals.map(v => Number.isFinite(v) ? v : null);
  const ok = f.filter(v => v != null);
  if (ok.length < 2) return '';
  const mn = Math.min(...ok), mx = Math.max(...ok), rng = (mx - mn) || 1, n = f.length, w = 100;
  let d = '', pen = false;
  f.forEach((v, i) => {
    if (v == null) { pen = false; return; }
    const x = (i / (n - 1)) * w, y = h - 2 - ((v - mn) / rng) * (h - 4);
    d += (pen ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2) + ' '; pen = true;
  });
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" fill="none" stroke="${color}" stroke-width="1.4" vector-effect="non-scaling-stroke"/></svg>`;
}
function ringBox(o) {
  return `<div class="ring"${o.m ? ` data-m="${o.m}"` : ' style="cursor:default"'}>
    <div class="rwrap">${ringSvg(o.pct, o.c)}<div class="rin">
      <div class="rv">${o.v}</div>${o.u ? `<div class="ru">${esc(o.u)}</div>` : ''}</div></div>
    <div class="rl">${esc(o.l)}</div><div class="rs">${o.s}</div></div>`;
}
function ringSvg(pct, color, size = 76, w = 6) {
  const r = (size - w) / 2, c = 2 * Math.PI * r, off = c * (1 - clamp(pct, 0, 1));
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="${w}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${w}"
      stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" stroke-linecap="butt"
      transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>`;
}

/* ============================ Oberfläche ============================ */
const VIEWS = ['today', 'form', 'train', 'body', 'level'];
const RANGES = [{ v: 30, n: '30 T' }, { v: 90, n: '90 T' }, { v: 365, n: '1 Jahr' }, { v: 9999, n: 'Alles' }];
const spanDays = () => S.range >= 9999 ? M.days.length : S.range;
/* Lange Reihen ausdünnen, damit die Diagramme flüssig bleiben */
function dateTicks(keys) {
  const n = keys.length, span = n ? diffDays(keys[n - 1], keys[0]) : 0;
  const out = new Array(n).fill('');
  let lastY = '', lastM = '';
  for (let i = 0; i < n; i++) {
    const k = keys[i], y = k.slice(0, 4), mo = k.slice(5, 7);
    if (span > 420) { if (y !== lastY) { out[i] = y; lastY = y; } }
    else if (span > 100) { if (mo !== lastM) { out[i] = MON[+mo - 1]; lastM = mo; lastY = y; } }
    else { if (i === 0 || (i > 0 && +k.slice(-2) === 1)) out[i] = dm(k); }
  }
  return out;
}
function thin(arr, max) {
  if (arr.length <= max) return arr;
  const step = arr.length / max, out = [];
  for (let i = 0; i < max; i++) out.push(arr[Math.floor(i * step)]);
  if (out[out.length - 1] !== arr[arr.length - 1]) out[out.length - 1] = arr[arr.length - 1];
  return out;
}
function paint() {
  const T = todayKey();
  $('hdDate').textContent = wdOf(T) + ', ' + dm(T) + '.';
  const d = $('dot'); d.className = 'dot';
  if (S.loaded && M.rec && Number.isFinite(M.rec.score)) d.classList.add(M.rec.score >= 67 ? 'ok' : M.rec.score >= 34 ? 'warn' : 'bad');
  $('hdSub').textContent = S.deep ? S.deep : S.busy ? 'Lade Daten …'
    : !S.key ? 'Nicht verbunden'
      : S.stamp ? 'Stand ' + new Date(S.stamp).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
        : '—';
  $('btnRefresh').classList.toggle('spin', S.busy);
  banner();
  VIEWS.forEach(v => { $('v-' + v).hidden = v !== S.view; });
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === S.view));
  if (!S.loaded) { $('v-' + S.view).innerHTML = S.key ? `<div class="empty">Daten werden geladen …</div>` : `<div class="empty">Verbinde dich oben rechts über das Zahnrad mit Intervals.icu.</div>`; return; }
  ({ today: rToday, form: rForm, train: rTrain, body: rBody, level: rLevel })[S.view]();
}
const gone = new Set();            // nur für diese Sitzung (Fehler)
const goneHard = store.get('gone', {});  // dauerhaft (Hinweise)
function dismiss(id, hard) {
  if (hard) { goneHard[id] = 1; store.set('gone', goneHard); } else gone.add(id);
  paint();
}
function banner() {
  const b = $('banner'), m = [];
  if (S.view !== 'today' && S.key && !S.err) { b.hidden = true; b.innerHTML = ''; return; }
  if (!S.key) m.push({ id: 'nokey', c: 'warn', keep: 1, t: 'Noch kein Intervals.icu-Schlüssel hinterlegt.', btn: 'Verbinden', a: 'cfg' });
  else if (S.err) {
    const e = S.err;
    if (e.code === 'badkey') m.push({ id: 'badkey', c: 'bad', t: 'Intervals.icu nimmt den gespeicherten Schlüssel nicht an.', btn: 'Schlüssel ändern', a: 'cfg' });
    else if (e.code === 'rate') m.push({ id: 'rate', c: 'warn', t: 'Intervals.icu bremst gerade zu viele Abfragen aus. Versuch es in ein paar Minuten noch einmal.' });
    else m.push({ id: 'net', c: 'warn', t: 'Keine Verbindung zu Intervals.icu. Angezeigt werden die zuletzt geladenen Daten.' });
  }
  if (S.loaded && M.rec && M.rec.conf === 'zu wenig') m.push({ id: 'base', c: 'info', hard: 1, t: 'Die Basislinie für HRV und Ruhepuls baut sich noch auf. Ab etwa zwei Wochen werden die Bewertungen verlässlich.' });
  else if (S.loaded && M.rec && (M.rec.conf === 'im Aufbau' || M.rec.conf === 'mittel')) m.push({ id: 'base', c: 'info', hard: 1, t: `Basislinie aus ${M.rec.nBase} Tagen (${M.rec.conf}). Je mehr Nächte, desto genauer die Erholung.` });
  if (S.fenced > 0) m.push({ id: 'strava', c: 'info', hard: 1, t: `${S.fenced} Einheiten kommen über Strava in Intervals an. Strava gibt dafür keine Werte heraus, sie fehlen hier.` });
  const vis = m.filter(x => x.keep || (!gone.has(x.id) && !goneHard[x.id]));
  b.hidden = !vis.length;
  b.innerHTML = vis.map(x => `<div class="msg ${x.c}">
    ${x.keep ? '' : `<button class="msg-x" type="button" data-x="${x.id}" data-hard="${x.hard ? 1 : 0}" aria-label="Meldung ausblenden">
      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4"/></svg></button>`}
    <div class="msg-t">${esc(x.t)}</div>
    ${x.btn ? `<div><button class="btn" data-act="${x.a}">${esc(x.btn)}</button></div>` : ''}</div>`).join('');
}

function ageDelta(d) {
  if (!Number.isFinite(d)) return '–';
  const n = Math.round(Math.abs(d));
  if (n === 0) return 'genau im Schnitt';
  return n + (n === 1 ? ' Jahr ' : ' Jahre ') + (d > 0 ? 'jünger' : 'älter');
}
const verdict = s => !Number.isFinite(s) ? { t: 'Keine Daten', c: '' }
  : s >= 80 ? { t: 'Top erholt', c: 'ok' } : s >= 67 ? { t: 'Gut erholt', c: 'ok' }
    : s >= 50 ? { t: 'Solide', c: '' } : s >= 34 ? { t: 'Angeschlagen', c: 'warn' } : { t: 'Ausgelaugt', c: 'bad' };
const formState = f => !Number.isFinite(f) ? { t: '–', c: '' }
  : f > 20 ? { t: 'Sehr frisch, Form fällt ab', c: 'warn' } : f > 5 ? { t: 'Frisch', c: 'ok' }
    : f >= -10 ? { t: 'Ausgeglichen', c: 'ok' } : f >= -25 ? { t: 'Produktiv belastet', c: 'warn' } : { t: 'Stark überlastet', c: 'bad' };
const acwrState = r => !Number.isFinite(r) ? { t: '–', c: '' }
  : r < 0.8 ? { t: 'Unterfordert', c: 'warn' } : r <= 1.3 ? { t: 'Optimaler Bereich', c: 'ok' }
    : r <= 1.5 ? { t: 'Erhöht', c: 'warn' } : { t: 'Überlastung droht', c: 'bad' };

function tile(key, label, val, unit, ctx, cls, sparkVals, color) {
  return `<div class="tile tap" data-m="${key}">
    <div><div class="tl">${esc(label)}</div>
    <div class="tv">${val}${unit ? `<small>${esc(unit)}</small>` : ''}</div>
    <div class="tc ${cls || ''}">${ctx || ''}</div></div>
    ${sparkVals ? spark(sparkVals, color || '#8a93a3') : ''}</div>`;
}

/* ---------- Heute ---------- */
function rToday() {
  const T = todayKey(), v = $('v-today');
  const R = M.rec, st = M.strain, tg = M.target, vd = verdict(R.score), sb = strainBand(st);
  const d7 = M.days.slice(-7);
  const acts = (M.byDay[T] || []).filter(a => !a.fenced);
  const sl = R.sl;

  v.innerHTML = `
  <div class="rings">
    ${ringBox({ m: 'strain', pct: st / 21, c: cssv('--strain'), v: fx(st, 1), u: 'von 21', l: 'Belastung', s: sb.n })}
    ${ringBox({ m: 'recovery', pct: (R.score || 0) / 100, c: cssv('--rec'), v: fx(R.score, 0), u: '%', l: 'Erholung', s: vd.t })}
    ${ringBox({ m: 'sleep', pct: Number.isFinite(sl) ? sl / M.sleep.need : 0, c: cssv('--sleep'), v: Number.isFinite(sl) ? hmShort(sl * 60) : '–', u: 'Std.', l: 'Schlaf', s: Number.isFinite(R.ss) ? 'Score ' + fx(R.ss, 0) : 'letzte Nacht' })}
  </div>

  <div class="card tap" data-m="target">
    <div class="sec" style="margin:0 0 8px"><h3>Heute empfohlen</h3><span>${fx(tg.lo, 1)} – ${fx(tg.hi, 1)}</span></div>
    <div class="bullet">
      <i class="z" style="left:0;width:${(10 / 21 * 100).toFixed(1)}%;background:rgba(46,204,155,.14)"></i>
      <i class="z" style="left:${(10 / 21 * 100).toFixed(1)}%;width:${(4 / 21 * 100).toFixed(1)}%;background:rgba(242,182,60,.14)"></i>
      <i class="z" style="left:${(14 / 21 * 100).toFixed(1)}%;width:${(7 / 21 * 100).toFixed(1)}%;background:rgba(255,95,86,.14)"></i>
      <i class="z" style="left:${(tg.lo / 21 * 100).toFixed(1)}%;width:${((tg.hi - tg.lo) / 21 * 100).toFixed(1)}%;background:rgba(255,255,255,.14)"></i>
      <i class="v" style="width:${(st / 21 * 100).toFixed(1)}%;background:var(--strain)"></i>
      <i class="t" style="left:${(tg.mid / 21 * 100).toFixed(1)}%"></i>
    </div>
    <p class="fine" style="margin-top:9px">${esc(adviceToday(R, st, tg))}</p>
  </div>

  <div class="card tap" data-m="status">
    <div class="sec" style="margin:0 0 9px"><h3>Trainingsstand</h3><span class="${M.status.band.c === 'ok' ? 'up' : M.status.band.c === 'bad' ? 'dn' : ''}">${esc(M.status.band.t)}</span></div>
    <div style="display:flex;align-items:center;gap:13px">
      <div style="font-size:31px;font-weight:700;letter-spacing:-.03em;line-height:1">${fx(M.status.score, 0)}</div>
      <div style="flex:1 1 auto;display:grid;grid-template-columns:repeat(4,1fr);gap:5px">
        ${M.status.parts.map(pp => `<div><div class="bar" style="height:5px"><i style="width:${clamp(pp.v, 0, 100).toFixed(0)}%;background:${pp.v >= 70 ? 'var(--ok)' : pp.v >= 45 ? 'var(--warn)' : 'var(--bad)'}"></i></div>
          <div style="font-size:9px;color:var(--mut);margin-top:4px;letter-spacing:.03em">${esc(pp.n)}</div></div>`).join('')}
      </div>
    </div>
  </div>

  <div class="tiles">
    ${tile('energy', 'Energie', fx(M.energy, 0), '%', energyTxt(M.energy), '', d7.map(d => strainOf(d.load, M.ctl)), cssv('--strain'))}
    ${tile('hrv', 'HRV', M.hrv.last ? fx(M.hrv.last.v, 0) : '–', 'ms', hrvShort(), hrvCls(), M.hrvRows.slice(-21).map(r => r.v), cssv('--hrv'))}
    ${tile('rhr', 'Ruhepuls', M.rhr.last ? fx(M.rhr.last.v, 0) : '–', 'bpm', rhrShort(), '', M.rhrRows.slice(-21).map(r => r.v), '#ff8fa3')}
    ${tile('form', 'Form', fx(M.form, 0), '', formState(M.form).t, formState(M.form).c, M.days.slice(-42).map(d => d.form), cssv('--form'))}
  </div>

  <div class="sec"><h3>Letzte 14 Tage</h3><span>Belastung und Erholung</span></div>
  <div class="card">${chBox(150, 'cToday')}
    <div class="lg"><span><i style="background:${cssv('--strain')}"></i>Belastung 0–21</span><span><i style="background:${cssv('--rec')}"></i>Erholung %</span></div>
  </div>

  <div class="sec"><h3>Heute</h3><span>${acts.length ? acts.length + ' Einheiten' : 'noch nichts'}</span></div>
  <div class="card flat">${acts.length ? `<div class="lst">${acts.map(actRow).join('')}</div>` : '<div class="empty">Heute noch keine Einheit aufgezeichnet.</div>'}</div>`;

  const keys = M.days.slice(-14);
  chart($('cToday'), 'bar', {
    labels: keys.map(d => wdOf(d.k)),
    datasets: [
      { data: keys.map(d => strainOf(d.load, M.ctl)), backgroundColor: 'rgba(76,141,255,.55)', borderColor: cssv('--strain'), borderWidth: 1, yAxisID: 'y', order: 2 },
      { type: 'line', data: keys.map(d => recAt(d.k)), borderColor: cssv('--rec'), borderWidth: 1.6, pointRadius: 2, pointBackgroundColor: cssv('--rec'), spanGaps: true, yAxisID: 'y1', order: 1 }
    ]
  }, baseOpts({ y: { min: 0, max: 21, ticks: { stepSize: 7, color: '#8a93a3', font: { size: 10 } } }, y1: { position: 'right', min: 0, max: 100, grid: { display: false }, border: { display: false }, ticks: { color: '#8a93a3', font: { size: 10 }, maxTicksLimit: 3 } } }));
}
function recAt(k) {
  const w = S.w[k]; if (!w) return null;
  const parts = [], ws = [];
  if (Number.isFinite(w.hrv) && Number.isFinite(M.hrv.base)) { const s = Number.isFinite(M.hrv.sd) && M.hrv.sd > .02 ? M.hrv.sd : .12; parts.push(clamp(50 + 22 * (Math.log(w.hrv) - M.hrv.base) / s, 0, 100)); ws.push(.5); }
  if (Number.isFinite(w.rhr) && Number.isFinite(M.rhr.base)) { const s = Number.isFinite(M.rhr.sd) && M.rhr.sd > .5 ? M.rhr.sd : 2.5; parts.push(clamp(50 + 22 * (M.rhr.base - w.rhr) / s, 0, 100)); ws.push(.25); }
  const sc = Number.isFinite(w.sscore) ? w.sscore : (Number.isFinite(w.sleep) ? clamp(w.sleep / M.sleep.need * 100, 0, 100) : NaN);
  if (Number.isFinite(sc)) { parts.push(sc); ws.push(.25); }
  if (!parts.length) return null;
  return clamp(sum(parts.map((p, i) => p * ws[i])) / sum(ws), 0, 100);
}
function adviceToday(R, st, tg) {
  if (!Number.isFinite(R.score)) return 'Für eine Empfehlung fehlen HRV, Ruhepuls oder Schlaf von heute Nacht. Trag die Uhr nachts und synchronisiere die Zepp-App.';
  const rest = tg.mid - st;
  const base = R.score >= 80 ? 'Du bist top erholt. Heute ist eine harte Einheit möglich: Intervalle oder ein längerer Block an der Schwelle.'
    : R.score >= 67 ? 'Gut erholt. Eine normale Einheit passt, auch mit etwas Intensität.'
      : R.score >= 50 ? 'Solide, aber nicht frisch. Grundlage in Zone 1 bis 2 ist heute die bessere Wahl.'
        : R.score >= 34 ? 'Dein Körper zeigt Restmüdigkeit. Locker bleiben, kurze Einheit oder Ruhetag.'
          : 'Deutlich angeschlagen. Heute Ruhetag, Schlaf nachholen.';
  const add = rest > 2 ? ` Von deinem Tagesziel fehlen noch ${fx(rest, 1)} Punkte.` : rest < -2 ? ` Du liegst ${fx(-rest, 1)} Punkte über dem Tagesziel — das reicht für heute.` : ' Du liegst genau im Zielbereich.';
  return base + add;
}
const energyTxt = e => !Number.isFinite(e) ? 'keine Daten' : e >= 70 ? 'viel Reserve' : e >= 45 ? 'solide Reserve' : e >= 25 ? 'wird knapp' : 'fast leer';
function hrvShort() {
  if (!M.hrv.last) return 'keine Daten';
  if (!Number.isFinite(M.hrv.base) || M.hrv.n < 4) return `Basislinie: ${M.hrv.n} von 60 Tagen`;
  const d = Math.log(M.hrv.last.v) - M.hrv.base;
  const swc = M.hrv.swc;
  if (!Number.isFinite(swc) || swc <= 0) return 'Ø ' + fx(Math.exp(M.hrv.base), 0) + ' ms';
  if (d > 2 * swc) return 'deutlich über normal';
  if (d > swc) return 'über normal';
  if (d < -2 * swc) return 'deutlich unterdrückt';
  if (d < -swc) return 'unter normal';
  return 'im Normalbereich';
}
const hrvCls = () => {
  if (!M.hrv.last || !Number.isFinite(M.hrv.swc)) return '';
  const d = Math.log(M.hrv.last.v) - M.hrv.base;
  return d < -2 * M.hrv.swc ? 'dn' : d < -M.hrv.swc ? 'nt' : d > M.hrv.swc ? 'up' : '';
};
function rhrShort() {
  if (!M.rhr.last) return 'keine Daten';
  if (!Number.isFinite(M.rhr.base)) return '–';
  const d = M.rhr.last.v - M.rhr.base;
  return (d >= 0 ? '+' : '−') + fx(Math.abs(d), 1) + ' zum Schnitt';
}
function actRow(a) {
  const sp = SPORT[a.sport] || SPORT.other;
  const bits = [];
  if (a.dist > 300) bits.push(fkm(a.dist) + ' km');
  bits.push(hmShort(a.dur) + ' h');
  if (a.hr > 0) bits.push(fx(a.hr, 0) + ' bpm');
  if (a.pw > 0) bits.push(fx(a.pw, 0) + ' W');
  return `<div class="li" data-act="${esc(a.id)}">
    <div class="ic" style="color:${sp.c}">${sp.e}</div>
    <div class="mn"><div class="t1">${esc(a.name || sp.n)}</div><div class="t2">${wdOf(a.day)}, ${dm(a.day)}. · ${bits.join(' · ')}</div></div>
    <div class="rt"><b>${Number.isFinite(a.load) ? fx(a.load, 0) : '–'}</b><span>Last</span></div></div>`;
}

/* ---------- Form ---------- */
function rForm() {
  const v = $('v-form'), n = spanDays(), ds0 = M.days.slice(-n), ds = thin(ds0, 420);
  const z = M.zones;
  v.innerHTML = `
  <div class="seg" id="segRange">
    ${RANGES.map(r => `<button type="button" data-r="${r.v}" aria-pressed="${r.v === n}">${r.n}</button>`).join('')}
  </div>

  <div class="card">
    <div class="sec" style="margin:0 0 8px"><h3>Fitness · Ermüdung · Form</h3><span>Intervals.icu</span></div>
    ${chBox(190, 'cPmc')}
    <div class="lg"><span><i style="background:#4c8dff"></i>Fitness (CTL)</span><span><i style="background:#ff5f56"></i>Ermüdung (ATL)</span><span><i style="background:#8b7bff"></i>Form (CTL−ATL)</span></div>
  </div>

  <div class="tiles t3">
    ${tile('ctl', 'Fitness', fx(M.ctl, 0), '', 'Schnitt über 42 Tage', '', thin(ds0, 120).map(d => d.ctl), '#4c8dff')}
    ${tile('atl', 'Ermüdung', fx(M.atl, 0), '', 'Schnitt über 7 Tage', '', thin(ds0, 120).map(d => d.atl), '#ff5f56')}
    ${tile('form', 'Form', fx(M.form, 0), '', formState(M.form).t, formState(M.form).c, thin(ds0, 120).map(d => d.form), '#ff7a59')}
  </div>
  <div class="tiles t3">
    ${tile('acwr', 'Verhältnis', fx(M.acwr, 2), '', acwrState(M.acwr).t, acwrState(M.acwr).c, thin(ds0, 120).map(d => d.acwr), '#f2c14e')}
    ${tile('ramp', 'Rampe', (M.ramp >= 0 ? '+' : '−') + fx(Math.abs(M.ramp), 1), '/Wo', rampTxt(M.ramp), rampCls(M.ramp), null)}
    ${tile('mono', 'Monotonie', fx(M.mono, 2), '', M.mono > 2 ? 'zu gleichförmig' : 'gut verteilt', M.mono > 2 ? 'dn' : 'up', null)}
  </div>

  <div class="sec"><h3>Wochenbelastung</h3><span>letzte ${Math.min(M.weeks.length, n > 400 ? 78 : n > 150 ? 26 : 16)} Wochen</span></div>
  <div class="card">${chBox(140, 'cWeeks')}</div>

  <div class="sec"><h3>Intensitätsverteilung</h3><span>${z.nDays} Tage · ${z.src === 'hr' ? 'Puls' : 'Leistung'}</span></div>
  <div class="card tap" data-m="zones">
    ${zoneBar(z)}
    <div class="lg" style="margin-top:10px"><span>Leicht ${fx(z.tot ? z.easy / z.tot * 100 : NaN, 0)} %</span><span>Mittel ${fx(z.tot ? z.mid / z.tot * 100 : NaN, 0)} %</span><span>Hart ${fx(z.tot ? z.hard / z.tot * 100 : NaN, 0)} %</span></div>
  </div>`;

  const lab = ds.map(d => d.k), tk = dateTicks(lab);
  chart($('cPmc'), 'line', {
    labels: lab,
    datasets: [
      { data: ds.map(d => d.ctl), borderColor: '#4c8dff', backgroundColor: 'rgba(76,141,255,.12)', fill: true, borderWidth: 1.8 },
      { data: ds.map(d => d.atl), borderColor: '#ff5f56', borderWidth: 1.3, borderDash: [3, 2] },
      { data: ds.map(d => d.form), borderColor: '#8b7bff', borderWidth: 1.5, yAxisID: 'y1' }
    ]
  }, baseOpts({
    x: { ticks: { callback: (val, i) => tk[i] || '', autoSkip: false, maxRotation: 0, color: '#8a93a3', font: { size: 9 } } },
    y1: { position: 'right', grid: { display: false }, border: { display: false }, ticks: { color: '#8a93a3', font: { size: 9 }, maxTicksLimit: 4 } },
    tip: { title: it => dm(it[0].label) + '.', label: it => ['Fitness', 'Ermüdung', 'Form'][it.datasetIndex] + ': ' + fx(it.raw, 1) }
  }));

  const nw = n > 400 ? 78 : n > 150 ? 26 : 16;
  const wks = M.weeks.slice(-nw);
  const wtk = dateTicks(wks.map(w => w.k));
  chart($('cWeeks'), 'bar', {
    labels: wks.map(w => dm(w.k)),
    datasets: [{ data: wks.map(w => w.load), backgroundColor: wks.map((w, i) => i === wks.length - 1 ? 'rgba(76,141,255,.85)' : 'rgba(76,141,255,.42)'), borderColor: '#4c8dff', borderWidth: 1 }]
  }, baseOpts({ x: { ticks: { callback: (v2, i) => wtk[i] || '', autoSkip: false, maxRotation: 0, color: '#8a93a3', font: { size: 9 } } }, tip: { title: it => 'Woche ab ' + it[0].label + '.', label: it => 'Last ' + fx(it.raw, 0) } }));
}
const rampTxt = r => !Number.isFinite(r) ? '–' : r > 7 ? 'sehr steil' : r > 4 ? 'steil' : r > 1 ? 'Aufbau' : r > -1 ? 'Halten' : 'Abbau';
const rampCls = r => !Number.isFinite(r) ? '' : r > 7 ? 'dn' : r > 1 ? 'up' : '';
function zoneBar(z) {
  if (!z.tot) return '<div class="empty" style="padding:14px">Keine Zonendaten in diesem Zeitraum.</div>';
  return `<div class="zb">${z.z.map((s, i) => s > 0 ? `<i style="width:${(s / z.tot * 100).toFixed(2)}%;background:${z.cols[i]}" title="${esc(z.names[i])}"></i>` : '').join('')}</div>`;
}

/* ---------- Training ---------- */
function rTrain() {
  const v = $('v-train'), T = todayKey();
  const from = addDays(T, -spanDays() + 1);
  let acts = S.acts.filter(a => a.day >= from && !a.fenced);
  if (S.sport !== 'all') acts = acts.filter(a => a.sport === S.sport);
  const tr = acts.filter(isTrain);
  const byS = {};
  acts.forEach(a => { (byS[a.sport] = byS[a.sport] || []).push(a); });
  const z = zoneStats(spanDays());
  const wks = M.weeks.slice(-8);

  v.innerHTML = `
  <div class="seg" id="segRange">${RANGES.map(r => `<button type="button" data-r="${r.v}" aria-pressed="${r.v === S.range}">${r.n}</button>`).join('')}</div>
  <div class="seg" id="segSport">
    <button type="button" data-s="all" aria-pressed="${S.sport === 'all'}">Alle</button>
    ${Object.keys(SPORT).filter(k => k !== 'other' && S.acts.some(a => a.sport === k && !a.fenced)).map(k => `<button type="button" data-s="${k}" aria-pressed="${S.sport === k}">${SPORT[k].n}</button>`).join('')}
  </div>

  <div class="tiles t3">
    ${tile('tEinheiten', 'Einheiten', String(tr.length), '', fx(tr.length / (spanDays() / 7), 1) + ' pro Woche')}
    ${tile('tZeit', 'Zeit', hmShort(sum(acts.map(a => a.dur))), 'h', fx(sum(acts.map(a => a.dur)) / 3600 / (spanDays() / 7), 1) + ' h pro Woche')}
    ${tile('tDist', 'Distanz', fkm(sum(acts.map(a => a.dist))), 'km', fx(sum(acts.map(a => a.elev)), 0) + ' hm')}
  </div>

  <div class="sec"><h3>Wochen</h3><span>Zeit je Woche</span></div>
  <div class="card">${chBox(130, 'cTw')}</div>

  <div class="sec"><h3>Intensitätsverteilung</h3><span>${z.src === 'hr' ? 'Pulszonen' : 'Leistungszonen'}</span></div>
  <div class="card tap" data-m="zones">${zoneBar(z)}
    ${z.tot ? `<table class="ztab">${z.z.map((s, i) => s > 0 ? `<tr><td><span class="sw" style="background:${z.cols[i]}"></span></td><td>Z${i + 1} ${esc(z.names[i])}</td><td>${hmShort(s)} h · ${fx(s / z.tot * 100, 0)} %</td></tr>` : '').join('')}</table>` : ''}
  </div>

  <div class="sec"><h3>Nach Sportart</h3></div>
  <div class="card flat"><div class="lst">
    ${Object.keys(byS).sort((a, b) => sum(byS[b].map(x => x.dur)) - sum(byS[a].map(x => x.dur))).map(k => {
      const sp = SPORT[k], l = byS[k];
      return `<div class="li" style="cursor:default"><div class="ic" style="color:${sp.c}">${sp.e}</div>
      <div class="mn"><div class="t1">${sp.n}</div><div class="t2">${l.length} Einheiten · ${fkm(sum(l.map(a => a.dist)))} km</div></div>
      <div class="rt"><b>${hmShort(sum(l.map(a => a.dur)))}</b><span>Std.</span></div></div>`;
    }).join('') || '<div class="empty">Keine Einheiten im Zeitraum.</div>'}
  </div></div>

  <div class="sec"><h3>Logbuch</h3><span>${acts.length} Einträge</span></div>
  <div class="card flat"><div class="lst">${acts.slice(0, 60).map(actRow).join('') || '<div class="empty">Nichts gefunden.</div>'}</div></div>`;

  chart($('cTw'), 'bar', {
    labels: wks.map(w => dm(w.k)),
    datasets: [{ data: wks.map(w => w.dur / 3600), backgroundColor: 'rgba(46,204,155,.5)', borderColor: cssv('--rec'), borderWidth: 1 }]
  }, baseOpts({ y: { ticks: { callback: v2 => fx(v2, 0) + ' h', color: '#8a93a3', font: { size: 10 } } }, tip: { title: it => 'Woche ab ' + it[0].label + '.', label: it => fx(it.raw, 1) + ' h' } }));
}

/* ---------- Körper ---------- */
function rBody() {
  const v = $('v-body'), fa = M.fitAge, p = M.p;
  const hrvN = M.hrvRows.slice(-60), rhrN = M.rhrRows.slice(-60), slN = M.slRows.slice(-30);
  v.innerHTML = `
  <div class="card tap" data-m="fitage">
    <div class="sec" style="margin:0 0 10px"><h3>Fitness-Alter</h3><span>Normwerte HUNT3</span></div>
    ${Number.isFinite(fa.age) ? `
      <div class="big"><b>${fx(fa.age, 0)}</b><em>Jahre &nbsp;·&nbsp; echt ${fx(p.age, 0)}</em></div>
      <div style="margin-top:10px"><span class="pill ${fa.delta > 0 ? 'ok' : fa.delta < -2 ? 'bad' : ''}">${ageDelta(fa.delta)}</span></div>
      <p class="fine" style="margin-top:10px">Geschätzte VO2max ${fx(fa.v, 1)} ml/kg/min. Schnitt für ${fx(p.age, 0)} Jahre: ${fx(fa.norm, 1)}. Das entspricht etwa dem ${fx(fa.pct, 0)}. Perzentil.</p>`
      : `<p class="fine">Dafür fehlt noch ${esc((fa.need || []).join(' und ') || 'eine VO2max-Schätzung')}. Trag das über das Zahnrad oben rechts ein — die Taille brauchst du dafür nicht.</p>`}
  </div>

  <div class="tiles">
    ${tile('vo2', 'VO2max', fx(M.vo2.best, 1), 'ml/kg/min', M.vo2.list.length + ' Schätzverfahren')}
    ${tile('weight', 'Gewicht', fx(p.weight, 1), 'kg', Number.isFinite(p.height) ? 'BMI ' + fx(p.weight / ((p.height / 100) ** 2), 1) : '—')}
  </div>

  <div class="sec"><h3>HRV</h3><span>60 Tage · lnRMSSD-Basislinie</span></div>
  <div class="card tap" data-m="hrv">${chBox(150, 'cHrv')}
    <div class="lg"><span><i style="background:${cssv('--hrv')}"></i>Tageswert</span><span><i style="background:#fff"></i>7-Tage-Schnitt</span><span><i style="background:rgba(242,193,78,.25)"></i>Normalbereich</span></div></div>

  <div class="sec"><h3>Ruhepuls</h3><span>60 Tage</span></div>
  <div class="card tap" data-m="rhr">${chBox(130, 'cRhr')}</div>

  <div class="sec"><h3>Schlaf</h3><span>30 Tage</span></div>
  <div class="card tap" data-m="sleep">${chBox(130, 'cSleep')}</div>

  ${M.ef.rows.length > 3 ? `<div class="sec"><h3>Aerobe Effizienz</h3><span>Leistung bzw. Tempo je Herzschlag</span></div>
  <div class="card tap" data-m="ef">${chBox(120, 'cEf')}
  <p class="fine" style="margin-top:8px">${esc(efTxt())}</p></div>` : ''}`;

  if (hrvN.length > 1) {
    const lab = hrvN.map(r => r.k);
    const b = Math.exp(M.hrv.base), up = Math.exp(M.hrv.base + M.hrv.swc), lo = Math.exp(M.hrv.base - M.hrv.swc);
    const roll = hrvN.map((r, i) => { const w = hrvN.slice(Math.max(0, i - 6), i + 1).map(x => Math.log(x.v)); return Math.exp(mean(w)); });
    chart($('cHrv'), 'line', {
      labels: lab,
      datasets: [
        { data: lab.map(() => lo), borderWidth: 0, pointRadius: 0, fill: false },
        { data: lab.map(() => up), borderWidth: 0, pointRadius: 0, backgroundColor: 'rgba(242,193,78,.14)', fill: '-1' },
        { data: lab.map(() => b), borderColor: 'rgba(242,193,78,.5)', borderWidth: 1, borderDash: [4, 3], pointRadius: 0 },
        { data: hrvN.map(r => r.v), borderColor: cssv('--hrv'), borderWidth: 1.4, pointRadius: 2, pointBackgroundColor: cssv('--hrv') },
        { data: roll, borderColor: '#ffffff', borderWidth: 1.6, pointRadius: 0 }
      ]
    }, baseOpts({ x: { ticks: { callback: (x, i) => i % 7 === 0 ? dm(lab[i]) : '', autoSkip: false, color: '#8a93a3', font: { size: 9 } } }, tip: { title: it => dm(it[0].label) + '.', label: it => it.datasetIndex === 3 ? 'HRV ' + fx(it.raw, 0) + ' ms' : it.datasetIndex === 4 ? '7-Tage ' + fx(it.raw, 0) : null } }));
  }
  if (rhrN.length > 1) {
    const lab = rhrN.map(r => r.k);
    chart($('cRhr'), 'line', {
      labels: lab,
      datasets: [
        { data: lab.map(() => M.rhr.base), borderColor: 'rgba(255,143,163,.5)', borderWidth: 1, borderDash: [4, 3], pointRadius: 0 },
        { data: rhrN.map(r => r.v), borderColor: '#ff8fa3', borderWidth: 1.4, pointRadius: 2, pointBackgroundColor: '#ff8fa3' }
      ]
    }, baseOpts({ x: { ticks: { callback: (x, i) => i % 7 === 0 ? dm(lab[i]) : '', autoSkip: false, color: '#8a93a3', font: { size: 9 } } }, tip: { title: it => dm(it[0].label) + '.', label: it => it.datasetIndex === 1 ? fx(it.raw, 0) + ' bpm' : null } }));
  }
  if (slN.length > 1) {
    const lab = slN.map(r => r.k);
    chart($('cSleep'), 'bar', {
      labels: lab,
      datasets: [{ data: slN.map(r => r.m / 60), backgroundColor: slN.map(r => r.m >= M.sleep.need ? 'rgba(139,123,255,.7)' : 'rgba(139,123,255,.33)'), borderColor: cssv('--sleep'), borderWidth: 1 }]
    }, baseOpts({ x: { ticks: { callback: (x, i) => i % 5 === 0 ? dm(lab[i]) : '', autoSkip: false, color: '#8a93a3', font: { size: 9 } } }, y: { ticks: { callback: v2 => fx(v2, 0) + ' h', color: '#8a93a3', font: { size: 10 } } }, tip: { title: it => dm(it[0].label) + '.', label: it => hmShort(it.raw * 3600) + ' h' } }));
  }
  if (M.ef.rows.length > 3) {
    const r = M.ef.rows;
    chart($('cEf'), 'line', {
      labels: r.map(x => x.k),
      datasets: [{ data: r.map(x => x.v), borderColor: '#35c8e8', borderWidth: 1.4, pointRadius: 2, pointBackgroundColor: '#35c8e8' }]
    }, baseOpts({ x: { ticks: { callback: (x, i) => i % 8 === 0 ? dm(r[i].k) : '', autoSkip: false, color: '#8a93a3', font: { size: 9 } } }, tip: { title: it => dm(it[0].label) + '.', label: it => 'EF ' + fx(it.raw, 2) } }));
  }
}
function efTxt() {
  const e = M.ef;
  if (!Number.isFinite(e.slope)) return '';
  const d = e.lastv - e.first, pct = e.first ? d / e.first * 100 : NaN;
  return d > 0
    ? `Die Effizienz ist über die letzten Einheiten um ${fx(pct, 1)} % gestiegen. Du leistest bei gleichem Puls mehr — das ist der klassische Grundlagen-Effekt.`
    : `Die Effizienz liegt ${fx(-pct, 1)} % unter dem Beginn des Zeitraums. Das passiert bei viel Intensität, Hitze oder Müdigkeit. Mehr ruhige Grundlage dreht das meist wieder.`;
}

/* ---------- Level ---------- */
function rLevel() {
  const v = $('v-level'), g = M.game;
  const last28 = M.days.slice(-28);
  v.innerHTML = `
  <div class="card">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
      <div><div class="tl" style="font-size:9.5px;letter-spacing:.12em;text-transform:uppercase;color:var(--mut)">Level</div>
        <div style="font-size:40px;font-weight:700;letter-spacing:-.03em;line-height:1">${g.lvl}</div></div>
      <div style="text-align:right"><div class="tl" style="font-size:9.5px;letter-spacing:.12em;text-transform:uppercase;color:var(--mut)">Punkte</div>
        <div style="font-size:19px;font-weight:650">${g.xp.toLocaleString('de-DE')}</div></div>
    </div>
    <div class="bar" style="margin-top:12px"><i style="width:${(g.pct * 100).toFixed(1)}%;background:var(--xp)"></i></div>
    <p class="fine" style="margin-top:7px">Noch ${(g.nxt - g.xp).toLocaleString('de-DE')} Punkte bis Level ${g.lvl + 1}. Punkte sammelst du über Trainingslast und aktive Tage.</p>
  </div>

  <div class="card tap" data-m="streak">
    <div class="sec" style="margin:0 0 4px"><h3>Serie</h3><span>Bestwert ${g.best} Tage</span></div>
    <div class="big"><b>${g.streak}</b><em>aktive Tage am Stück</em></div>
    <div class="streak">${last28.map(d => { const a = activeDay(d); return `<i class="${a === 2 ? 'on' : a === 1 ? 'sm' : ''}" title="${d.k}"></i>`; }).join('')}</div>
    <div class="streak-l">${last28.map((d, i) => `<i>${i % 7 === 0 ? wdOf(d.k) : ''}</i>`).join('')}</div>
  </div>

  <div class="sec"><h3>Diese Woche</h3><span>ab ${dm(monday(todayKey()))}.</span></div>
  <div class="rings">
    ${g.rings.map(r => ringBox({ pct: r.v / r.t, c: r.c, v: fx(r.v, 0), u: 'von ' + fx(r.t, 0), l: r.n, s: r.v >= r.t ? 'geschafft' : fx(r.t - r.v, 0) + ' fehlen' })).join('')}
  </div>

  <div class="sec"><h3>Abzeichen</h3><span>${g.badges.filter(b => b.on).length} von ${g.badges.length}</span></div>
  <div class="badges">${g.badges.map(b => `<div class="bd ${b.on ? '' : 'off'}"><div class="e">${b.e}</div><div class="n">${esc(b.n)}</div><div class="d">${esc(b.d)}</div></div>`).join('')}</div>`;
}

/* ============================ Detailansichten ============================ */
function blk(t, h) { return `<div class="blk"><h4>${esc(t)}</h4>${h}</div>`; }
function kvs(rows) { return rows.map(r => `<div class="kv"><span>${esc(r[0])}</span><b>${r[1]}</b></div>`).join(''); }
function bigv(v, u, pill) { return `<div><div class="big"><b>${v}</b><em>${esc(u || '')}</em></div>${pill ? `<div style="margin-top:9px"><span class="pill ${pill.c}">${esc(pill.t)}</span></div>` : ''}</div>`; }

const SHEETS = {
  recovery() {
    const R = M.rec, v = verdict(R.score);
    const rows = R.detail.map(d => [d.n, d.v + ' · ' + d.b + (Number.isFinite(d.z) ? (d.z >= 0 ? ' · über dem Schnitt' : ' · unter dem Schnitt') : '')]);
    const driver = R.detail.slice().filter(d => Number.isFinite(d.sc)).sort((x, y) => x.sc - y.sc)[0];
    return {
      title: 'Erholung',
      body: bigv(fx(R.score, 0), '% von 100', v)
        + blk('Woraus sie entsteht', kvs(rows.length ? rows : [['Keine Messwerte von heute Nacht', '–']]))
        + blk('Was das heißt', `<p>Jeder Wert wird mit deiner eigenen Basislinie der letzten 60 Tage verglichen, nicht mit einem Normwert. Die HRV wiegt am schwersten, weil sie am schnellsten auf Restmüdigkeit reagiert; Ruhepuls und Schlaf bestätigen das Bild.</p>
          ${driver ? `<p>Heute zieht <b>${esc(driver.n)}</b> den Wert am stärksten nach unten.</p>` : ''}
          ${R.pen > 0 ? `<p>Die Last von gestern kostet zusätzlich ${fx(R.pen, 0)} Punkte.</p>` : ''}
          <p>Einzelne Tage schwanken immer. Aussagekräftig wird es, wenn mehrere Tage in dieselbe Richtung zeigen.</p>`)
        + blk('Was du tun kannst', `<p>${esc(adviceToday(R, M.strain, M.target))}</p>`)
        + blk('Verlässlichkeit', `<p class="fine">Basislinie aus ${R.nBase || 0} Tagen (${esc(R.conf)}). Die App sieht nur Training und Nacht — Arbeit, Essen und Stress im Alltag fehlen. Nimm den Wert als Hinweis, nicht als Urteil.</p>`)
    };
  },
  strain() {
    const s2 = M.strain, b2 = strainBand(s2), d = M.days[M.days.length - 1];
    const ds = M.days.slice(-30);
    const avg = mean(M.days.slice(-28).map(x => strainOf(x.load, M.ctl)));
    return {
      title: 'Tagesbelastung',
      body: bigv(fx(s2, 1), 'von 21', b2)
        + `<div class="card" style="padding:10px">${chBox(130, 'shStrain')}</div>`
        + blk('Heute zusammengekommen', kvs([['Trainingslast heute', fx(d.load, 0)], ['Einheiten', String(d.acts.filter(a => !a.fenced).length)], ['Schnitt der letzten 4 Wochen', fx(avg, 1)], ['Höchstwert 90 Tage', fx(Math.max(...M.days.slice(-90).map(x => strainOf(x.load, M.ctl))), 1)]]))
        + blk('Die Skala', `<p>Leicht 0–9 · Moderat 10–13 · Hoch 14–17 · Anschlag 18–21. Sie steigt nicht gleichmäßig: von 16 auf 17 steckt deutlich mehr Arbeit als von 4 auf 5.</p>
          <p>Gemessen wird an <b>deiner</b> Fitness. Dieselbe Ausfahrt gibt bei höherer Fitness weniger Punkte, weil sie dich weniger kostet.</p>`)
    };
  },
  target() {
    const t = M.target, R = M.rec;
    return {
      title: 'Tagesziel',
      body: bigv(fx(t.mid, 1), 'Zielbelastung', strainBand(t.mid))
        + blk('Spanne', kvs([['Untergrenze', fx(t.lo, 1)], ['Zielwert', fx(t.mid, 1)], ['Obergrenze', fx(t.hi, 1)], ['Heute erreicht', fx(M.strain, 1)], ['Entspricht Trainingslast', fx(t.load, 0)]]))
        + blk('Woher das Ziel kommt', `<p>Je besser du erholt bist, desto mehr Last verträgt der Tag. Bei voller Erholung liegt das Ziel deutlich über deiner Grundfitness, bei schlechter Erholung klar darunter.</p>`)
        + blk('Was du tun kannst', `<p>${esc(adviceToday(R, M.strain, t))}</p>`)
    };
  },
  energy() {
    return {
      title: 'Energie',
      body: bigv(fx(M.energy, 0), '%', { t: energyTxt(M.energy), c: M.energy >= 45 ? 'ok' : M.energy >= 25 ? 'warn' : 'bad' })
        + blk('Woraus sie entsteht', kvs([['Erholung heute Morgen', fx(M.rec.score, 0) + ' %'], ['Trainingslast heute', fx(M.days[M.days.length - 1].load, 0)], ['Tageszeit', new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })]]))
        + blk('Was das heißt', `<p>Die Anzeige startet morgens mit deiner Erholung und zieht über den Tag ab, was Training und Wachzeit kosten. Sie ist eine Schätzung, kein Messwert.</p>`)
    };
  },
  sleep() {
    const sl = M.rec.sl, ss = M.rec.ss;
    const last14 = M.slRows.slice(-14);
    const debt = sum(last14.slice(-7).map(r => M.sleep.need - r.m)) / 60;
    const kurz = last14.slice(-7).filter(r => r.m < M.sleep.need - 45).length;
    return {
      title: 'Schlaf',
      body: bigv(Number.isFinite(sl) ? hmShort(sl * 60) : '–', 'Stunden letzte Nacht', Number.isFinite(ss) ? { t: 'Score ' + fx(ss, 0), c: ss >= 80 ? 'ok' : ss >= 60 ? 'warn' : 'bad' } : null)
        + blk('Zahlen', kvs([
          ['Dein Bedarf', hmShort(M.sleep.need * 60) + ' h'],
          ['Schnitt 30 Tage', Number.isFinite(M.sleep.base) ? hmShort(M.sleep.base * 60) + ' h' : '–'],
          ['Kurze Nächte in 7 Tagen', String(kurz)],
          ['Schlafschuld 7 Tage', (debt > 0 ? '−' : '+') + fx(Math.abs(debt), 1) + ' h']
        ]))
        + blk('Was das heißt', `<p>Schlafschuld ist, was dir in sieben Nächten auf deinen Bedarf gefehlt hat. ${debt > 5 ? 'Über fünf Stunden Defizit drücken messbar auf HRV und Leistung.' : 'Dein Defizit ist im grünen Bereich.'}</p>
          <p>Im Schichtdienst sind einzelne kurze Nächte normal. Entscheidend ist der Schnitt über die Woche.</p>
          <p class="fine">Den Bedarf kannst du über das Zahnrad oben rechts anpassen.</p>`)
    };
  },
  hrv() {
    const h = M.hrv, last = h.last;
    const d = last && Number.isFinite(h.base) ? Math.log(last.v) - h.base : NaN;
    const st = !Number.isFinite(d) || !Number.isFinite(h.swc) ? { t: '–', c: '' }
      : d < -2 * h.swc ? { t: 'Deutlich unterdrückt', c: 'bad' } : d < -h.swc ? { t: 'Unter dem Normalbereich', c: 'warn' }
        : d > h.swc ? { t: 'Über dem Normalbereich', c: 'ok' } : { t: 'Im Normalbereich', c: 'ok' };
    const trend = Number.isFinite(h.r7) && Number.isFinite(h.base) ? Math.exp(h.r7) - Math.exp(h.base) : NaN;
    return {
      title: 'Herzratenvariabilität',
      body: bigv(last ? fx(last.v, 0) : '–', 'ms (rMSSD)', st)
        + blk('Deine Basislinie', kvs([
          ['Mittel 60 Tage', Number.isFinite(h.base) ? fx(Math.exp(h.base), 0) + ' ms' : '–'],
          ['7-Tage-Schnitt', Number.isFinite(h.r7) ? fx(Math.exp(h.r7), 0) + ' ms' + (Number.isFinite(trend) ? ' (' + (trend >= 0 ? '+' : '−') + fx(Math.abs(trend), 1) + ')' : '') : '–'],
          ['Normalbereich', Number.isFinite(h.swc) ? fx(Math.exp(h.base - h.swc), 0) + ' – ' + fx(Math.exp(h.base + h.swc), 0) + ' ms' : '–'],
          ['Nächte in der Basislinie', String(h.n)]
        ]))
        + blk('Was das heißt', `<p>Eine hohe HRV steht für ein erholtes Nervensystem. Sie fällt bei harter Belastung, zu wenig Schlaf, Alkohol, Krankheit, Stress und nach Nachtdiensten.</p>
          <p>Einzelne Tage außerhalb des Normalbereichs sind unauffällig. Ein echtes Signal ist erst, wenn der 7-Tage-Schnitt aus dem Bereich rutscht.</p>
          <p>Vergleich dich nie mit anderen. Nur dein eigener Verlauf zählt.</p>`)
    };
  },
  rhr() {
    const r = M.rhr, last = r.last;
    const d = last && Number.isFinite(r.base) ? last.v - r.base : NaN;
    return {
      title: 'Ruhepuls',
      body: bigv(last ? fx(last.v, 0) : '–', 'bpm', !Number.isFinite(d) ? null : d > 5 ? { t: 'deutlich erhöht', c: 'bad' } : d > 2 ? { t: 'leicht erhöht', c: 'warn' } : d < -2 ? { t: 'niedrig, gutes Zeichen', c: 'ok' } : { t: 'normal', c: 'ok' })
        + blk('Zahlen', kvs([['Mittel 60 Tage', fx(r.base, 1) + ' bpm'], ['7-Tage-Schnitt', fx(r.r7, 1) + ' bpm'], ['Tiefster Wert', fx(Math.min(...M.rhrRows.map(x => x.v)), 0) + ' bpm'], ['Tage mit Messung', String(r.n)]]))
        + blk('Was das heißt', `<p>Mehr als etwa 5 Schläge über dem Schnitt, und das über mehrere Tage, ist ein brauchbarer Hinweis auf einen beginnenden Infekt, zu wenig Schlaf oder Überlastung.</p>
          <p>Ein über Monate sinkender Ruhepuls bei gleichem Training ist dagegen ein gutes Zeichen für wachsende Grundlagenausdauer.</p>`)
    };
  },
  form() {
    const f = M.form, st = formState(f);
    return {
      title: 'Form',
      body: bigv(fx(f, 0), 'Punkte', st)
        + blk('Zahlen', kvs([['Fitness (42 Tage)', fx(M.ctl, 1)], ['Ermüdung (7 Tage)', fx(M.atl, 1)], ['Form', fx(f, 1)]]))
        + blk('Wie sich das liest', kvs([['über +20', 'sehr frisch, Form bröckelt'], ['+5 bis +20', 'frisch, gut für Wettkampf'], ['−10 bis +5', 'ausgeglichen'], ['−25 bis −10', 'produktiver Aufbau'], ['unter −25', 'Überlastung droht']]))
        + blk('Was das heißt', `<p>Form ist kein Gefühl, sondern der Abstand zwischen langfristiger und kurzfristiger Belastung. Im Aufbau soll sie negativ sein; vor einem Wettkampf bringt weniger Last sie ins Plus.</p>`)
    };
  },
  ctl() {
    return {
      title: 'Fitness', body: bigv(fx(M.ctl, 0), 'Punkte', null)
        + blk('Zahlen', kvs([['Vor 7 Tagen', fx(M.days[M.days.length - 8].ctl, 1)], ['Vor 28 Tagen', fx(M.days[M.days.length - 29].ctl, 1)], ['Höchstwert im Zeitraum', fx(Math.max(...M.days.map(d => d.ctl).filter(Number.isFinite)), 1)], ['Rampe', (M.ramp >= 0 ? '+' : '−') + fx(Math.abs(M.ramp), 1) + ' pro Woche']]))
        + blk('Was das heißt', `<p>Die Fitness ist das Gedächtnis deines Trainings: ein gewichteter Schnitt über sechs Wochen. Sie steigt langsam und fällt langsam. Zwei Wochen Pause kosten ungefähr ein Viertel.</p>`)
    };
  },
  atl() {
    return {
      title: 'Ermüdung', body: bigv(fx(M.atl, 0), 'Punkte', null)
        + blk('Zahlen', kvs([['Vor 7 Tagen', fx(M.days[M.days.length - 8].atl, 1)], ['Fitness', fx(M.ctl, 1)]]))
        + blk('Was das heißt', `<p>Die Ermüdung ist ein Schnitt über eine Woche und reagiert schnell. Nach zwei harten Tagen schießt sie hoch, nach drei ruhigen Tagen ist sie wieder unten.</p>`)
    };
  },
  acwr() {
    const r = M.acwr, st = acwrState(r);
    return {
      title: 'Belastungsverhältnis', body: bigv(fx(r, 2), 'akut zu chronisch', st)
        + blk('Bewertung', kvs([['unter 0,80', 'zu wenig Reiz'], ['0,80 – 1,30', 'optimal, geringstes Risiko'], ['1,30 – 1,50', 'erhöht'], ['über 1,50', 'Überlastung, höchstes Risiko']]))
        + blk('Was das heißt', `<p>Das Verhältnis vergleicht die Last der letzten Tage mit der, an die dein Körper gewöhnt ist. Zu schnelle Sprünge nach oben sind der häufigste Grund für Überlastungsbeschwerden.</p>`)
    };
  },
  ramp() {
    return {
      title: 'Rampe', body: bigv((M.ramp >= 0 ? '+' : '−') + fx(Math.abs(M.ramp), 1), 'Fitness pro Woche', { t: rampTxt(M.ramp), c: M.ramp > 7 ? 'bad' : M.ramp > 1 ? 'ok' : '' })
        + blk('Zahlen', kvs([['Letzte 7 Tage', (M.ramp >= 0 ? '+' : '−') + fx(Math.abs(M.ramp), 1)], ['Schnitt über 4 Wochen', (M.ramp28 >= 0 ? '+' : '−') + fx(Math.abs(M.ramp28), 1)]]))
        + blk('Was das heißt', `<p>Bis etwa 5 bis 7 Punkte Aufbau pro Woche gelten als verträglich. Mehr über mehrere Wochen erhöht das Risiko für Überlastung deutlich.</p>`)
    };
  },
  mono() {
    return {
      title: 'Monotonie', body: bigv(fx(M.mono, 2), '', { t: M.mono > 2 ? 'zu gleichförmig' : 'gut verteilt', c: M.mono > 2 ? 'warn' : 'ok' })
        + blk('Zahlen', kvs([['Last diese Woche', fx(M.weekLoad, 0)], ['Trainingsfreie Tage (7 T)', String(M.days.slice(-7).filter(d => d.load === 0).length)]]))
        + blk('Was das heißt', `<p>Wer jeden Tag gleich viel trainiert, setzt keine Reize und erholt sich nie ganz. Werte über 2,0 bei hoher Last gelten als Risiko. Harte und wirklich leichte Tage im Wechsel senken die Monotonie.</p>`)
    };
  },
  zones() {
    const z = M.zones;
    if (!z.tot) return { title: 'Intensitätsverteilung', body: '<p class="fine">Für diesen Zeitraum gibt es keine Zonendaten.</p>' };
    const easyP = z.easy / z.tot * 100;
    return {
      title: 'Intensitätsverteilung',
      body: bigv(fx(easyP, 0), '% leicht', { t: easyP >= 75 ? 'polarisiert, gut' : easyP >= 60 ? 'brauchbar' : 'zu viel Mitte', c: easyP >= 75 ? 'ok' : easyP >= 60 ? 'warn' : 'bad' })
        + `<div>${zoneBar(z)}</div>`
        + blk('Verteilung', kvs(z.z.map((s3, i) => s3 > 0 ? ['Z' + (i + 1) + ' ' + z.names[i], hmShort(s3) + ' h · ' + fx(s3 / z.tot * 100, 0) + ' %'] : null).filter(Boolean)))
        + blk('Was das heißt', `<p>Die 80/20-Regel: rund 80 % der Zeit locker in Zone 1 bis 2, der Rest wirklich hart. Viel Zeit in der Mitte kostet Erholung, ohne einen starken Reiz zu setzen.</p>
          <p>Bei dir sind es ${fx(easyP, 0)} % leicht, ${fx(z.mid / z.tot * 100, 0)} % Mitte und ${fx(z.hard / z.tot * 100, 0)} % hart über ${z.nDays} Tage.</p>`)
    };
  },
  vo2() {
    const v = M.vo2;
    return {
      title: 'VO2max', body: bigv(fx(v.best, 1), 'ml/kg/min', null)
        + blk('Die einzelnen Verfahren', kvs(v.list.map(o => [o.n, fx(o.v, 1)])))
        + blk('Wie genau ist das?', `<p>Die Verfahren weichen um bis zu ${fx(v.spread, 1)} ml/kg/min voneinander ab. Das ist normal: keines misst Sauerstoff, alle schätzen aus Hilfsgrößen wie Leistung, Ruhepuls und Körperbau.</p>
          <p>Angezeigt wird der mittlere Wert. Aussagekräftig ist vor allem die Richtung über Monate, nicht die einzelne Zahl.</p>`)
    };
  },
  fitage() {
    const f = M.fitAge, p = M.p;
    if (!Number.isFinite(f.age)) return { title: 'Fitness-Alter', body: `<p>Dafür fehlt noch ${esc((f.need || []).join(' und ') || 'eine VO2max-Schätzung')}. Du kannst das über das Zahnrad oben rechts eintragen. Eine Taillenmessung ist nicht nötig.</p>` };
    return {
      title: 'Fitness-Alter',
      body: bigv(fx(f.age, 0), 'Jahre · echt ' + fx(p.age, 0), { t: ageDelta(f.delta), c: f.delta > 0 ? 'ok' : f.delta < -2 ? 'bad' : '' })
        + blk('Zahlen', kvs([['Geschätzte VO2max', fx(f.v, 1) + ' ml/kg/min'], ['Schnitt für dein Alter', fx(f.norm, 1) + ' ml/kg/min'], ['Du liegst bei', fx(f.pct, 0) + '. Perzentil'], ['Verglichen mit', 'gesunden Männern derselben Altersgruppe']]))
        + blk('Was das heißt', `<p>Das Fitness-Alter ist das Alter, in dem deine geschätzte Ausdauerleistung dem Durchschnitt entspricht. Es sagt nichts über Krankheiten oder Lebenserwartung.</p>
          <p>Am stärksten wirken Ruhepuls, Körpergewicht und Trainingsumfang — alle drei kannst du beeinflussen.</p>`)
    };
  },
  weight() {
    const p = M.p, w = Object.keys(S.w).sort().map(k => ({ k, v: S.w[k].kg })).filter(x => x.v > 20);
    return {
      title: 'Gewicht', body: bigv(fx(p.weight, 1), 'kg', null)
        + blk('Zahlen', kvs([['BMI', Number.isFinite(M.bmi) ? fx(M.bmi, 1) : '–'], ['Messwerte in Intervals', String(w.length)], ['Quelle', num(S.cfg.weight) ? 'selbst eingetragen' : w.length ? 'Intervals.icu' : 'Profil']]))
        + blk('Hinweis', `<p class="fine">Das Gewicht geht in die VO2max-Schätzung und damit ins Fitness-Alter ein. Trag es über das Zahnrad ein, wenn deine Waage nicht mit Intervals verbunden ist.</p>`)
    };
  },
  streak() {
    const g = M.game;
    return {
      title: 'Serie', body: bigv(String(g.streak), 'aktive Tage am Stück', { t: 'Bestwert ' + g.best, c: 'ok' })
        + blk('Was als aktiver Tag zählt', kvs([['Trainingseinheit', 'ab 7 Minuten, ohne Spaziergänge'], ['oder Schritte', 'ab 7.500'], ['Voller Balken', 'Trainingstag'], ['Heller Balken', 'nur Schritte']]))
        + blk('Punkte und Level', kvs([['Punkte gesamt', g.xp.toLocaleString('de-DE')], ['Aktuelles Level', String(g.lvl)], ['Nächstes Level bei', g.nxt.toLocaleString('de-DE')]]))
    };
  },
  ef() {
    return {
      title: 'Aerobe Effizienz', body: bigv(fx(M.ef.lastv, 2), 'Effizienzfaktor', null)
        + blk('Zahlen', kvs([['Zeitraumbeginn', fx(M.ef.first, 2)], ['Zuletzt', fx(M.ef.lastv, 2)], ['Einheiten mit Wert', String(M.ef.rows.length)]]))
        + blk('Was das heißt', `<p>${esc(efTxt())}</p>
          <p class="fine">Der Wert setzt Leistung beziehungsweise Tempo ins Verhältnis zum Puls. Vergleichbar ist er nur innerhalb derselben Sportart und bei ähnlichen Bedingungen. Hitze, Wind und Müdigkeit drücken ihn.</p>`)
    };
  },
  status() {
    const st = M.status;
    return {
      title: 'Trainingsstand', body: bigv(fx(st.score, 0), 'von 100', st.band)
        + blk('Die vier Teilwerte', kvs(st.parts.map(p => [p.n + ' · ' + p.hint, fx(p.v, 0)])))
        + blk('Was das heißt', `<p>${esc(st.text)}</p>`)
        + blk('Wie es gemeint ist', `<p class="fine">Der Wert fasst zusammen, wie solide dein Training gerade aufgestellt ist: Grundlage, Aufbau, Regelmäßigkeit und das Verhältnis von Belastung zu Erholung. Er bewertet nicht, wie schnell du bist.</p>`)
    };
  }
};
['tEinheiten', 'tZeit', 'tDist'].forEach(k => SHEETS[k] = () => ({
  title: 'Umfang', body: bigv(String(S.acts.filter(a => a.day >= addDays(todayKey(), -spanDays() + 1) && isTrain(a)).length), 'Einheiten im Zeitraum', null)
    + blk('Hinweis', `<p class="fine">Spaziergänge und Einheiten unter 7 Minuten zählen hier nicht als Training, erscheinen aber im Logbuch.</p>`)
}));

function openSheet(key) {
  const f = SHEETS[key]; if (!f) return;
  const r = f();
  $('shTitle').textContent = r.title;
  $('shBody').innerHTML = r.body;
  $('sheet').hidden = false;
  if (key === 'strain') {
    const ds = M.days.slice(-30);
    chart($('shStrain'), 'bar', {
      labels: ds.map(d => d.k),
      datasets: [{ data: ds.map(d => strainOf(d.load, M.ctl)), backgroundColor: ds.map((d, i) => i === ds.length - 1 ? cssv('--strain') : 'rgba(76,141,255,.42)'), borderWidth: 0 }]
    }, baseOpts({ x: { ticks: { callback: (x, i) => i % 7 === 0 ? dm(ds[i].k) : '', autoSkip: false, color: '#8a93a3', font: { size: 9 } } }, y: { min: 0, max: 21, ticks: { stepSize: 7, color: '#8a93a3', font: { size: 10 } } }, tip: { title: it => dm(it[0].label) + '.', label: it => 'Belastung ' + fx(it.raw, 1) } }));
  }
}
function openAct(id) {
  const a = S.acts.find(x => x.id === id); if (!a) return;
  const sp = SPORT[a.sport];
  const rows = [['Datum', wdOf(a.day) + ', ' + dm(a.day) + '. ' + a.t + ' Uhr'], ['Dauer', hm(a.dur)]];
  if (a.dist > 0) rows.push(['Distanz', fkm(a.dist) + ' km']);
  if (a.elev > 0) rows.push(['Höhenmeter', fx(a.elev, 0) + ' m']);
  if (a.sport === 'run' && a.dist > 300) rows.push(['Pace', pace(a.dur / (a.dist / 1000)) + ' /km']);
  if (a.sport === 'ride' && a.spd > 0) rows.push(['Schnitt', fx(a.spd * 3.6, 1) + ' km/h']);
  if (a.hr > 0) rows.push(['Puls Ø / max', fx(a.hr, 0) + ' / ' + (a.hrMax > 0 ? fx(a.hrMax, 0) : '–') + ' bpm']);
  if (a.pw > 0) rows.push(['Leistung Ø', fx(a.pw, 0) + ' W' + (a.np > 0 ? ' · NP ' + fx(a.np, 0) + ' W' : '')]);
  if (Number.isFinite(a.load)) rows.push(['Trainingslast', fx(a.load, 0)]);
  if (Number.isFinite(a.inten)) rows.push(['Intensität', fx(a.inten * 100, 0) + ' %']);
  if (Number.isFinite(a.ef)) rows.push(['Effizienzfaktor', fx(a.ef, 2)]);
  if (Number.isFinite(a.dec)) rows.push(['Entkopplung', fx(a.dec, 1) + ' %']);
  if (Number.isFinite(a.hrr)) rows.push(['Erholungspuls', fx(a.hrr, 0) + ' bpm']);
  if (a.kcal > 0) rows.push(['Kalorien', fx(a.kcal, 0) + ' kcal']);
  if (a.cad > 0) rows.push(['Trittfrequenz / Kadenz', fx(a.cad, 0)]);
  const z = a.hrz || a.pz;
  const zt = z ? sum(z) : 0;
  const cols = ['#3c4654', '#2ecc9b', '#9bd14a', '#f2c14e', '#ff9a3c', '#ff5f56', '#d14aff'];
  $('shTitle').textContent = a.name || sp.n;
  $('shBody').innerHTML = bigv(fx(a.dur / 60, 0), 'Minuten · ' + sp.n, Number.isFinite(a.load) ? { t: 'Last ' + fx(a.load, 0), c: '' } : null)
    + (zt > 0 ? blk('Zeit in Zonen', `<div class="zb">${z.map((s, i) => s > 0 ? `<i style="width:${(s / zt * 100).toFixed(2)}%;background:${cols[i]}"></i>` : '').join('')}</div>`) : '')
    + blk('Werte', kvs(rows))
    + (Number.isFinite(a.dec) ? blk('Entkopplung', `<p>${a.dec < 5 ? 'Unter 5 % heißt: Puls und Leistung sind über die Einheit stabil geblieben. Gute aerobe Haltbarkeit.' : 'Über 5 % heißt: In der zweiten Hälfte stieg der Puls bei gleicher Leistung. Das spricht für fehlende Grundlage, Hitze oder zu wenig Verpflegung.'}</p>`) : '')
    + blk('Quelle', `<p class="fine">${esc(a.src || 'Intervals.icu')}${a.trn ? ' · drinnen' : ''}</p>`);
  $('sheet').hidden = false;
}

/* ============================ Bedienung ============================ */
function go(v) { S.view = v; store.set('view', v); $('scroll').scrollTop = 0; paint(); }
function closeSheet() { $('sheet').hidden = true; $('shBody').innerHTML = ''; }

document.addEventListener('click', e => {
  const t = e.target;
  const nav = t.closest && t.closest('#nav button'); if (nav) return go(nav.dataset.v);
  if (t.closest && t.closest('[data-close]')) return closeSheet();
  if (t.closest && t.closest('#shClose')) return closeSheet();
  const x = t.closest && t.closest('[data-x]');
  if (x) return dismiss(x.dataset.x, x.dataset.hard === '1');
  const act = t.closest && t.closest('[data-act]');
  if (act) { const a = act.dataset.act; if (a === 'cfg') return openCfg(); return openAct(a); }
  const m = t.closest && t.closest('[data-m]'); if (m) return openSheet(m.dataset.m);
  const r = t.closest && t.closest('#segRange button');
  if (r) { S.range = +r.dataset.r; store.set('range', S.range); compute(); paint(); return; }
  const sp = t.closest && t.closest('#segSport button');
  if (sp) { S.sport = sp.dataset.s; store.set('sport', S.sport); paint(); return; }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('sheet').hidden) closeSheet(); });
$('btnRefresh').onclick = () => { if (!S.busy) loadAll(false); };
$('btnCfg').onclick = openCfg;

function openCfg() {
  const c = S.cfg;
  $('cKey').value = '';
  $('cKey').placeholder = S.key ? 'gespeichert — leer lassen zum Behalten' : 'API-Schlüssel einfügen';
  $('cBirth').value = c.birth || ''; $('cWaist').value = c.waist || '';
  $('cWeight').value = c.weight || ''; $('cHeight').value = c.height || '';
  $('cSleep').value = c.sleepNeed ? +(c.sleepNeed / 60).toFixed(1) : '';
  $('cfgMsg').textContent = '';
  $('cfg').showModal();
}
$('cCancel').onclick = () => $('cfg').close();
$('cWipe').onclick = () => {
  if (!confirm('Schlüssel und alle gespeicherten Daten auf diesem Gerät löschen?')) return;
  ['key', 'cfg', 'acts', 'well', 'stamp', 'view', 'range', 'sport', 'gone'].forEach(k => store.del(k));
  location.reload();
};
$('cfgForm').onsubmit = async ev => {
  ev.preventDefault();
  const msg = $('cfgMsg');
  const cfg = {
    birth: num($('cBirth').value) || undefined, waist: num($('cWaist').value) || undefined,
    weight: num($('cWeight').value) || undefined, height: num($('cHeight').value) || undefined,
    sleepNeed: num($('cSleep').value) ? clamp(Math.round(num($('cSleep').value) * 60), 300, 720) : undefined
  };
  const k = $('cKey').value.trim();
  if (k) {
    msg.textContent = 'Prüfe Schlüssel …';
    try {
      const r = await fetch(API + 'athlete/0', { headers: { Authorization: 'Basic ' + btoa('API_KEY:' + k) } });
      if (!r.ok) { msg.textContent = r.status === 401 || r.status === 403 ? 'Der Schlüssel wird nicht angenommen.' : 'Intervals.icu antwortet nicht (' + r.status + ').'; return; }
    } catch (e2) { msg.textContent = 'Keine Verbindung zu Intervals.icu.'; return; }
    S.key = k; store.set('key', k);
  }
  S.cfg = cfg; store.set('cfg', cfg);
  $('cfg').close();
  if (k) { store.del('acts'); S.acts = []; }
  loadAll(!!k);
};

/* ============================ Start ============================ */
(function init() {
  // zwischengespeicherte Daten sofort zeigen, dann im Hintergrund auffrischen
  const ca = store.get('acts', null), cw = store.get('well', null);
  if (ca && ca.a) { S.acts = ca.a; S.fenced = ca.a.filter(a => a.fenced).length; }
  if (cw) S.w = cw;
  if ((ca && ca.a && ca.a.length) || (cw && Object.keys(cw).length)) { S.loaded = true; try { compute(); } catch (e) { console.error(e); } }
  paint();
  if (S.key) loadAll(false);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && S.key && !S.busy && Date.now() - S.stamp > 9e5) loadAll(false);
  });
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
