// Hareket animasyonlarının tanımları. frame(t): t=0 başlangıç, t=1 hareketin öbür ucu.
import {
  capsule, ANKLE_Y, FLOOR, L, Limb, Muscle, Shape, Skeleton, V, add, barbell, cable, dir, drawFront, drawSide, dumbbell,
  flatBench, flatFoot, floorShapes, front, ik, lerp, lerpV, meet, mul, norm, pad, post, pulley, rect, sub, COL, circle, bar, line,
} from './rig';

export interface AnimSpec {
  muscles: Muscle[];
  /** [0→1 aşaması, 1→0 aşaması] */
  phases: [string, string];
  breath: [string, string];
  steps: string[];
  /** SVG görünüm kutusu (varsayılan 0 0 320 290) */
  viewBox?: string;
  /** saniye: başta bekle, 0→1, sonda bekle, 1→0 */
  timing?: [number, number, number, number];
  frame: (t: number) => Shape[];
}

const leg = (hip: V, ankle: V, bend: 1 | -1 = -1): Limb => ({ a: hip, b: ik(hip, ankle, L.thigh, L.shin, bend), c: ankle });
const arm = (sh: V, wrist: V, bend: 1 | -1): Limb => ({ a: sh, b: ik(sh, wrist, L.uarm, L.farm, bend), c: wrist });
const torsoFrom = (hip: V, deg: number): V => add(hip, mul(dir(deg), L.torso));
const straightArm = (sh: V, wrist: V): Limb => {
  const d = norm(sub(wrist, sh));
  return { a: sh, b: add(sh, mul(d, L.uarm)), c: add(sh, mul(d, L.uarm + L.farm)) };
};
const headOf = (sh: V, hip: V, fwd = 3, tilt = 0): V => {
  const u = norm(sub(sh, hip)), f = front(u);
  return add(add(sh, mul(dir(Math.atan2(u[1], u[0]) * 180 / Math.PI + tilt), L.head)), mul(f, fwd));
};
const side = (s: Skeleton, m: Muscle[], back: Shape[] = [], mid: Shape[] = [], fr: Shape[] = [], shadowX = 160) =>
  [...floorShapes(shadowX), ...drawSide(s, m, { back, mid, front: fr })];

const ANK: V = [150, ANKLE_Y];
const STAND_HIP: V = [147, ANKLE_Y - 116];

// ---------------- Bacak ----------------
function squatFrame(t: number, kind: 'back' | 'front' | 'goblet'): Shape[] {
  const s = (6 + 30 * t) * Math.PI / 180, th = (6 + 82 * t) * Math.PI / 180;
  const knee: V = [ANK[0] + L.shin * Math.sin(s), ANK[1] - L.shin * Math.cos(s)];
  const hip: V = [knee[0] - L.thigh * Math.sin(th), knee[1] - L.thigh * Math.cos(th)];
  const target = ANK[0] + 9;
  // gövde açısı: bar orta ayağın üstünde kalacak şekilde
  let b = 0;
  for (let i = 0; i < 20; i++) {
    const u = dir(-90 + b), f = front(u), sh = add(hip, mul(u, L.torso));
    const bx = kind === 'back' ? sh[0] - f[0] * 8 : sh[0] + f[0] * (kind === 'front' ? 10 : 16);
    b += (target - bx) * 0.25;
    b = Math.max(-5, Math.min(kind === 'back' ? 55 : 40, b));
  }
  const u = dir(-90 + b), f = front(u), sh = add(hip, mul(u, L.torso));
  const head = add(add(sh, mul(u, L.head)), mul(f, 3));
  const lg: Limb = { a: hip, b: knee, c: ANK };
  const ft = flatFoot(ANK);
  if (kind === 'back') {
    const bc = add(add(sh, mul(f, -9)), mul(u, 1));
    const w = add(bc, [1, 1]);
    const bb = barbell(bc, 23);
    return side({ hip, shoulder: sh, head, legN: lg, armN: arm(sh, w, -1), footN: ft, footF: flatFoot(add(ANK, [-5, -1])) }, ['quads', 'glutes'],
      [...post(96, 40), { d: rect(100, 112, 14, 6, 2), fill: COL.frameD }, ...bb.back], bb.mid);
  }
  if (kind === 'front') {
    const bc = add(add(sh, mul(f, 11)), mul(u, 4));
    const el = add(add(sh, mul(f, 30)), mul(u, 2));
    const armN: Limb = { a: sh, b: el, c: add(bc, mul(f, -2)) };
    const bb = barbell(bc, 23);
    return side({ hip, shoulder: sh, head, legN: lg, armN, footN: ft, footF: flatFoot(add(ANK, [-5, -1])) }, ['quads', 'glutes'],
      [...post(60, 40), ...bb.back], bb.mid);
  }
  const dc = add(add(sh, mul(f, 15)), mul(u, -16));
  return side({ hip, shoulder: sh, head, legN: lg, armN: arm(sh, dc, 1), footN: ft, footF: flatFoot(add(ANK, [-5, -1])) }, ['quads', 'glutes'],
    [], [], dumbbell(add(dc, [3, 0]), -90, true));
}

function lungeFrame(t: number, bulgarian: boolean): Shape[] {
  const fa: V = [198, ANKLE_Y];
  const hipX = 146, hipY = lerp(bulgarian ? 156 : 150, bulgarian ? 190 : 188, t);
  const hip: V = [hipX, hipY];
  const sh = torsoFrom(hip, -88);
  const legN = leg(hip, fa, -1);
  let legF: Limb, footF: [V, V];
  if (bulgarian) {
    const benchTop = 200;
    const toe: V = [84, benchTop - 4];
    const ra: V = [104, benchTop - 12];
    legF = leg(hip, ra, -1);
    footF = [add(ra, [-3, 6]), toe];
  } else {
    const toe: V = [92, FLOOR - 2];
    const ra: V = [102, FLOOR - 18];
    legF = leg(hip, ra, -1);
    footF = [add(ra, [-4, 4]), toe];
  }
  const w: V = add(sh, [3, 80]);
  const armN = straightArm(sh, w);
  return side({ hip, shoulder: sh, legN, legF, armN, armF: straightArm(add(sh, [-4, -1]), add(w, [-4, -1])), footN: flatFoot(fa), footF }, ['quads', 'glutes'],
    [...(bulgarian ? flatBench(52, 118, 200) : []), ...dumbbell(add(w, [-4, 3]))], [], dumbbell(add(armN.c, [1, 4])), 150);
}

function deadliftFrame(t: number, rdl: boolean): Shape[] {
  // t: deadlift 0 = yerde, 1 = ayakta; RDL 0 = ayakta, 1 = aşağıda
  const up = rdl ? 1 - t : t;
  const barX = ANK[0] + 9;
  const barY = rdl ? lerp(153, 222, 1 - up) : lerp(FLOOR - 23, 153, up);
  const hipBottom: V = rdl ? [104, 152] : [96, 184];
  const hip = lerpV(hipBottom, [STAND_HIP[0] + 1, STAND_HIP[1] + 2], up);
  const bc: V = [barX, barY];
  const grip: V = add(bc, [0, -2]);
  const sh = meet(hip, L.torso, grip, L.uarm + L.farm - 1, 'up');
  const lg = leg(hip, ANK, -1);
  const bb = barbell(bc, 23);
  return side({ hip, shoulder: sh, legN: lg, armN: straightArm(sh, grip), footN: flatFoot(ANK), footF: flatFoot(add(ANK, [-5, -1])) },
    rdl ? ['hams', 'glutes', 'lowback'] : ['glutes', 'hams', 'quads', 'lowback'], bb.back, bb.mid);
}

function legPressFrame(t: number): Shape[] {
  const hip: V = [112, 204];
  const sh = torsoFrom(hip, -140);
  const rail = -38;
  const ankle = add(hip, mul(dir(rail), lerp(112, 66, t)));
  const lg = leg(hip, ankle, 1);
  const foot: [V, V] = [add(ankle, mul(dir(rail + 90), 6)), add(ankle, mul(dir(rail - 90), 20))];
  const plateC = add(ankle, mul(dir(rail), 9));
  const sled = add(add(plateC, mul(dir(rail), 14)), mul(front(dir(rail)), 16));
  return side({ hip, shoulder: sh, legN: lg, armN: arm(sh, add(hip, [14, 4]), -1), footN: foot, footF: [add(foot[0], [-4, -2]), add(foot[1], [-4, -2])] }, ['quads', 'glutes'],
    [
      { d: `M70,${FLOOR}L120,${FLOOR}L120,224L66,224Z`, fill: COL.frameD },
      ...pad([86, 186], -140, 70, 12), ...pad([112, 218], 0, 50, 12),
      { d: line(add(add(hip, mul(dir(rail), 50)), mul(front(dir(rail)), 30)), add(add(hip, mul(dir(rail), 200)), mul(front(dir(rail)), 30))), stroke: COL.frameD, sw: 6 },
      { d: line(add(add(hip, mul(dir(rail), 50)), mul(front(dir(rail)), 30)), [add(hip, mul(dir(rail), 50))[0] + 18, FLOOR]), stroke: COL.frameD, sw: 6 },
    ],
    [], [
      { d: bar(plateC, rail + 90, 64, 7), fill: COL.frameD },
      { d: bar(sled, rail, 30, 24), fill: COL.frame },
      ...[0, 1].map(i => ({ d: circle(add(sled, mul(dir(rail), 4 + i * 6)), 16), fill: i ? COL.plate : COL.plateRim })),
    ]);
}

function legExtFrame(t: number, curl: boolean): Shape[] {
  if (!curl) {
    const hip: V = [128, 196];
    const sh = torsoFrom(hip, -96);
    const knee: V = [186, 198];
    const sa = lerp(96, 6, t);
    const ankle = add(knee, mul(dir(sa), L.shin));
    const lg: Limb = { a: hip, b: knee, c: ankle };
    return side({ hip, shoulder: sh, legN: lg, armN: arm(sh, [140, 208], -1) }, ['quads'],
      [...pad([110, 150], -96, 70, 12), ...pad([136, 210], 0, 70, 12), { d: rect(100, 216, 10, FLOOR - 216), fill: COL.frameD }, { d: circle(knee, 5), fill: COL.frameD }],
      [], [{ d: circle(add(ankle, mul(dir(sa - 90), -11)), 7.5), fill: COL.pad }, { d: line(knee, add(ankle, mul(dir(sa - 90), -11))), stroke: COL.frameD, sw: 4 }]);
  }
  // yüzüstü leg curl, kafa sağda
  const hip: V = [146, 194], sh: V = [218, 190];
  const knee: V = [88, 198];
  const sa = lerp(180, 272, t);
  const ankle = add(knee, mul(dir(sa), L.shin));
  const lg: Limb = { a: hip, b: knee, c: ankle };
  const roll = add(ankle, mul(dir(sa + 90), 10));
  return side({ hip, shoulder: sh, head: add(sh, [20, -4]), legN: lg, armN: { a: sh, b: [232, 214], c: [244, 206] } }, ['hams'],
    [...flatBench(70, 250, 206)], [], [{ d: circle(roll, 7.5), fill: COL.pad }, { d: line(knee, roll), stroke: COL.frameD, sw: 4 }], 160);
}

function calfFrame(t: number): Shape[] {
  const toe: V = [176, 252];
  const ankle = add(toe, mul(dir(lerp(184, 222, t)), 22));
  const knee = add(ankle, [0, -L.shin]);
  const hip = add(knee, [-2, -L.thigh]);
  const sh = torsoFrom(hip, -90);
  const w = add(sh, [3, 80]);
  return side({ hip, shoulder: sh, legN: { a: hip, b: knee, c: ankle }, armN: straightArm(sh, w), footN: [add(ankle, [-6, 6]), toe], footF: [add(ankle, [-10, 5]), add(toe, [-4, -1])] }, ['calves'],
    [{ d: rect(130, 256, 70, 14, 3), fill: COL.pad }, { d: rect(132, 256, 66, 3, 1.5), fill: COL.padTop }], [], dumbbell(add(w, [1, 4])));
}

function hipThrustFrame(t: number): Shape[] {
  const sh: V = [104, 206];
  const hip: V = [lerp(170, 176, t), lerp(248, 200, t)];
  const ankle: V = [226, ANKLE_Y];
  const lg = leg(hip, ankle, -1);
  const u = norm(sub(sh, hip)), f = front(u);
  const bc = add(hip, mul(f, 20));
  const bb = barbell(bc, 22);
  return side({ hip, shoulder: sh, head: add(add(sh, mul(u, 19)), mul(f, 6)), legN: lg, armN: arm(sh, add(bc, [-6, 2]), -1), footN: flatFoot(ankle), footF: flatFoot(add(ankle, [-5, -1])) },
    ['glutes', 'hams'], [...flatBench(40, 112, 208), ...bb.back], bb.mid, [], 170);
}

// ---------------- Göğüs ----------------
function benchFrame(t: number, kind: 'bar' | 'db' | 'incline'): Shape[] {
  const incline = kind === 'incline';
  const hip: V = incline ? [178, 212] : [174, 196];
  const sh = incline ? torsoFrom(hip, -148) : torsoFrom(hip, 181);
  const u = norm(sub(sh, hip)), f = front(u);
  const ankle: V = [incline ? 236 : 226, ANKLE_Y];
  const lg = leg(hip, ankle, -1);
  const top = add(add(sh, mul(f, 76)), mul(u, incline ? -8 : -10));
  const bottom = add(add(sh, mul(f, kind === 'db' ? 16 : 24)), mul(u, -17));
  const w = lerpV(top, bottom, t);
  const armN = arm(sh, w, 1);
  const head = add(add(sh, mul(u, L.head - 1)), mul(f, 3));
  const benchShapes = incline
    ? [...pad(add(hip, [-2, 13]), 0, 54, 10), ...pad(add(add(sh, mul(u, -22)), mul(f, -13)), -148, 96, 10), { d: rect(150, 226, 8, FLOOR - 226), fill: COL.frameD }, { d: rect(118, 196, 8, FLOOR - 196), fill: COL.frameD }, { d: rect(104, FLOOR - 4, 70, 4, 1.5), fill: COL.frameD }]
    : flatBench(60, 214, 206);
  if (kind === 'bar') {
    const bb = barbell(add(w, [0, -2]), 22);
    return side({ hip, shoulder: sh, head, legN: lg, armN, footN: flatFoot(ankle), footF: flatFoot(add(ankle, [-5, -1])) }, ['chest', 'triceps', 'delts'],
      [...post(74, 96), { d: rect(78, 118, 14, 6, 2), fill: COL.frameD }, ...benchShapes, ...bb.back], bb.mid, [], 150);
  }
  const dc = add(w, mul(f, 3));
  return side({ hip, shoulder: sh, head, legN: lg, armN, footN: flatFoot(ankle), footF: flatFoot(add(ankle, [-5, -1])) }, ['chest', 'triceps', 'delts'],
    [...benchShapes, ...dumbbell(add(dc, [-4, -1]))], [], dumbbell(dc), 150);
}

function pushupFrame(t: number): Shape[] {
  const ankle: V = [72, 256];
  const hand: V = [206, FLOOR - 4];
  const sh: V = [lerp(202, 196, t), lerp(186, 236, t)];
  const u = norm(sub(sh, ankle));
  const hip = add(sh, mul(u, -L.torso));
  const knee = lerpV(hip, ankle, 0.51);
  const f = front(u);
  return side({ hip, shoulder: sh, head: add(add(sh, mul(u, L.head)), mul(f, 2)), legN: { a: hip, b: add(knee, mul(f, -1)), c: ankle }, armN: arm(sh, hand, 1), footN: [add(ankle, [-4, -6]), [80, FLOOR - 1]], footF: [add(ankle, [-8, -7]), [76, FLOOR - 2]] },
    ['chest', 'triceps', 'abs'], [], [], [], 140);
}

function dipFrame(t: number): Shape[] {
  const hand: V = [166, 136];
  const sh: V = [lerp(160, 152, t), lerp(58, 98, t)];
  const u = dir(-78), hip = add(sh, mul(u, -L.torso));
  const knee = add(hip, mul(dir(116), L.thigh)), ankle = add(knee, mul(dir(172), L.shin));
  return side({ hip, shoulder: sh, legN: { a: hip, b: knee, c: ankle }, armN: arm(sh, hand, 1), footN: [add(ankle, [3, -6]), add(ankle, [-10, 14])] }, ['chest', 'triceps'],
    [...post(206, 132, 7), { d: rect(130, 132, 80, 7, 3), fill: COL.frame }], [], [{ d: rect(134, 132, 72, 7, 3), fill: COL.frame }]);
}

// ---------------- Sırt ----------------
function rowFrame(t: number): Shape[] {
  const hip: V = [112, 158];
  const ankle: V = [146, ANKLE_Y];
  const sh = torsoFrom(hip, -38);
  const u = norm(sub(sh, hip)), f = front(u);
  const hang = add(sh, [2, L.uarm + L.farm - 2]);
  const pulled = add(add(hip, mul(u, 30)), mul(f, 22));
  const w = lerpV(hang, pulled, t);
  const bb = barbell(add(w, [0, 2]), 23);
  return side({ hip, shoulder: sh, head: add(add(sh, mul(dir(-30), L.head)), mul(f, 1)), legN: leg(hip, ankle, -1), armN: arm(sh, w, -1), footN: flatFoot(ankle), footF: flatFoot(add(ankle, [-5, -1])) },
    ['lats', 'traps', 'biceps'], bb.back, bb.mid);
}

function pulldownFrame(t: number): Shape[] {
  const hip: V = [138, 206];
  const sh = torsoFrom(hip, lerp(-96, -104, t));
  const u = norm(sub(sh, hip)), f = front(u);
  const knee: V = [196, 204], ankle: V = [198, ANKLE_Y];
  const up = add(sh, mul(dir(-84), L.uarm + L.farm - 3));
  const down = add(add(sh, mul(f, 12)), mul(u, 6));
  const w = lerpV(up, down, t);
  const pul: V = [180, 22];
  return side({ hip, shoulder: sh, legN: { a: hip, b: knee, c: ankle }, armN: arm(sh, w, 1), footN: flatFoot(ankle), footF: flatFoot(add(ankle, [-5, -1])) }, ['lats', 'biceps'],
    [...post(250, 16), { d: rect(180, 14, 72, 7, 3), fill: COL.frameD }, ...pulley(pul), cable(pul, w), ...pad([136, 218], 0, 54, 10), { d: rect(132, 224, 8, FLOOR - 224), fill: COL.frameD }],
    [], [{ d: bar(add(w, [0, -1]), 0, 40, 5), fill: COL.steel }, ...pad([196, 188], 0, 26, 9)]);
}

function seatedRowFrame(t: number): Shape[] {
  const hip: V = [108, 228];
  const sh = torsoFrom(hip, lerp(-70, -94, t));
  const u = norm(sub(sh, hip)), f = front(u);
  const ankle: V = [206, 230];
  const lg = leg(hip, ankle, -1);
  const reach: V = [224, 202];
  const pulled = add(add(hip, mul(u, 36)), mul(f, 18));
  const w = lerpV(reach, pulled, t);
  const pul: V = [262, 240];
  return side({ hip, shoulder: sh, legN: lg, armN: arm(sh, w, 1), footN: [add(ankle, [2, 8]), add(ankle, [10, -14])], footF: [add(ankle, [-2, 7]), add(ankle, [6, -15])] }, ['lats', 'traps', 'biceps'],
    [...post(268, 150, 10), ...pulley(pul), { d: rect(214, 212, 8, 42, 2), fill: COL.frameD }, ...pad([110, 244], 0, 80, 9), { d: rect(70, 248, 140, 6, 2), fill: COL.frameD }],
    [], [cable(pul, w), { d: bar(w, 90, 14, 5), fill: COL.steel }]);
}

function pullupFrame(t: number): Shape[] {
  const hand: V = [162, 6];
  const sh: V = [lerp(156, 150, t), lerp(84, 24, t)];
  const u = dir(-96), hip = add(sh, mul(u, -L.torso));
  const knee = add(hip, mul(dir(108), L.thigh)), ankle = add(knee, mul(dir(160), L.shin));
  return side({ hip, shoulder: sh, legN: { a: hip, b: knee, c: ankle }, armN: arm(sh, hand, 1), footN: [add(ankle, [3, -6]), add(ankle, [-8, 16])] }, ['lats', 'biceps'],
    [{ d: rect(206, -8, 8, FLOOR + 8, 2), fill: COL.frameD }, { d: rect(196, FLOOR - 5, 28, 5, 2), fill: COL.frameD }], [],
    [{ d: rect(120, 2, 92, 7, 3.5), fill: COL.steel }], 156);
}

// ---------------- Omuz / kol ----------------
function pressFrame(t: number, db: boolean): Shape[] {
  if (!db) {
    const hip = STAND_HIP, sh = torsoFrom(hip, -90);
    const f = front(dir(-90));
    const bottom = add(add(sh, mul(f, 13)), [0, -4]);
    const top = add(sh, [2, -(L.uarm + L.farm - 2)]);
    const w = lerpV(bottom, top, t);
    const head = add(add(sh, [lerp(-3, 0, t), -L.head]), [3, 0]);
    const bb = barbell(add(w, [0, -2]), 23);
    return side({ hip, shoulder: sh, head, legN: leg(hip, ANK, -1), armN: arm(sh, w, -1), footN: flatFoot(ANK), footF: flatFoot(add(ANK, [-5, -1])) }, ['delts', 'triceps'], bb.back, bb.mid);
  }
  const hip: V = [140, 206];
  const sh = torsoFrom(hip, -92);
  const bottom = add(sh, [9, -34]);
  const top = add(sh, [4, -(L.uarm + L.farm - 2)]);
  const w = lerpV(bottom, top, t);
  const ankle: V = [196, ANKLE_Y];
  return side({ hip, shoulder: sh, legN: { a: hip, b: [192, 210], c: ankle }, armN: arm(sh, w, 1), footN: flatFoot(ankle), footF: flatFoot(add(ankle, [-5, -1])) }, ['delts', 'triceps'],
    [...pad([126, 160], -92, 84, 12), ...pad([146, 220], 0, 56, 11), { d: rect(132, 226, 8, FLOOR - 226), fill: COL.frameD }, ...dumbbell(add(w, [-4, -2]), 0, true)],
    [], dumbbell(add(w, [2, 0]), 0, true));
}

function curlFrame(t: number, kind: 'db' | 'hammer' | 'bar'): Shape[] {
  const hip = STAND_HIP, sh = torsoFrom(hip, -90);
  const el = add(sh, [3, L.uarm]);
  const a = lerp(88, -58, t);
  const w = add(el, mul(dir(a), L.farm));
  const armN: Limb = { a: sh, b: el, c: w };
  const hold = add(w, mul(dir(a), 5));
  const base = { hip, shoulder: sh, legN: leg(hip, ANK, -1), armN, footN: flatFoot(ANK), footF: flatFoot(add(ANK, [-5, -1])) };
  if (kind === 'bar') { const bb = barbell(hold, 18); return side(base, ['biceps', 'forearms'], bb.back, bb.mid); }
  return side(base, ['biceps', 'forearms'], [], [], kind === 'hammer' ? dumbbell(hold, a + 90, true) : dumbbell(hold));
}

function pushdownFrame(t: number): Shape[] {
  const hip = STAND_HIP, sh = torsoFrom(hip, -82);
  const el = add(sh, mul(dir(92), L.uarm));
  const a = lerp(-28, 84, t);
  const w = add(el, mul(dir(a), L.farm));
  const pul: V = [212, 28];
  return side({ hip, shoulder: sh, legN: leg(hip, ANK, -1), armN: { a: sh, b: el, c: w }, footN: flatFoot(ANK), footF: flatFoot(add(ANK, [-5, -1])) }, ['triceps'],
    [...post(224, 20, 10), ...pulley(pul)], [], [cable(pul, add(w, mul(dir(a), 4))), { d: bar(add(w, mul(dir(a), 4)), a + 90, 22, 5), fill: COL.steel }]);
}

function lateralFrame(t: number): Shape[] {
  const abd = lerp(10, 86, t);
  return [...floorShapes(160, 60), ...drawFront(160, { abd, bend: 12 }, ['delts'], (a, b) => [
    { d: bar(add(a, mul(dir(90 + abd + 12), 4)), 0, 22, 5), fill: COL.steel }, { d: rect(a[0] - 15, a[1] - 3 + 4 * Math.cos(abd * Math.PI / 180), 7, 14, 2), fill: COL.plate }, { d: rect(a[0] + 8, a[1] - 3 + 4 * Math.cos(abd * Math.PI / 180), 7, 14, 2), fill: COL.plate },
    { d: bar(add(b, mul(dir(90 - abd - 12), 4)), 0, 22, 5), fill: COL.steel }, { d: rect(b[0] - 15, b[1] - 3 + 4 * Math.cos(abd * Math.PI / 180), 7, 14, 2), fill: COL.plate }, { d: rect(b[0] + 8, b[1] - 3 + 4 * Math.cos(abd * Math.PI / 180), 7, 14, 2), fill: COL.plate },
  ])];
}

// ---------------- Karın ----------------
function plankFrame(t: number): Shape[] {
  const ankle: V = [70, 256];
  const elbow: V = [196, FLOOR - 6];
  const sh: V = [194, 226 - t * 1.5];
  const u = norm(sub(sh, ankle)), f = front(u);
  const hip = add(sh, mul(u, -L.torso));
  return side({ hip, shoulder: sh, head: add(add(sh, mul(u, L.head)), mul(f, 2)), legN: { a: hip, b: add(lerpV(hip, ankle, 0.51), mul(f, -1)), c: ankle }, armN: { a: sh, b: elbow, c: add(elbow, [36, 0]) }, footN: [add(ankle, [-4, -6]), [78, FLOOR - 1]] },
    ['abs'], [], [], [], 140);
}

function crunchFrame(t: number): Shape[] {
  const hip: V = [176, 252];
  const sh = torsoFrom(hip, lerp(182, 214, t));
  const u = norm(sub(sh, hip)), f = front(u);
  const ankle: V = [230, ANKLE_Y];
  const w = add(add(sh, mul(f, 13)), mul(u, -12));
  return side({ hip, shoulder: sh, head: add(add(sh, mul(dir(Math.atan2(u[1], u[0]) * 180 / Math.PI - 12), L.head)), mul(f, 2)), legN: leg(hip, ankle, -1), armN: arm(sh, w, 1), footN: flatFoot(ankle), footF: flatFoot(add(ankle, [-5, -1])) },
    ['abs'], [{ d: rect(70, FLOOR - 4, 190, 4, 2), fill: COL.pad }], [], [], 170);
}

function legRaiseFrame(t: number): Shape[] {
  const hand: V = [160, -40];
  const sh: V = [156, 40];
  const hip = add(sh, mul(dir(-92), -L.torso));
  const ta = lerp(92, -2, t);
  const knee = add(hip, mul(dir(ta), L.thigh)), ankle = add(knee, mul(dir(ta + lerp(4, 6, t)), L.shin));
  return side({ hip, shoulder: sh, legN: { a: hip, b: knee, c: ankle }, armN: arm(sh, hand, 1) }, ['abs'],
    [{ d: rect(206, -54, 8, FLOOR + 54, 2), fill: COL.frameD }, { d: rect(196, FLOOR - 5, 28, 5, 2), fill: COL.frameD }], [], [{ d: rect(120, -44, 92, 7, 3.5), fill: COL.steel }], 156);
}


// ---------------- Ek hareketler ----------------
function skullFrame(t: number): Shape[] {
  const hip: V = [174, 196], sh = torsoFrom(hip, 181);
  const u = norm(sub(sh, hip)), f = front(u);
  const el = add(sh, mul(norm(add(mul(f, 1), mul(u, 0.22))), L.uarm));
  const fd = norm(add(mul(f, 1 - t * 1.05), mul(u, 0.22 + t * 0.9)));
  const w = add(el, mul(fd, L.farm));
  const bb = barbell(add(w, mul(fd, 4)), 16);
  return side({ hip, shoulder: sh, head: add(add(sh, mul(u, L.head - 1)), mul(f, 3)), legN: leg(hip, [226, ANKLE_Y], -1), armN: { a: sh, b: el, c: w }, footN: flatFoot([226, ANKLE_Y]), footF: flatFoot([221, ANKLE_Y - 1]) },
    ['triceps'], [...flatBench(60, 214, 206), ...bb.back], bb.mid, [], 150);
}
function shrugFrame(t: number): Shape[] {
  const hip = STAND_HIP;
  const sh = add(torsoFrom(hip, -90), [0, -7 * t]);
  const w = add(sh, [3, 80]);
  return side({ hip, shoulder: sh, head: add(torsoFrom(hip, -90), [3, -L.head]), legN: leg(hip, ANK, -1), armN: straightArm(sh, w), footN: flatFoot(ANK), footF: flatFoot(add(ANK, [-5, -1])) },
    ['traps'], dumbbell(add(w, [-4, 3])), [], dumbbell(add(w, [1, 4])));
}
function ohTricepsFrame(t: number): Shape[] {
  const hip = STAND_HIP, sh = torsoFrom(hip, -90);
  const el = add(sh, mul(dir(-96), L.uarm));
  const a = lerp(104, -88, t);
  const w = add(el, mul(dir(a), L.farm));
  return side({ hip, shoulder: sh, legN: leg(hip, ANK, -1), armN: { a: sh, b: el, c: w }, armF: { a: add(sh, [-4, -1]), b: add(el, [-4, -1]), c: add(w, [-4, -1]) }, footN: flatFoot(ANK), footF: flatFoot(add(ANK, [-5, -1])) },
    ['triceps'], [], [], dumbbell(add(w, mul(dir(a), 5)), a, true));
}
function dbRowFrame(t: number): Shape[] {
  const hip: V = [120, 172], sh: V = [192, 168];
  const u = norm(sub(sh, hip)), f = front(u);
  const ankle: V = [128, ANKLE_Y];
  const hang = add(sh, [2, 78]);
  const pulled = add(add(hip, mul(u, 22)), mul(f, 16));
  const w = lerpV(hang, pulled, t);
  const kneeF: V = [150, 204], ankleF: V = [96, 206];
  return side({ hip, shoulder: sh, head: add(add(sh, mul(u, L.head)), mul(f, 3)), legN: leg(hip, ankle, -1), legF: { a: add(hip, [-3, -1]), b: kneeF, c: ankleF }, footF: [add(ankleF, [-4, -6]), add(ankleF, [-18, -2])],
    armN: arm(sh, w, -1), armF: straightArm(add(sh, [-3, -1]), [200, 206]), footN: flatFoot(ankle) },
    ['lats', 'biceps'], [...flatBench(84, 214, 208)], [], dumbbell(add(w, [0, 2]), 0, true));
}
function chestPressFrame(t: number): Shape[] {
  const hip: V = [124, 206], sh = torsoFrom(hip, -92);
  const u = norm(sub(sh, hip)), f = front(u);
  const ankle: V = [184, ANKLE_Y];
  const near = add(add(sh, mul(f, 18)), mul(u, -10));
  const far = add(add(sh, mul(f, 78)), mul(u, -10));
  const w = lerpV(near, far, t);
  const piv = add(sh, [56, -70]);
  return side({ hip, shoulder: sh, legN: { a: hip, b: [178, 210], c: ankle }, armN: arm(sh, w, 1), footN: flatFoot(ankle), footF: flatFoot(add(ankle, [-5, -1])) },
    ['chest', 'triceps', 'delts'],
    [...pad([108, 160], -92, 84, 12), ...pad([128, 220], 0, 56, 11), { d: rect(116, 226, 8, FLOOR - 226), fill: COL.frameD }, ...post(piv[0] + 6, piv[1] - 4, 8), ...pulley(piv)],
    [], [{ d: line(piv, w), stroke: COL.frameD, sw: 5 }, { d: bar(w, 90, 20, 6), fill: COL.steel }]);
}
function facePullFrame(t: number): Shape[] {
  const hip = STAND_HIP, sh = torsoFrom(hip, -94);
  const u = norm(sub(sh, hip)), f = front(u);
  const far = add(add(sh, mul(f, 78)), mul(u, 12));
  const near = add(add(sh, mul(f, 16)), mul(u, 18));
  const w = lerpV(far, near, t);
  const pul: V = [244, far[1]];
  return side({ hip, shoulder: sh, legN: leg(hip, ANK, -1), armN: arm(sh, w, -1), footN: flatFoot(ANK), footF: flatFoot(add(ANK, [-5, -1])) }, ['delts', 'traps'],
    [...post(252, 20, 10), ...pulley(pul)], [], [cable(pul, w), { d: capsule2(w), fill: '#C9A46A' }]);
}
const capsule2 = (w: V) => `M${w[0] - 3},${w[1] - 9}h6v18h-6Z`;
function backExtFrame(t: number): Shape[] {
  const ankle: V = [214, 216], hip: V = [154, 166];
  const a = lerp(98, 220, t);
  const sh = add(hip, mul(dir(a), L.torso));
  const u = norm(sub(sh, hip)), f = front(u);
  const knee = lerpV(hip, ankle, 0.5);
  return side({ hip, shoulder: sh, head: add(add(sh, mul(u, L.head)), mul(f, 3)), legN: { a: hip, b: knee, c: ankle }, armN: arm(sh, add(add(sh, mul(u, -20)), mul(f, 14)), 1), footN: [add(ankle, [-2, 6]), add(ankle, [4, -18])], footF: [add(ankle, [-6, 5]), add(ankle, [0, -19])] },
    ['lowback', 'glutes', 'hams'],
    [{ d: line([170, 176], [226, 226]), stroke: COL.frameD, sw: 7 }, { d: line([226, 226], [240, FLOOR]), stroke: COL.frameD, sw: 6 }, { d: line([174, 180], [150, FLOOR]), stroke: COL.frameD, sw: 6 }, ...pad([164, 178], 42, 34, 12)],
    [], [{ d: circle(add(ankle, [6, -4]), 6), fill: COL.pad }], 180);
}
function abWheelFrame(t: number): Shape[] {
  const knee: V = [112, FLOOR - 7], ankle: V = [62, ANKLE_Y + 2];
  const hip = add(knee, mul(dir(lerp(-72, -26, t)), L.thigh));
  const wheel: V = [lerp(168, 232, t), FLOOR - 10];
  const sh = meet(hip, L.torso, add(wheel, [0, -3]), L.uarm + L.farm - 1, 'up');
  return side({ hip, shoulder: sh, legN: { a: hip, b: knee, c: ankle }, armN: straightArm(sh, add(wheel, [0, -3])), footN: [add(ankle, [4, -6]), add(ankle, [-16, 2])] },
    ['abs'], [], [], [{ d: circle(wheel, 10), fill: COL.plate }, { d: circle(wheel, 4), fill: COL.hub }, { d: bar(add(wheel, [0, -3]), 90, 2, 26), fill: COL.steel }], 150);
}
function cableCrunchFrame(t: number): Shape[] {
  const hip: V = [140, 205], knee: V = [146, FLOOR - 7], ankle: V = [94, ANKLE_Y + 2];
  const sh = torsoFrom(hip, lerp(-78, 8, t));
  const u = norm(sub(sh, hip)), f = front(u);
  const w = add(add(sh, mul(u, 14)), mul(f, 12));
  const pul: V = [226, 0];
  return side({ hip, shoulder: sh, legN: { a: hip, b: knee, c: ankle }, armN: arm(sh, w, 1), footN: [add(ankle, [4, -6]), add(ankle, [-16, 2])] }, ['abs'],
    [...post(236, -8, 10), ...pulley(pul)], [], [cable(pul, w)], 150);
}

const T_STD: [number, number, number, number] = [0.35, 1.3, 0.3, 1.1];

export const ANIMS: Record<string, AnimSpec> = {
  skull: { muscles: ['triceps'], phases: ['İndir', 'Kaldır'], breath: ['Nefes al', 'Nefes ver'], frame: skullFrame,
    steps: ['Sırtüstü yat, kollar göğsün üstünde hafif başa doğru.', 'Sadece dirsekten bükerek barı alnına doğru indir.', 'Dirsekleri oynatmadan kolları aç.'] },
  shrug: { muscles: ['traps'], phases: ['Kaldır', 'İndir'], breath: ['Nefes ver', 'Nefes al'], frame: shrugFrame,
    steps: ['Dambıllar yanlarda, kollar düz.', 'Omuzları kulaklara doğru dik kaldır, üstte dur.', 'Yavaşça indir; omuzları çevirme.'] },
  'oh-triceps': { muscles: ['triceps'], phases: ['Kaldır', 'İndir'], breath: ['Nefes ver', 'Nefes al'], frame: ohTricepsFrame, viewBox: '0 -40 320 330',
    steps: ['Dambılı iki elle başının arkasında tut.', 'Dirsekler sabit, kolları yukarı aç.', 'Başının arkasına kontrollü indir.'] },
  'db-row': { muscles: ['lats', 'biceps'], phases: ['Çek', 'İndir'], breath: ['Nefes ver', 'Nefes al'], frame: dbRowFrame,
    steps: ['Bir el ve diz sehpada, sırt düz.', 'Dambılı kalçana doğru çek, dirsek gövdeye yakın.', 'Kol düzleşene kadar indir.'] },
  'chest-press': { muscles: ['chest', 'triceps', 'delts'], phases: ['İt', 'Bırak'], breath: ['Nefes ver', 'Nefes al'], frame: chestPressFrame,
    steps: ['Sırt dayalı, tutamaklar göğüs hizasında.', 'Kollar düzleşene kadar öne it.', 'Göğüs gerilene kadar kontrollü bırak.'] },
  'face-pull': { muscles: ['delts', 'traps'], phases: ['Çek', 'Bırak'], breath: ['Nefes ver', 'Nefes al'], frame: facePullFrame,
    steps: ['Kablo yüz hizasında, ipi iki ucundan tut.', 'Dirsekler yukarıda, ipi yüzüne doğru çek.', 'Kontrollü bırak.'] },
  'back-ext': { muscles: ['lowback', 'glutes', 'hams'], phases: ['Kalk', 'İn'], breath: ['Nefes ver', 'Nefes al'], frame: backExtFrame,
    steps: ['Kalça pedin hemen üstünde, ayaklar sabit.', 'Belden aşağı sarkarak in.', 'Gövde bacaklarla düz olana kadar kalk; fazla geriye gitme.'] },
  'ab-wheel': { muscles: ['abs'], phases: ['Uzan', 'Dön'], breath: ['Nefes al', 'Nefes ver'], frame: abWheelFrame,
    steps: ['Dizler yerde, tekerlek omuzların altında.', 'Karnı sıkarak tekerleği öne yuvarla; bel çökmesin.', 'Karınla çekerek geri dön.'] },
  'cable-crunch': { muscles: ['abs'], phases: ['Kıvrıl', 'Dön'], breath: ['Nefes ver', 'Nefes al'], frame: cableCrunchFrame, viewBox: '0 -40 320 330',
    steps: ['Kablonun önünde diz çök, ipi başının yanında tut.', 'Kalçayı oynatmadan gövdeyi aşağı kıvır.', 'Kontrollü dikleş.'] },
  squat: { muscles: ['quads', 'glutes'], phases: ['İn', 'Kalk'], breath: ['Nefes al', 'Nefes ver'], frame: t => squatFrame(t, 'back'),
    steps: ['Bar trapezin üstünde, ayaklar omuz genişliğinde, parmak uçları hafif dışa.', 'Kalçayı geriye iterek in; dizler parmak uçlarıyla aynı yönde, topuklar yerde.', 'Uyluk yere paralel olunca topuktan iterek kalk; sırt düz, göğüs açık.'] },
  'front-squat': { muscles: ['quads', 'glutes'], phases: ['İn', 'Kalk'], breath: ['Nefes al', 'Nefes ver'], frame: t => squatFrame(t, 'front'),
    steps: ['Bar köprücük kemiğinin üstünde, dirsekler öne ve yukarı.', 'Gövde dik kalarak çömel; dirsekler düşmesin.', 'Topuktan iterek kalk.'] },
  goblet: { muscles: ['quads', 'glutes'], phases: ['İn', 'Kalk'], breath: ['Nefes al', 'Nefes ver'], frame: t => squatFrame(t, 'goblet'),
    steps: ['Dambılı göğüs önünde dik tut.', 'Dirsekler dizlerin içinden geçecek kadar derin çömel.', 'Gövde dik, topuktan iterek kalk.'] },
  lunge: { muscles: ['quads', 'glutes'], phases: ['İn', 'Kalk'], breath: ['Nefes al', 'Nefes ver'], frame: t => lungeFrame(t, false),
    steps: ['Bir adım öne at, dambıllar yanlarda.', 'Arka diz yere yaklaşana kadar dik in.', 'Öndeki topuktan iterek kalk; bacak değiştir.'] },
  bulgarian: { muscles: ['quads', 'glutes'], phases: ['İn', 'Kalk'], breath: ['Nefes al', 'Nefes ver'], frame: t => lungeFrame(t, true),
    steps: ['Arka ayağın üstü sehpada, ön ayak yarım adım önde.', 'Ön dizi bükerek dik in.', 'Öndeki topuktan iterek kalk.'] },
  deadlift: { muscles: ['glutes', 'hams', 'quads', 'lowback'], phases: ['Kaldır', 'İndir'], breath: ['Nefes ver', 'Nefes al'], frame: t => deadliftFrame(t, false),
    steps: ['Bar ayağın ortasının üstünde, kalça dizden yüksek, sırt düz.', 'Barı bacaklara yakın tutarak kalça ve dizleri birlikte aç.', 'Dik dur, sonra aynı yoldan kontrollü indir.'] },
  rdl: { muscles: ['hams', 'glutes', 'lowback'], phases: ['İn', 'Kalk'], breath: ['Nefes al', 'Nefes ver'], frame: t => deadliftFrame(t, true),
    steps: ['Dizler hafif bükük ve sabit.', 'Kalçayı geriye iterek barı bacaklar boyunca indir; arka bacakta gerilme hisset.', 'Kalçayı öne iterek dikleş.'] },
  'leg-press': { muscles: ['quads', 'glutes'], phases: ['İndir', 'İt'], breath: ['Nefes al', 'Nefes ver'], frame: legPressFrame,
    steps: ['Sırt ve kalça minderde, ayaklar platformun ortasında.', 'Dizler göğse yaklaşana kadar kontrollü indir.', 'Dizleri kilitlemeden it.'] },
  'leg-ext': { muscles: ['quads'], phases: ['Kaldır', 'İndir'], breath: ['Nefes ver', 'Nefes al'], frame: t => legExtFrame(t, false),
    steps: ['Dizler makinenin dönme noktasıyla aynı hizada.', 'Bacakları tam açılana kadar kaldır, üstte kısa dur.', 'Yavaşça indir.'] },
  'leg-curl': { muscles: ['hams'], phases: ['Bük', 'Aç'], breath: ['Nefes ver', 'Nefes al'], frame: t => legExtFrame(t, true),
    steps: ['Yüzüstü uzan, ped topuğun hemen üstünde.', 'Topukları kalçaya doğru çek.', 'Kontrollü aç.'] },
  'calf-raise': { muscles: ['calves'], phases: ['Yüksel', 'İn'], breath: ['Nefes ver', 'Nefes al'], frame: calfFrame,
    steps: ['Parmak uçların basamakta, topuklar boşta.', 'Parmak ucunda olabildiğince yüksel, üstte dur.', 'Topukları basamağın altına kadar indir.'] },
  'hip-thrust': { muscles: ['glutes', 'hams'], phases: ['Kaldır', 'İndir'], breath: ['Nefes ver', 'Nefes al'], frame: hipThrustFrame,
    steps: ['Kürek kemikleri sehpada, bar kalçanın üstünde.', 'Topuklardan iterek kalçayı gövdeyle düz olana kadar kaldır.', 'Üstte kalçayı sık, kontrollü indir.'] },
  bench: { muscles: ['chest', 'triceps', 'delts'], phases: ['İndir', 'İt'], breath: ['Nefes al', 'Nefes ver'], frame: t => benchFrame(t, 'bar'),
    steps: ['Kürek kemiklerini sık, ayaklar yere bassın.', 'Barı göğsün alt kısmına kontrollü indir.', 'Göğüsten iterek kollar düzleşene kadar kaldır.'] },
  'db-bench': { muscles: ['chest', 'triceps', 'delts'], phases: ['İndir', 'İt'], breath: ['Nefes al', 'Nefes ver'], frame: t => benchFrame(t, 'db'),
    steps: ['Dambıllar göğüs hizasında, dirsekler 45 derece.', 'Göğüste gerilme hissedene kadar indir.', 'Yukarıda birbirine yaklaştırarak it.'] },
  'incline-db': { muscles: ['chest', 'delts', 'triceps'], phases: ['İndir', 'İt'], breath: ['Nefes al', 'Nefes ver'], frame: t => benchFrame(t, 'incline'),
    steps: ['Sehpa 30–45 derece eğimli.', 'Dambılları üst göğüs hizasına indir.', 'Omuzların üstüne doğru it.'] },
  'incline-bench': { muscles: ['chest', 'delts', 'triceps'], phases: ['İndir', 'İt'], breath: ['Nefes al', 'Nefes ver'], frame: t => benchFrame(t, 'incline'),
    steps: ['Sehpa 30–45 derece eğimli.', 'Barı üst göğse indir.', 'Omuzların üstüne doğru it.'] },
  pushup: { muscles: ['chest', 'triceps', 'abs'], phases: ['İn', 'Kalk'], breath: ['Nefes al', 'Nefes ver'], frame: pushupFrame,
    steps: ['Eller omuz altında, vücut baştan topuğa düz.', 'Göğüs yere yaklaşana kadar in, dirsekler 45 derece.', 'Gövdeni bozmadan it.'] },
  dips: { muscles: ['chest', 'triceps'], phases: ['İn', 'Kalk'], breath: ['Nefes al', 'Nefes ver'], frame: dipFrame,
    steps: ['Kollar düz, gövde hafif öne eğik.', 'Dirsekler 90 derece olana kadar in.', 'Kolları düzleştirerek kalk.'] },
  'barbell-row': { muscles: ['lats', 'traps', 'biceps'], phases: ['Çek', 'İndir'], breath: ['Nefes ver', 'Nefes al'], frame: rowFrame,
    steps: ['Kalçadan öne eğil, sırt düz, dizler hafif bükük.', 'Barı göbek altına çek, kürek kemiklerini sık.', 'Kollar düzleşene kadar kontrollü indir.'] },
  'lat-pulldown': { muscles: ['lats', 'biceps'], phases: ['Çek', 'Bırak'], breath: ['Nefes ver', 'Nefes al'], frame: pulldownFrame,
    steps: ['Dizler pedin altında, gövde hafif geride.', 'Barı göğsün üstüne çek, dirsekler aşağı.', 'Kollar açılana kadar kontrollü bırak.'] },
  'seated-row': { muscles: ['lats', 'traps', 'biceps'], phases: ['Çek', 'Bırak'], breath: ['Nefes ver', 'Nefes al'], frame: seatedRowFrame,
    steps: ['Ayaklar platformda, dizler hafif bükük.', 'Tutamağı karna çek, göğüs açık.', 'Öne uzanarak kontrollü bırak.'] },
  pullup: { viewBox: '0 -40 320 330', muscles: ['lats', 'biceps'], phases: ['Çek', 'İn'], breath: ['Nefes ver', 'Nefes al'], frame: pullupFrame,
    steps: ['Bara omuz genişliğinden biraz geniş tutun.', 'Çene barı geçene kadar çek.', 'Kollar düzleşene kadar kontrollü in.'] },
  ohp: { viewBox: '0 -40 320 330', muscles: ['delts', 'triceps'], phases: ['İt', 'İndir'], breath: ['Nefes ver', 'Nefes al'], frame: t => pressFrame(t, false),
    steps: ['Bar köprücük kemiği hizasında, karın sıkı.', 'Barı başının üstüne it; bar geçerken başını hafif geri al.', 'Kontrollü omuz hizasına indir.'] },
  'db-shoulder': { viewBox: '0 -40 320 330', muscles: ['delts', 'triceps'], phases: ['İt', 'İndir'], breath: ['Nefes ver', 'Nefes al'], frame: t => pressFrame(t, true),
    steps: ['Sırt dayalı otur, dambıllar kulak hizasında.', 'Yukarı it, kollar tam kilitlenmesin.', 'Kontrollü kulak hizasına indir.'] },
  'shoulder-machine': { viewBox: '0 -40 320 330', muscles: ['delts', 'triceps'], phases: ['İt', 'İndir'], breath: ['Nefes ver', 'Nefes al'], frame: t => pressFrame(t, true),
    steps: ['Sırt dayalı, tutamaklar omuz hizasında.', 'Yukarı it.', 'Kontrollü indir.'] },
  'lateral-raise': { muscles: ['delts'], phases: ['Kaldır', 'İndir'], breath: ['Nefes ver', 'Nefes al'], frame: lateralFrame,
    steps: ['Dambıllar yanlarda, dirsekler hafif bükük.', 'Kolları yana, omuz hizasına kadar kaldır.', 'Yavaşça indir; sallanmadan.'] },
  'cable-lateral': { muscles: ['delts'], phases: ['Kaldır', 'İndir'], breath: ['Nefes ver', 'Nefes al'], frame: lateralFrame,
    steps: ['Kablo karşı taraftan gelir, dirsek hafif bükük.', 'Kolu omuz hizasına kaldır.', 'Yavaşça indir.'] },
  'db-curl': { muscles: ['biceps', 'forearms'], phases: ['Kaldır', 'İndir'], breath: ['Nefes ver', 'Nefes al'], frame: t => curlFrame(t, 'db'),
    steps: ['Dirsekler gövdenin yanında sabit.', 'Avuçlar yukarı bakarak dambılı omuza doğru kaldır.', 'Kollar düzleşene kadar yavaş indir.'] },
  'hammer-curl': { muscles: ['biceps', 'forearms'], phases: ['Kaldır', 'İndir'], breath: ['Nefes ver', 'Nefes al'], frame: t => curlFrame(t, 'hammer'),
    steps: ['Avuçlar birbirine bakıyor, dirsekler sabit.', 'Dambılı omuza doğru kaldır.', 'Yavaş indir.'] },
  'barbell-curl': { muscles: ['biceps', 'forearms'], phases: ['Kaldır', 'İndir'], breath: ['Nefes ver', 'Nefes al'], frame: t => curlFrame(t, 'bar'),
    steps: ['Omuz genişliğinde tut, dirsekler yanda.', 'Gövdeyi sallamadan barı kaldır.', 'Yavaş indir.'] },
  'cable-curl': { muscles: ['biceps', 'forearms'], phases: ['Kaldır', 'İndir'], breath: ['Nefes ver', 'Nefes al'], frame: t => curlFrame(t, 'hammer'),
    steps: ['Dirsekler yanda sabit.', 'Tutamağı omuza doğru kaldır.', 'Yavaş indir.'] },
  pushdown: { muscles: ['triceps'], phases: ['İt', 'Bırak'], breath: ['Nefes ver', 'Nefes al'], frame: pushdownFrame,
    steps: ['Dirsekler gövdenin yanında sabit.', 'Kollar düzleşene kadar aşağı it.', 'Ön kol yere paralel olana kadar bırak.'] },
  plank: { muscles: ['abs'], phases: ['Tut', 'Tut'], breath: ['Düzenli nefes', 'Düzenli nefes'], timing: [0, 1.6, 0, 1.6], frame: plankFrame,
    steps: ['Dirsekler omuz altında.', 'Vücut baştan topuğa düz; kalça düşmesin.', 'Karnı ve kalçayı sık, süre boyunca tut.'] },
  crunch: { muscles: ['abs'], phases: ['Kalk', 'İn'], breath: ['Nefes ver', 'Nefes al'], frame: crunchFrame,
    steps: ['Sırtüstü yat, dizler bükük.', 'Kürek kemiklerini yerden kaldıracak kadar kıvrıl.', 'Yavaşça geri in.'] },
  'leg-raise': { muscles: ['abs'], phases: ['Kaldır', 'İndir'], breath: ['Nefes ver', 'Nefes al'], frame: legRaiseFrame,
    steps: ['Bara asıl, omuzlar aktif.', 'Bacakları sallanmadan kalça hizasına kaldır.', 'Kontrollü indir.'] },
};

export const DEFAULT_TIMING = T_STD;
const ALIAS: Record<string, string> = { 'close-bench': 'bench', 'tbar-row': 'barbell-row', 'machine-row': 'seated-row' };
export const animFor = (id: string): AnimSpec | undefined => ANIMS[id] ?? ANIMS[ALIAS[id]];
export const hasAnim = (id: string) => !!animFor(id);

export const MUSCLE_TR: Record<Muscle, string> = {
  quads: 'Ön bacak', hams: 'Arka bacak', glutes: 'Kalça', calves: 'Baldır', chest: 'Göğüs', lats: 'Kanat kasları',
  traps: 'Trapez', delts: 'Omuz', biceps: 'Pazı', triceps: 'Arka kol', abs: 'Karın', lowback: 'Bel', forearms: 'Ön kol',
};
