// Hareket animasyonları için iskelet ve çizim. Yan görünüş, figür sağa bakar.
// Açılar ekran derecesi: 0 = sağ, 90 = aşağı, -90 = yukarı.

export type V = [number, number];
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1]];
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k];
export const len = (a: V) => Math.hypot(a[0], a[1]);
export const norm = (a: V): V => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
export const dir = (deg: number): V => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
export const rot = (v: V, deg: number): V => {
  const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c];
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerpV = (a: V, b: V, t: number): V => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
/** Segmentin "önü": sağa bakan figürde gövde yukarıyken öne bakar. */
export const front = (u: V): V => [-u[1], u[0]];

export const FLOOR = 270;
export const L = { torso: 74, thigh: 60, shin: 58, uarm: 42, farm: 40, head: 21 };
export const ANKLE_Y = FLOOR - 9;

/** İki kemikli ters kinematik: a'dan c'ye, orta eklem bend (+1/-1) tarafına bükülür. */
export function ik(a: V, c: V, l1: number, l2: number, bend: 1 | -1): V {
  const d0 = len(sub(c, a));
  const d = Math.max(Math.abs(l1 - l2) + 0.5, Math.min(l1 + l2 - 0.01, d0));
  const base = Math.atan2(c[1] - a[1], c[0] - a[0]);
  const A = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  const ang = base + bend * A;
  return [a[0] + l1 * Math.cos(ang), a[1] + l1 * Math.sin(ang)];
}

/** İki çember kesişimi (pick: +1/-1 hangi çözüm). */
export function meet(a: V, ra: number, b: V, rb: number, pick: 1 | -1 | 'up'): V {
  const d = Math.max(1e-3, len(sub(b, a)));
  const x = Math.max(-ra, Math.min(ra, (d * d - rb * rb + ra * ra) / (2 * d)));
  const h = Math.sqrt(Math.max(0, ra * ra - x * x));
  const e = norm(sub(b, a)), p = add(a, mul(e, x));
  if (pick === 'up') { const p1 = add(p, mul(front(e), h)), p2 = add(p, mul(front(e), -h)); return p1[1] < p2[1] ? p1 : p2; }
  return add(p, mul(front(e), h * pick));
}

export interface Limb { a: V; b: V; c: V; } // kök, orta eklem, uç
export interface Skeleton {
  hip: V; shoulder: V; head?: V; // head = kafa merkezi
  legN: Limb; legF?: Limb; // kalça-diz-ayak bileği
  armN: Limb; armF?: Limb; // omuz-dirsek-bilek
  footN?: [V, V]; footF?: [V, V]; // topuk, parmak ucu
}

// ---- Şekil üretimi ----
const P = (p: V) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
function quad(a: V, c: V, b: V, n: number, out: V[]) {
  for (let i = 0; i <= n; i++) {
    const t = i / n, m = 1 - t;
    out.push([m * m * a[0] + 2 * m * t * c[0] + t * t * b[0], m * m * a[1] + 2 * m * t * c[1] + t * t * b[1]]);
  }
}
/** Konik, kaslı uzuv: a→b, uç yarıçapları r1/r2; bA sol (a→b yönünün solu), bB sağ taraftaki şişkinlik. */
export function capsule(a: V, b: V, r1: number, r2: number, bA = 0, bB = 0): string {
  const t = norm(sub(b, a)), n = front(t), m = lerpV(a, b, 0.5), rm = (r1 + r2) / 2;
  const pts: V[] = [];
  quad(add(a, mul(n, r1)), add(m, mul(n, rm + 2 * bA)), add(b, mul(n, r2)), 8, pts);
  for (let k = 1; k < 8; k++) { const th = (k / 8) * Math.PI; pts.push(add(b, add(mul(n, r2 * Math.cos(th)), mul(t, r2 * Math.sin(th))))); }
  quad(add(b, mul(n, -r2)), add(m, mul(n, -(rm + 2 * bB))), add(a, mul(n, -r1)), 8, pts);
  for (let k = 1; k < 8; k++) { const th = (k / 8) * Math.PI; pts.push(add(a, add(mul(n, -r1 * Math.cos(th)), mul(t, -r1 * Math.sin(th))))); }
  return 'M' + pts.map(P).join('L') + 'Z';
}
export const circle = (c: V, r: number) => `M${(c[0] - r).toFixed(1)},${c[1].toFixed(1)}a${r},${r} 0 1 0 ${2 * r},0a${r},${r} 0 1 0 ${-2 * r},0Z`;
export const rect = (x: number, y: number, w: number, h: number, r = 2) =>
  `M${x + r},${y}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0 1 ${-r},${r}h${-(w - 2 * r)}a${r},${r} 0 0 1 ${-r},${-r}v${-(h - 2 * r)}a${r},${r} 0 0 1 ${r},${-r}Z`;
/** Döndürülmüş dikdörtgen (merkez, uzunluk yönü, boyutlar) */
export function bar(c: V, angle: number, w: number, h: number): string {
  const d = dir(angle), n = front(d);
  const pts = [add(add(c, mul(d, -w / 2)), mul(n, -h / 2)), add(add(c, mul(d, w / 2)), mul(n, -h / 2)), add(add(c, mul(d, w / 2)), mul(n, h / 2)), add(add(c, mul(d, -w / 2)), mul(n, h / 2))];
  return 'M' + pts.map(P).join('L') + 'Z';
}
export const line = (a: V, b: V) => `M${P(a)}L${P(b)}`;

// ---- Renkler ----
export const COL = {
  skin: '#E2B793', skinF: '#C3926A', skinShade: '#CFA07A',
  shirt: '#2F3A49', shirtF: '#222A35',
  shorts: '#1B222B', shortsF: '#141A21',
  shoe: '#F1F3F6', shoeF: '#C9CED6', sole: '#7F8894',
  hair: '#2E211A',
  hi: '#4C9A72', hiF: '#3D7F5D',
  steel: '#8A939E', steelD: '#6B7480', plate: '#272C33', plateRim: '#3B434D', hub: '#A7AFB9',
  pad: '#3A4350', padTop: '#4A5463', frame: '#A9B1BB', frameD: '#8C95A0', cable: '#6B7480',
};

export interface Shape { d: string; fill?: string; stroke?: string; sw?: number; op?: number }
export type Muscle = 'quads' | 'hams' | 'glutes' | 'calves' | 'chest' | 'lats' | 'traps' | 'delts' | 'biceps' | 'triceps' | 'abs' | 'lowback' | 'forearms';

/** Yan görünüş figürü: katmanlar (arka uzuvlar, gövde, ön bacak, kafa, ön kol). */
export function drawSide(s: Skeleton, muscles: Muscle[], props: { back?: Shape[]; mid?: Shape[]; front?: Shape[] } = {}): Shape[] {
  const out: Shape[] = [];
  const hi = (m: Muscle) => muscles.includes(m);
  const legF = s.legF ?? shift(s.legN, [-5, -1]);
  const armF = s.armF ?? shift(s.armN, [-4, -1]);
  const u = norm(sub(s.shoulder, s.hip)), f = front(u);
  const head = s.head ?? add(add(s.shoulder, mul(u, L.head)), mul(f, 3));

  const leg = (lg: Limb, far: boolean, foot?: [V, V]) => {
    const skin = far ? COL.skinF : COL.skin, shorts = far ? COL.shortsF : COL.shorts, g = far ? COL.hiF : COL.hi;
    const tdir = norm(sub(lg.b, lg.a)), sdir = norm(sub(lg.c, lg.b));
    // ayak
    const ft = foot ?? defaultFoot(lg);
    out.push({ d: capsule(ft[0], ft[1], 6, 5.2), fill: far ? COL.shoeF : COL.shoe });
    out.push({ d: capsule(add(ft[0], mul(front(norm(sub(ft[1], ft[0]))), -3)), add(ft[1], mul(front(norm(sub(ft[1], ft[0]))), -3)), 3, 2.6), fill: COL.sole });
    // baldır + kaval
    out.push({ d: capsule(lg.b, lg.c, 8.5, 5, 0.5, 0), fill: skin });
    if (hi('calves')) out.push({ d: capsule(add(lerpV(lg.b, lg.c, 0.12), mul(front(sdir), 3)), add(lerpV(lg.b, lg.c, 0.55), mul(front(sdir), 2.5)), 5.5, 3.5), fill: g, op: 0.75 });
    // uyluk (deri) + şort
    out.push({ d: capsule(lg.a, lg.b, 12.5, 8.5, 1, 1), fill: skin });
    out.push({ d: capsule(lg.a, lerpV(lg.a, lg.b, 0.62), 13.6, 11.2, 1, 1), fill: shorts });
    if (hi('quads')) out.push({ d: capsule(add(lerpV(lg.a, lg.b, 0.28), mul(front(tdir), -4.5)), add(lerpV(lg.a, lg.b, 0.9), mul(front(tdir), -2.5)), 7, 5), fill: g, op: 0.8 });
    if (hi('hams')) out.push({ d: capsule(add(lerpV(lg.a, lg.b, 0.25), mul(front(tdir), 5)), add(lerpV(lg.a, lg.b, 0.85), mul(front(tdir), 3)), 6.5, 4.5), fill: g, op: 0.8 });
  };
  const arm = (ar: Limb, far: boolean) => {
    const skin = far ? COL.skinF : COL.skin, shirt = far ? COL.shirtF : COL.shirt, g = far ? COL.hiF : COL.hi;
    const ud = norm(sub(ar.b, ar.a)), ln = len(sub(ar.b, ar.a));
    out.push({ d: capsule(ar.b, ar.c, 6.2, 4.6, 0.6, 0.3), fill: skin });
    if (hi('forearms')) out.push({ d: capsule(lerpV(ar.b, ar.c, 0.1), lerpV(ar.b, ar.c, 0.6), 4.8, 3.6), fill: g, op: 0.7 });
    out.push({ d: capsule(ar.a, ar.b, 8, 6.2, 1, 1), fill: skin });
    out.push({ d: capsule(ar.a, add(ar.a, mul(ud, ln * 0.42)), 9, 8), fill: shirt });
    if (hi('biceps')) out.push({ d: capsule(add(lerpV(ar.a, ar.b, 0.45), mul(front(ud), -3.5)), add(lerpV(ar.a, ar.b, 0.88), mul(front(ud), -2.5)), 4.8, 3.8), fill: g, op: 0.85 });
    if (hi('triceps')) out.push({ d: capsule(add(lerpV(ar.a, ar.b, 0.45), mul(front(ud), 3.5)), add(lerpV(ar.a, ar.b, 0.9), mul(front(ud), 2.5)), 4.8, 3.6), fill: g, op: 0.85 });
    if (hi('delts')) out.push({ d: circle(add(ar.a, mul(ud, 3)), 8.6), fill: g, op: far ? 0.6 : 0.85 });
    // el
    const fd = norm(sub(ar.c, ar.b));
    out.push({ d: capsule(ar.c, add(ar.c, mul(fd, 6)), 5, 4.4), fill: skin });
  };

  out.push(...(props.back ?? []));
  leg(legF, true, s.footF);
  arm(armF, true);
  // gövde
  out.push({ d: capsule(s.hip, s.shoulder, 16, 18, 3.4, 0.8), fill: COL.shirt });
  if (hi('chest')) out.push({ d: capsule(add(lerpV(s.hip, s.shoulder, 0.62), mul(f, 9)), add(lerpV(s.hip, s.shoulder, 0.9), mul(f, 9.5)), 6.5, 7), fill: COL.hi, op: 0.85 });
  if (hi('abs')) out.push({ d: capsule(add(lerpV(s.hip, s.shoulder, 0.12), mul(f, 9.5)), add(lerpV(s.hip, s.shoulder, 0.55), mul(f, 10.5)), 5.5, 6), fill: COL.hi, op: 0.8 });
  if (hi('lats')) out.push({ d: capsule(add(lerpV(s.hip, s.shoulder, 0.4), mul(f, -8)), add(lerpV(s.hip, s.shoulder, 0.88), mul(f, -9)), 6, 8.5), fill: COL.hi, op: 0.8 });
  if (hi('lowback')) out.push({ d: capsule(add(lerpV(s.hip, s.shoulder, 0.08), mul(f, -9)), add(lerpV(s.hip, s.shoulder, 0.42), mul(f, -9)), 5.5, 5.5), fill: COL.hi, op: 0.8 });
  if (hi('traps')) out.push({ d: capsule(add(s.shoulder, mul(f, -6)), add(add(s.shoulder, mul(u, 9)), mul(f, -4)), 6, 5), fill: COL.hi, op: 0.85 });
  // kalça (şort)
  out.push({ d: circle(add(add(s.hip, mul(f, -4)), mul(u, 1)), 14.5), fill: COL.shorts });
  if (hi('glutes')) out.push({ d: circle(add(add(s.hip, mul(f, -7)), mul(u, 1)), 10.5), fill: COL.hi, op: 0.8 });
  // boyun + kafa
  out.push({ d: capsule(s.shoulder, lerpV(s.shoulder, head, 0.7), 6, 5.5), fill: COL.skinShade });
  const hu = norm(sub(head, s.shoulder)), hf = front(hu);
  out.push({ d: circle(head, 11.5), fill: COL.skin });
  out.push({ d: capsule(add(add(head, mul(hf, 9)), mul(hu, -5)), add(add(head, mul(hf, 7.5)), mul(hu, -9)), 3, 2.6), fill: COL.skin }); // çene
  out.push({ d: capsule(add(add(head, mul(hf, 11)), mul(hu, 1)), add(add(head, mul(hf, 12.8)), mul(hu, -1.5)), 1.8, 1.6), fill: COL.skinShade }); // burun
  out.push({ d: hair(head, hu, hf), fill: COL.hair });
  out.push({ d: circle(add(add(head, mul(hf, -1.5)), mul(hu, -0.5)), 2.6), fill: COL.skinShade }); // kulak
  out.push({ d: circle(add(add(head, mul(hf, 7.2)), mul(hu, 2.2)), 1.25), fill: '#2a2320' }); // göz
  out.push({ d: capsule(add(add(head, mul(hf, 5.5)), mul(hu, 5)), add(add(head, mul(hf, 9)), mul(hu, 4.6)), 0.9, 0.9), fill: COL.hair }); // kaş
  out.push(...(props.mid ?? []));
  leg(s.legN, false, s.footN);
  arm(s.armN, false);
  out.push(...(props.front ?? []));
  return out;
}

function hair(c: V, hu: V, hf: V): string {
  const pts: V[] = [];
  for (let k = 0; k <= 12; k++) {
    const a = -40 + (k / 12) * 220; // önden-üstten arkaya
    const d = add(mul(hf, Math.cos((a * Math.PI) / 180)), mul(hu, Math.sin(((a + 0) * Math.PI) / 180)));
    pts.push(add(c, mul(d, 12.2)));
  }
  pts.push(add(add(c, mul(hf, -6)), mul(hu, -6)));
  pts.push(add(add(c, mul(hf, 2)), mul(hu, 4)));
  pts.push(add(add(c, mul(hf, 8)), mul(hu, 6)));
  return 'M' + pts.map(P).join('L') + 'Z';
}

function shift(l: Limb, o: V): Limb { return { a: add(l.a, o), b: add(l.b, o), c: add(l.c, o) }; }

export function defaultFoot(lg: Limb): [V, V] {
  const sd = norm(sub(lg.c, lg.b)), fd = rot(sd, -90);
  return [add(add(lg.c, mul(fd, -5)), mul(sd, 6)), add(add(lg.c, mul(fd, 21)), mul(sd, 5))];
}
/** Yere düz basan ayak (bilekten itibaren). */
export const flatFoot = (ankle: V): [V, V] => [add(ankle, [-5, 7]), add(ankle, [21, 7.5])];

// ---- Ön görünüş (yana açış gibi hareketler) ----
export function drawFront(cx: number, arm: { abd: number; bend: number }, muscles: Muscle[], extra: (wL: V, wR: V) => Shape[]): Shape[] {
  const out: Shape[] = [];
  const hi = (m: Muscle) => muscles.includes(m);
  const hipY = FLOOR - 9 - 112, shY = hipY - 70;
  for (const s of [-1, 1]) {
    const hip: V = [cx + s * 10, hipY + 4], knee: V = [cx + s * 11, hipY + 62], ank: V = [cx + s * 11, FLOOR - 10];
    out.push({ d: capsule(add(ank, [s * 2, 6]), add(ank, [s * 5, 8]), 6.5, 6.5), fill: COL.shoe });
    out.push({ d: capsule(knee, ank, 8, 5.2, 0.6, 0.6), fill: COL.skin });
    out.push({ d: capsule(hip, knee, 11.5, 8.5, 0.8, 0.8), fill: COL.skin });
    out.push({ d: capsule(hip, lerpV(hip, knee, 0.6), 12.5, 10.5), fill: COL.shorts });
  }
  out.push({ d: rect(cx - 21, hipY - 6, 42, 20, 7), fill: COL.shorts });
  // gövde (omuzlar geniş)
  out.push({ d: `M${cx - 18},${hipY + 2}L${cx - 26},${shY + 10}Q${cx - 27},${shY - 2} ${cx - 16},${shY - 4}L${cx + 16},${shY - 4}Q${cx + 27},${shY - 2} ${cx + 26},${shY + 10}L${cx + 18},${hipY + 2}Z`, fill: COL.shirt });
  const wr: V[] = [];
  for (const s of [-1, 1]) {
    const sh: V = [cx + s * 24, shY + 3];
    const ua = dir(90 - s * arm.abd), el = add(sh, mul(ua, L.uarm));
    const fa = dir(90 - s * (arm.abd + arm.bend)), w = add(el, mul(fa, L.farm));
    wr.push(w);
    out.push({ d: capsule(el, w, 6, 4.6, 0.4, 0.4), fill: COL.skin });
    out.push({ d: capsule(sh, el, 7.8, 6, 0.8, 0.8), fill: COL.skin });
    out.push({ d: capsule(sh, lerpV(sh, el, 0.4), 9, 8), fill: COL.shirt });
    if (hi('delts')) out.push({ d: circle(add(sh, mul(ua, 4)), 9), fill: COL.hi, op: 0.85 });
    out.push({ d: circle(add(w, mul(fa, 4)), 5), fill: COL.skin });
  }
  if (hi('traps')) out.push({ d: `M${cx - 18},${shY - 3}Q${cx},${shY - 14} ${cx + 18},${shY - 3}Z`, fill: COL.hi, op: 0.85 });
  out.push({ d: rect(cx - 5.5, shY - 16, 11, 14, 4), fill: COL.skinShade });
  const hc: V = [cx, shY - 26];
  out.push({ d: circle([cx - 11, hc[1] + 1], 3), fill: COL.skinShade }, { d: circle([cx + 11, hc[1] + 1], 3), fill: COL.skinShade });
  out.push({ d: `M${cx - 11},${hc[1]}a11,12.5 0 1 0 22,0a11,12.5 0 1 0 -22,0Z`, fill: COL.skin });
  out.push({ d: circle([cx - 4.2, hc[1] + 1], 1.3), fill: '#2a2320' }, { d: circle([cx + 4.2, hc[1] + 1], 1.3), fill: '#2a2320' });
  out.push({ d: `M${cx - 11.5},${hc[1] - 1}Q${cx - 12},${hc[1] - 15} ${cx},${hc[1] - 14}Q${cx + 12},${hc[1] - 15} ${cx + 11.5},${hc[1] - 1}Q${cx + 6},${hc[1] - 9} ${cx},${hc[1] - 8}Q${cx - 6},${hc[1] - 9} ${cx - 11.5},${hc[1] - 1}Z`, fill: COL.hair });
  out.push(...extra(wr[0], wr[1]));
  return out;
}

// ---- Ekipman ----
export function plate(c: V, r = 22): Shape[] {
  return [
    { d: circle(c, r), fill: COL.plate },
    { d: circle(c, r * 0.78), fill: COL.plateRim },
    { d: circle(c, r * 0.62), fill: COL.plate },
    { d: circle(c, 4.2), fill: COL.hub },
    { d: circle(c, 2), fill: COL.steelD },
  ];
}
/** Yandan görülen halter: arkadaki plaka + ön plaka (eller önde kalsın diye ön plaka orta katmanda). */
export function barbell(c: V, r = 22): { back: Shape[]; mid: Shape[] } {
  return { back: [{ d: circle(add(c, [-3, -1.5]), r), fill: COL.plateRim }], mid: [...plate(c, r)] };
}
/** Yandan dambıl: ucu görünür (yuvarlak) ya da boyuna (hammer). */
export function dumbbell(c: V, angle = 0, long = false): Shape[] {
  if (!long) return [{ d: circle(c, 9), fill: COL.plate }, { d: circle(c, 6.5), fill: COL.plateRim }, { d: circle(c, 2.2), fill: COL.hub }];
  const d = dir(angle), n = front(d);
  const head = (o: number): Shape[] => {
    const hc = add(c, mul(d, o));
    return [{ d: capsule(add(hc, mul(n, -6.5)), add(hc, mul(n, 6.5)), 4.6, 4.6), fill: COL.plate }, { d: capsule(add(hc, mul(n, -4)), add(hc, mul(n, 4)), 1.6, 1.6), fill: COL.plateRim }];
  };
  return [{ d: capsule(add(c, mul(d, -12)), add(c, mul(d, 12)), 2.2, 2.2), fill: COL.steel }, ...head(-13), ...head(13)];
}
export function flatBench(x1: number, x2: number, top: number): Shape[] {
  return [
    { d: rect(x1 + 10, top + 9, 6, FLOOR - top - 9, 1.5), fill: COL.frameD },
    { d: rect(x2 - 16, top + 9, 6, FLOOR - top - 9, 1.5), fill: COL.frameD },
    { d: rect(x1 + 4, FLOOR - 4, 18, 4, 1.5), fill: COL.frameD },
    { d: rect(x2 - 22, FLOOR - 4, 18, 4, 1.5), fill: COL.frameD },
    { d: rect(x1, top + 7, x2 - x1, 4, 1), fill: COL.frame },
    { d: rect(x1, top, x2 - x1, 9, 4), fill: COL.pad },
    { d: rect(x1 + 2, top, x2 - x1 - 4, 2.5, 1.2), fill: COL.padTop },
  ];
}
export function pad(c: V, angle: number, w: number, h = 10): Shape[] {
  return [{ d: bar(c, angle, w, h), fill: COL.pad }, { d: bar(add(c, mul(front(dir(angle)), -h / 2 + 1.5)), angle, w - 4, 2.5), fill: COL.padTop }];
}
export const post = (x: number, top: number, w = 8): Shape[] => [
  { d: rect(x - w / 2, top, w, FLOOR - top, 2), fill: COL.frameD },
  { d: rect(x - w / 2 - 10, FLOOR - 5, w + 20, 5, 2), fill: COL.frameD },
];
export const cable = (a: V, b: V): Shape => ({ d: line(a, b), stroke: COL.cable, sw: 1.8 });
export const pulley = (c: V): Shape[] => [{ d: circle(c, 6), fill: COL.frameD }, { d: circle(c, 2.2), fill: COL.hub }];
export const floorShapes = (cx = 160, w = 90): Shape[] => [
  { d: `M${cx - w},${FLOOR + 2}a${w},5 0 1 0 ${2 * w},0a${w},5 0 1 0 ${-2 * w},0Z`, fill: '#000', op: 0.06 },
];
