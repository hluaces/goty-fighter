import { decode, encode } from './code';
import { describe, expect, test } from 'bun:test';
import { Bag, makeRng } from './rng';
import { STEP } from './clock';
import { Motion } from './motion';
import { Combat, Run, isGuest, type Hero } from './run';
import { ALOFT, DIFFICULTIES, FIELD, GALA, GRADES, HALF, PICKUPS, RULES as R, SECRET, STAGES, explain, type GuestKind, type PickupId, type PhaseId, type StageId } from './config';
import { METRICS } from './score';

const near: Hero = { x: 640, y: 0, facing: 1 };
/** Las fases con rival, también la gala, que no sale en la partida normal. */
const GRADED = new Run(1).graded, ALL = [...GRADED, GALA];
/** Ritmo de los enemigos en la dificultad de las pruebas. */
const TEMPO = DIFFICULTIES[1].tempo;
/** Partida con una sola fase. */
const only = (id: StageId, seed = 1, d: (typeof DIFFICULTIES)[number] = DIFFICULTIES[1]) => new Run(seed, d, [...STAGES, GALA].filter((s) => s.id === id));
const fresh = (id: StageId = 'prensa', seed = 1) => { const r = only(id, seed); return { r, c: new Combat(r) }; };
/** Partida de entrenamiento, donde cada prueba controla lo que hay en pantalla. */
const quiet = (id: StageId = 'prensa') => { const r = only(id); return { r, c: new Combat(r, true) }; };
const run = (c: Combat, s: number, h = near) => { for (let t = 0; t < s; t += 0.02) c.tick(0.02, h); };
const hit = (c: Combat, h = near) => { run(c, 0.5, h); return c.punch(h); };

test('la bolsa agota todo antes de repetir y no encadena iguales', () => {
  const b = new Bag(['a', 'b', 'c'], makeRng(3));
  const xs = Array.from({ length: 30 }, () => b.next());
  expect(new Set(xs.slice(0, 3)).size).toBe(3);
  expect(xs.every((x, i) => i === 0 || x !== xs[i - 1])).toBe(true);
  for (let i = 0; i < xs.length; i += 3) expect(new Set(xs.slice(i, i + 3)).size).toBe(3);
});
test('la porra siempre incluye Crimson Desert, seis distintos y el ganador real en cualquier sitio', () => {
  const places = new Set<number>();
  for (let s = 0; s < 200; s++) {
    const r = new Run(s);
    expect(r.candidates[0]).toBe('CRIMSON DESERT');
    expect(new Set(r.candidates).size).toBe(6);
    expect(r.winner).toBe('GTA VI'); places.add(r.candidates.indexOf(r.winner));
  }
  expect([...places].sort()).toEqual([1, 2, 3, 4, 5]);
});
describe('movimientos', () => {
  const go = (steps: [number, boolean, number][], facing = 1, at = 200) => { const m = new Motion(); steps.forEach(([x, d, t]) => m.push(x, d, facing, t)); return m.take(at); };
  test('sale hacia los dos lados', () => {
    expect(go([[0, true, 0], [1, true, 80], [1, false, 150]])).toBe('orb');
    expect(go([[0, true, 0], [-1, true, 80], [-1, false, 150]], -1)).toBe('orb');
  });
  test('no sale andando ni si es muy lento', () => {
    expect(go([[1, false, 0]])).toBeUndefined();
    expect(go([[0, true, 0], [1, true, 900], [1, false, 1800]], 1, 1900)).toBeUndefined();
  });
  test('adelante, abajo y abajo-adelante es el gancho, aunque se cuele el centro o se suelte antes del golpe', () => {
    expect(go([[1, false, 0], [0, true, 60], [1, true, 120]])).toBe('shoryu'); expect(go([[-1, false, 0], [0, true, 60], [-1, true, 120]], -1)).toBe('shoryu');
    expect(go([[1, false, 0], [0, false, 50], [0, true, 90], [1, true, 140], [0, false, 190]], 1, 220)).toBe('shoryu');
  });
  test('andar antes de un orbe no lo convierte en gancho', () => { expect(go([[1, false, 0], [0, true, 600], [1, true, 660], [1, false, 710]], 1, 740)).toBe('orb'); });
  test('una dirección de más rompe el movimiento', () => {
    expect(go([[0, true, 0], [1, true, 50], [0, true, 100], [1, false, 150]])).toBeUndefined(); expect(go([[1, false, 0], [-1, false, 50], [0, true, 100], [1, true, 150]])).toBeUndefined();
  });
  test('al borrar el historial hay que empezar de nuevo', () => { const m = new Motion(); m.push(1, false, 1, 0); m.push(0, true, 1, 50); m.clear(); m.push(1, true, 1, 100); expect(m.take(120)).toBeUndefined(); });
  test('agacharse y girarse no saca nada, y se puede salir de agachado con un orbe', () => {
    expect(go([[0, true, 0], [1, true, 80]])).toBeUndefined(); expect(go([[0, true, 0], [1, true, 3000], [1, false, 3080]], 1, 3100)).toBe('orb');
  });
});
test('la cadena alterna tres golpes distintos y en el aire sale el bofetón', () => {
  const { c } = quiet();
  expect([hit(c), hit(c), hit(c), hit(c)]).toEqual(['jab', 'cross', 'hook', 'jab']);
  run(c, 0.5); expect(c.punch({ ...near, y: 60 })).toBe('slap');
});
test('acumular sellos compensa más que reventar pronto', () => {
  for (let n = 2; n <= R.maxMarks; n++) expect(R.burst[n]! / n).toBeGreaterThan(R.burst[n - 1]! / (n - 1));
});
test('recibir un golpe quita los sellos y da un respiro', () => {
  const { c } = fresh(); c.marks = 4; const s = c.addShot(); s.x = near.x + 5;
  c.tick(0.02, near);
  expect([c.marks, c.stun > 0, c.punch(near)]).toEqual([0, true, undefined]);
  c.marks = 2; c.addShot().x = near.x + 5; run(c, 0.5); expect(c.marks).toBe(2);
});
test('saltar esquiva el obstáculo y la patada baja lo devuelve con daño', () => {
  const a = quiet().c; a.addShot().x = 610; run(a, 0.1, { ...near, y: 90 }); expect([a.stun, a.shots.length]).toEqual([0, 1]);
  const { c } = fresh(); c.addShot().x = 600; expect(c.punch({ ...near, facing: -1, low: true })).toBe('low'); expect(c.shots[0]!.mine).toBe(true);
  run(c, 0.4); expect(c.maxHp - c.hp).toBe(R.shot.dmg); expect(c.marks).toBe(1);
});
describe('agachado', () => {
  const low: Hero = { x: 400, y: 0, facing: -1, low: true }, up: Hero = { ...low, low: false };
  test('de pie los puños no llegan a lo que va por el suelo', () => { const { c } = quiet(); c.addShot().x = 340; c.punch(up); expect(c.shots[0]!.mine).toBe(false); });
  /** Deja que un tirador dispare y cuenta los golpes que recibe el héroe. */
  const shot = (kind: 'pipera' | 'ofendido', h: Hero) => { const { c } = quiet(); c.addFoe(100, kind); for (let i = 0; i < 400 && !c.shots.length; i++) c.tick(0.02, h); c.foes = []; run(c, 2.2, h); return c.stats.hurt; };
  test('el grito del ofendido pasa por encima y el mando de la pipera no', () => { expect([shot('ofendido', up), shot('ofendido', low), shot('pipera', up), shot('pipera', low)]).toEqual([1, 0, 1, 1]); });
  test('el grito no se salta, y acaba dando al objetivo si pasa por encima', () => {
    const go = (h: Hero) => { const { c } = fresh(); Object.assign(c, { nextFoe: 99, nextShot: 99, drops: [] }); c.addShot('grito', R.ranged.ofendido!.high).x = 300; run(c, 2.2, h); return [c.stats.hurt, c.maxHp - c.hp]; };
    expect(go({ ...up, y: 110 })).toEqual([1, 0]); expect(go(low)).toEqual([0, R.stray]);
  });
  test('los obstáculos y las ráfagas que caen también dan agachado', () => {
    const a = quiet().c; a.addShot().x = 340; run(a, 0.5, low); expect(a.stats.hurt).toBe(1);
    const b = quiet().c; b.addFoe(100, 'comercial'); run(b, 5, low); expect(b.stats.hurt).toBeGreaterThan(0);
  });
  test('la patada baja no llega a lo alto y pega menos que la cadena', () => {
    const { c } = quiet(); c.addShot('grito', R.ranged.ofendido!.high).x = 340; c.punch(low); expect(c.shots[0]!.mine).toBe(false);
    expect(R.low.dmg / R.low.every).toBeLessThan(R.chain.reduce((a, b) => a + b, 0) / R.chainEvery.reduce((a, b) => a + b, 0));
  });
});
test('la patada baja tumba hacia donde mira, sin lanzar por encima', () => {
  const go = (facing: number) => { const { c } = fresh(), h = { x: 400, y: 0, facing, low: true }; Object.assign(c, { nextFoe: 99, nextShot: 99, drops: [] }); c.addFoe(400 + 60 * facing); c.punch(h); run(c, 0.7, h); return [c.foes.length, c.maxHp - c.hp > 0]; };
  expect([go(-1), go(1)]).toEqual([[0, false], [0, true]]);
});
test('lo lanzado desde lejos llega con menos fuerza y carga menos', () => {
  const go = (x: number, what: 'foe' | 'shot') => { const { r, c } = fresh(), h = { x: x + 60, y: 0, facing: -1, low: what === 'shot' }; Object.assign(c, { nextFoe: 99, nextShot: 99, drops: [] }); if (what === 'foe') c.addFoe(x); else c.addShot().x = x; c.punch(h); run(c, 1, h); return [c.maxHp - c.hp, r.power]; };
  for (const [what, full] of [['foe', R.kinds.pipero.dmg], ['shot', R.shot.dmg]] as const) { const [near, far] = [go(500, what), go(60, what)]; expect([near[0], far[0]]).toEqual([full, Math.round(full * R.carry.min)]); expect(far[1]!).toBeLessThan(near[1]!); }
});
describe('cajas de golpe', () => {
  const tip = R.low.tip, STEP = 1 / 60;
  /** Pulsa la patada cuando el borde del obstáculo está a `edge` píxeles del héroe y devuelve si vuelve y si ha dolido. */
  const kick = (id: StageId, edge: number) => {
    const { c } = quiet(id), h = { x: 400, y: 0, facing: -1, low: true }, s = c.addShot(); s.x = h.x - edge - HALF[s.art]!;
    c.punch(h); for (let t = 0; t < 1; t += STEP) c.tick(STEP, h); return [c.drain().some((e) => e.t === 'returned'), c.stats.hurt > 0];
  };
  ALL.forEach(({ id, shots: [shot] }) => {
    test(`la patada devuelve ${shot} un poco antes, justo y tarde`, () => { for (const edge of [tip + 40, tip + 20, tip, tip / 2, 10, R.shot.width - HALF[shot!]! + 1]) expect([edge, ...kick(id, edge)]).toEqual([edge, true, false]); });
    test(`la patada muy pronto no alcanza ${shot}`, () => expect(kick(id, tip + R.low.active * R.shot.speed + 12)).toEqual([false, true]));
  });
  test('un puño, un bofetón y un gancho algo adelantados también alcanzan lo que llega', () => {
    const late = (y: number, act: (c: Combat, h: Hero) => unknown, kind?: 'revendedor') => { const { c } = quiet(), h = { x: 400, y, facing: -1 }; if (kind) c.addFoe(400 - R.reach - 15, kind); else Object.assign(c.addShot('mando', 60), { x: 400 - R.fist - HALF.mando! - 15 }); act(c, h); for (let t = 0; t < 0.3; t += STEP) c.tick(STEP, h); return c.drain().some((e) => ['returned', 'foeHit', 'shoryu'].includes(e.t)) && !c.stats.hurt; };
    expect([late(0, (c, h) => c.punch(h)), late(60, (c, h) => c.punch(h)), late(0, (c, h) => c.punch(h), 'revendedor'), late(0, (c, h) => c.shoryu({ ...h, x: h.x - 20 }), 'revendedor')]).toEqual([true, true, true, true]);
  });
  test('un golpe toca a cada especial una sola vez y suma un solo sello', () => {
    const { c } = quiet(), h = { x: 400, y: 0, facing: 1 }, f = Object.assign(c.addFoe(450, 'director'), { state: 'rest', left: 9 }); c.punch(h); run(c, 0.2, h); expect([f.hp, c.marks, c.combo]).toEqual([R.guests.director.hp - 1, 1, 1]);
  });
  test('la patada al aire tarda más en repetirse que la que da en algo', () => {
    const wait = (foe: boolean) => { const { c } = quiet(), h = { x: 400, y: 0, facing: 1, low: true }; if (foe) c.addFoe(450); c.punch(h); let t = 0; while (!c.canPunch) { c.tick(STEP, h); t += STEP; } return t; };
    expect(wait(true)).toBeCloseTo(R.low.every, 1); expect(wait(false)).toBeCloseTo(R.low.miss, 1);
  });
  test('recibir un golpe corta el que estaba en marcha', () => { const { c } = quiet(), h = { x: 400, y: 0, facing: 1 }; c.punch(h); c.addShot().x = 400; c.tick(STEP, h); c.addFoe(450); c.tick(STEP, h); expect(c.foes[0]!.state).not.toBe('flung'); });
});
describe('luengoryuken', () => {
  test('gasta los sellos en el objetivo y pega más que el orbe, y más aún con el movimiento', () => {
    const go = (n: number, motion = false) => { const { c } = fresh(); c.marks = n; c.shoryu(near, motion); expect(c.marks).toBe(0); return c.maxHp - c.hp; };
    for (let n = 0; n <= R.maxMarks; n++) { expect(go(n)).toBeGreaterThan(n ? R.burst[n]! : R.orb.chip); expect(go(n, true)).toBeGreaterThan(go(n)); }
  });
  test('golpea a uno solo, el más cercano, y lo manda contra el objetivo', () => {
    const { c } = quiet(), h = { x: 400, y: 0, facing: 1 }; c.marks = 3; c.addFoe(470); c.addFoe(440, 'periodista'); c.shoryu(h);
    expect([c.foes.map((f) => f.state), c.marks]).toEqual([['walk', 'flung'], 3]);
  });
  test('rompe la guardia del director y solo gasta los sellos que necesita', () => {
    const { c } = quiet(), h = { x: 400, y: 0, facing: 1 }, f = c.addFoe(450, 'director'), now = () => [f.hp, f.state, c.marks]; f.state = 'guard'; f.left = 9; c.shoryu(h); expect(now()).toEqual([R.guests.director.hp - R.shoryu.force, 'dazed', 0]);
    run(c, 1, h); f.x = 450; c.marks = 6; c.shoryu(h); expect(now()).toEqual([0, 'flung', 6 - (R.guests.director.hp - 2 * R.shoryu.force)]);
  });
  test('es invulnerable al subir, y al fallar queda vendido sin perder los sellos', () => {
    const { c } = quiet(), h = { x: 300, y: 0, facing: 1 }; c.marks = 4; c.addShot().x = 290; c.shoryu(h); run(c, 0.2, h); expect([c.stats.hurt, c.shots.length, c.marks]).toEqual([0, 1, 4]);
    run(c, 0.4, h); expect([c.canPunch, c.special(h), c.shoryu(h)]).toEqual([false, false, false]); c.addShot().x = 290; run(c, 0.1, h); expect(c.stats.hurt).toBe(1);
    const b = quiet().c; b.shoryu(near); run(b, R.shoryu.lag + 0.02); expect(b.canPunch).toBe(true); expect(R.shoryu.miss).toBeGreaterThan(R.shoryu.lag);
  });
  test('no sale en el aire ni alcanza lejos', () => { const { c } = fresh(); expect(c.shoryu({ ...near, y: 60 })).toBe(false); c.shoryu({ ...near, x: 590 }); expect(c.hp).toBe(c.maxHp); });
});
test('un pipero golpeado sale volando contra el objetivo', () => {
  const { c } = fresh(); c.addFoe(600); c.punch({ x: 540, y: 0, facing: 1 }); run(c, 0.4, { x: 540, y: 0, facing: 1 });
  expect(c.maxHp - c.hp).toBe(R.kinds.pipero.dmg); expect(c.foes.length).toBe(0);
});
test('el periodista bloquea el primer golpe flojo pero no el bofetón', () => {
  const h = { x: 400, y: 0, facing: 1 }, a = quiet().c; a.addFoe(460, 'periodista'); a.punch(h);
  expect(a.foes[0]!.state).toBe('block'); run(a, 0.3, h); a.punch(h); expect(a.foes[0]!.state).toBe('flung');
  const b = quiet().c; b.addFoe(460, 'periodista'); b.punch({ ...h, y: 60 }); expect(b.foes[0]!.state).toBe('flung');
});
test('el revendedor atropella si no se salta y desaparece al llegar al edificio', () => {
  const go = (y: number) => { const { c } = quiet(); c.addFoe(300, 'revendedor'); let hurt = false; for (let t = 0; t < 2; t += 0.02) { c.tick(0.02, { x: 400, y, facing: 1 }); hurt ||= c.stun > 0; } return [hurt, c.foes.length]; };
  expect(go(0)).toEqual([true, 0]); expect(go(90)).toEqual([false, 0]);
});
test('un enemigo golpeado de espaldas pasa por encima y también llega al objetivo', () => {
  const { c } = fresh(), h = { x: 500, y: 0, facing: -1 }; c.addFoe(440); c.punch(h); run(c, 0.5, h);
  expect([c.maxHp - c.hp, c.foes.length, c.stun]).toEqual([R.kinds.pipero.dmg, 0, 0]);
});
test('si no cabe un enemigo más, su llegada espera a que haya hueco', () => {
  const { c } = fresh(), h = { x: 640, y: 200, facing: 1 }; Object.assign(c, { nextFoe: 0.1, nextShot: 99, drops: [] }); for (let i = 0; i < R.foe.max; i++) Object.assign(c.addFoe(100), { state: 'rest', left: 99 });
  run(c, 0.5, h); expect(c.foes.length).toBe(R.foe.max); c.foes.pop(); run(c, 0.04, h); expect(c.foes.length).toBe(R.foe.max);
});
describe('orbe', () => {
  const left: Hero = { x: 500, y: 0, facing: -1 };
  test('el básico necesita dos impactos y se gasta en el primero que toca', () => {
    const { c } = quiet(); c.addFoe(300); c.addFoe(200); c.special(left); run(c, 0.3, left);
    expect([c.foes[0]!.state, c.foes[0]!.hp, c.foes[1]!.hp, c.orbs.length]).toEqual(['dazed', 1, 2, 0]);
    c.foes.pop(); run(c, 0.35, left); c.special(left); run(c, 0.35, left); expect(c.drain().some((e) => e.t === 'foeOrb' && e.down)).toBe(true);
  });
  test('el movimiento real tumba al primero y aún aturde al segundo', () => {
    const { c } = quiet(); c.addFoe(300); c.addFoe(200); c.special(left, true); run(c, 0.45, left);
    expect(c.drain().flatMap((e) => (e.t === 'foeOrb' ? [e.down] : []))).toEqual([true, false]);
  });
  test('la nota se gasta en cualquier dirección y arrolla enemigos hasta agotarse', () => {
    const { c } = quiet(); c.marks = 4; for (const x of [350, 250, 150]) c.addFoe(x); c.special(left); expect(c.marks).toBe(0); run(c, 0.5, left);
    expect(c.drain().flatMap((e) => (e.t === 'foeOrb' ? [e.down] : []))).toEqual([true, true, false]);
  });
  test('al objetivo llega con los sellos que le queden', () => {
    const hurt = (foes: number, marks: number) => {
      const { c } = fresh(), h = { x: 300, y: 0, facing: 1 }; c.marks = marks; for (let i = 0; i < foes; i++) Object.assign(c.addFoe(450 + i * 60), { state: 'rest', left: 9 });
      c.special(h); run(c, 0.5, h); return c.drain().reduce((a, e) => (e.t === 'burst' ? e.dmg : a), 0);
    };
    expect([hurt(0, 6), hurt(1, 6), hurt(2, 6), hurt(1, 1)]).toEqual([R.burst[6], R.burst[5], R.burst[3], 0]);
  });
  test('el orbe agotado no toca los proyectiles que hay detrás', () => {
    const { c } = quiet(); c.addFoe(300); const s = c.addShot(); Object.assign(s, { x: 280, vx: 0 }); c.special(left); run(c, 0.4, { ...left, y: 0 });
    expect([c.orbs.length, c.shots.includes(s)]).toEqual([0, true]);
  });
  test('la bola básica no se salta a un enemigo pegado', () => {
    const { c } = fresh(), h = { x: 650, y: 0, facing: 1 }; c.addFoe(670); c.special(h); run(c, 0.2, h); expect([c.foes[0]!.hp, c.hp]).toEqual([1, c.maxHp]);
  });
  test('la bola básica arrolla los proyectiles, altos y bajos, y sigue hasta el enemigo', () => {
    const { c } = quiet(); c.addShot().x = 400; c.addShot('grito', R.ranged.ofendido!.high).x = 350; c.addFoe(250); c.special(left); run(c, 0.4, left);
    expect([c.shots.length, c.stun, c.foes[0]!.hp]).toEqual([0, 0, 1]);
  });
});
describe('enemigos a distancia', () => {
  const h: Hero = { x: 450, y: 0, facing: -1 };
  /** Avanza hasta que el enemigo dispara. */
  const shoot = (y = 0) => { const { c } = fresh(), hero = { ...h, y }; Object.assign(c, { nextFoe: 99, nextShot: 99 }); c.addFoe(-40, 'pipera'); for (let i = 0; i < 400 && !c.shots.length; i++) c.tick(0.02, hero); return c; };
  test('se paran lejos, disparan y aciertan a quien no hace nada', () => {
    const c = shoot(); expect(Math.abs(c.foes[0]!.x - h.x)).toBeGreaterThan(300);
    let hurt = false; for (let i = 0; i < 150; i++) { c.tick(0.02, h); hurt ||= c.stun > 0; } expect(hurt).toBe(true);
  });
  test('apuntan en diagonal hacia arriba si estás en el aire', () => {
    expect(shoot(0).shots[0]!.vy).toBeLessThan(0); expect(shoot(110).shots[0]!.vy).toBeGreaterThan(0);
  });
  test('un golpe a tiempo les devuelve el disparo y los tumba', () => {
    const c = shoot(), id = c.foes[0]!.id; while (c.shots[0]!.x < h.x - 80) c.tick(0.02, h);
    c.punch(h); expect(c.shots[0]!.mine).toBe(true); run(c, 0.8, h); expect(c.foes.some((f) => f.id === id)).toBe(false);
  });
  test('el salto del héroe da margen para esquivar', () => {
    const c = shoot(), s = c.shots[0]!; while (s.x < h.x - 80) c.tick(0.02, h);
    // Mismo salto que en la escena: 660 px/s y gravedad 1900.
    let y = 0.01, vy = 660; while (y > 0) { y += vy * 0.02; vy -= 38; c.tick(0.02, { ...h, y: Math.max(0, y) }); expect(c.stun).toBe(0); }
  });
});
test('los enemigos y los obstáculos entran siempre por la izquierda y solo hay un tirador a la vez', () => {
  for (let s = 0; s < 40; s++) {
    const { c } = fresh('gala', s), seen = new Set<number>(), h = { x: 640, y: 200, facing: 1 };
    while (!c.done) { c.tick(0.02, h); for (const f of c.foes) if (!seen.has(f.id)) { seen.add(f.id); expect(f.x).toBeLessThan(0); } for (const k of c.shots) if (!k.mine) expect(k.vx).toBeGreaterThan(0); expect(c.foes.filter((f) => R.ranged[f.kind]).length).toBeLessThan(2); }
  }
});
test('un obstáculo avisa antes de entrar y da tiempo a reaccionar', () => {
  const { c } = quiet(); c.aimShot(); let t = 0; while (c.stun === 0) { c.tick(0.02, near); t += 0.02; }
  expect(t).toBeGreaterThan(R.shot.aim + 0.2);
});
test('un disparo diagonal que pasa por encima no daña al objetivo', () => {
  const { c } = fresh(); c.addShot(); Object.assign(c.shots[0]!, { x: 690, y: 400, vx: 300, vy: 50, owner: 99 }); run(c, 0.2); expect(c.hp).toBe(c.maxHp);
});
test('un tiro devuelto por alto no tumba a quien queda debajo', () => {
  const { c } = quiet(), h = { x: 600, y: 0, facing: 1 }; c.addFoe(400); c.addShot(); Object.assign(c.shots[0]!, { x: 500, y: 300, vx: -600, vy: 0, owner: 99, mine: true }); run(c, 0.4, h); expect(c.foes.length).toBe(1);
});
test('un tirador dispara aunque el héroe esté en el borde izquierdo', () => {
  const { c } = quiet(), h = { x: 30, y: 0, facing: 1 }; c.addFoe(-40, 'pipera'); run(c, 3, h); expect(c.drain().some((e) => e.t === 'shot')).toBe(true);
});
test('tras el golpe final no se cobra nada más', () => {
  const { r, c } = fresh(); c.hp = 1; for (const x of [690, 691]) Object.assign(c.addFoe(x), { state: 'flung', dir: 1 }); run(c, 0.1);
  expect(r.destroyed).toBe(1); expect(c.drain().filter((e) => e.t === 'thrown').length).toBe(1);
});
test('hay una nota por cada nivel de sellos', () => { expect([GRADES.length, R.burst.length] as number[]).toEqual([R.maxMarks + 1, R.maxMarks + 1]); expect(FIELD.front).toBeGreaterThan(FIELD.right); });
test('el GOTY va protegido hasta que le tiras algo', () => {
  const { c } = fresh('gala'); expect(c.shielded).toBe(true);
  c.addShot().x = 600; c.punch({ ...near, facing: -1, low: true }); run(c, 0.3); expect(c.shielded).toBe(false);
});
test('nunca hay vida negativa y la destrucción se cobra una vez', () => {
  const { r, c } = fresh(); c.hp = 3; c.punch(near);
  const s = r.score; c.punch(near); c.marks = 5; c.special(near); run(c, 1);
  expect([c.hp, r.destroyed, r.score]).toEqual([0, 1, s]);
});
describe('barra de especial', () => {
  test('Sasel cuesta dos cargas, no gasta reloj y se puede repetir si se paga', () => {
    const { r, c } = fresh(); r.power = 300; c.time = 0.5; expect(c.invoke()).toBe(true); expect([c.maxHp - c.hp, c.time, c.charges, c.invoke()]).toEqual([R.saselDmg, 0.5, 1, false]);
    r.power = 200; expect(c.invoke()).toBe(true);
  });
  test('ni Phil ni Sasel salen aturdido o tras fallar un gancho', () => {
    const { r, c } = fresh(); r.power = 300; c.addShot().x = near.x; c.tick(0.02, near); expect([c.stun > 0, c.useSuper(), c.invoke()]).toEqual([true, false, false]); run(c, R.stun + 0.1);
    c.shoryu({ ...near, facing: -1 }); expect([c.useSuper(), c.invoke(), r.power]).toEqual([false, false, 300]); run(c, R.shoryu.miss); expect(c.useSuper()).toBe(true);
  });
  test('Phil cuesta una carga', () => { const { r, c } = fresh(); r.power = 99; expect(c.useSuper()).toBe(false); r.power = 250; expect(c.useSuper()).toBe(true); expect([c.maxHp - c.hp, r.power]).toEqual([R.philDmg, 150]); });
  test('la tormenta de Sasel sigue pegando al objetivo, a los enemigos y a los proyectiles, y luego acaba', () => {
    const { r, c } = fresh(), h = { x: 300, y: 400, facing: 1 }, S = R.storm; Object.assign(c, { nextFoe: 99, nextShot: 99, drops: [], guestCame: true }); r.power = 200; c.invoke(); const hp = c.hp;
    c.addFoe(400); c.addFoe(100); c.addShot(); run(c, S.every + 0.05, h); expect([c.foes.map((f) => f.x < 200), c.shots.length, hp - c.hp]).toEqual([[true], 0, S.dmg]);
    run(c, S.every, h); expect(c.foes.length).toBe(0); run(c, S.time, h); const left = c.hp; expect(hp - left).toBe((S.dmg * S.time) / S.every); run(c, 2, h); expect([c.hp, c.storm <= 0]).toEqual([left, true]);
  });
  test('en la gala los rayos pegan menos y no borran las notas', () => { const r = only('gala', 1); r.power = 200; const c = new Combat(r); Object.assign(c, { nextFoe: 99, nextShot: 99, drops: [], guestCame: true, finales: [] }); c.invoke(); const hp = c.hp; c.addShot('nota'); run(c, R.storm.every + 0.05, { x: 640, y: 400, facing: 1 }); expect([hp - c.hp, c.shots.length]).toEqual([R.storm.gala, 1]); });
  test('un rayo de la tormenta puede ganar la fase', () => { const { r, c } = fresh(); r.power = 200; c.invoke(); c.hp = 1; run(c, R.storm.every + 0.05, { x: 300, y: 400, facing: 1 }); expect([c.done, r.phases[0]?.won]).toEqual([true, true]); });
  test('Sasel pega más que dos Phils pero no gana de golpe en ninguna dificultad', () => {
    expect(R.saselDmg + (R.storm.dmg * R.storm.time) / R.storm.every).toBeGreaterThan(2 * R.philDmg * 1.5);
    for (const d of DIFFICULTIES) for (const s of [...STAGES, GALA]) { const r = only(s.id, 1, d); r.power = 300; const c = new Combat(r); c.invoke(); expect(c.hp).toBeGreaterThan(0); }
  });
  test('avisa al completar cada carga, tiene tope y se vacía en la fase siguiente', () => {
    const { r, c } = fresh(); r.power = 99; c.punch(near); expect(c.drain().filter((e) => e.t === 'charged')).toEqual([{ t: 'charged', n: 1 }]);
    r.power = 199; hit(c); expect([r.power, c.charges]).toEqual([200, 2]); const next = new Run(1); next.power = 200; expect([next.advance(), next.power]).toEqual([true, 0]);
  });
  test('en MUY TÉCNICO carga más despacio', () => { const power = (d: (typeof DIFFICULTIES)[number]) => { const r = only('prensa', 1, d); new Combat(r).punch(near); return r.power; }; expect(power(DIFFICULTIES[2]) / power(DIFFICULTIES[1])).toBeCloseTo(DIFFICULTIES[2].charge); expect(DIFFICULTIES[2].charge).toBeLessThan(1); });
  test('los gritos y las notas aguantan a Phil, a Sasel y a su tormenta', () => {
    for (const art of ['grito', 'nota', 'mando']) for (const act of ['useSuper', 'invoke'] as const) { const { r, c } = fresh(); Object.assign(c, { nextFoe: 99, nextShot: 99, drops: [], guestCame: true }); r.power = 200; c.addShot(art); expect(c[act]()).toBe(true); if (act === 'invoke') run(c, R.storm.every + 0.05, { x: 640, y: 400, facing: 1 }); expect(c.shots.length).toBe(art === 'mando' ? 0 : 1); }
  });
});
describe('combo y nota', () => {
  test('tras el ULTRAGOTY la cadena sigue sin dar más daño y se pierde con los sellos', () => {
    const { c } = quiet(); for (let i = 0; i < 9; i++) hit(c); expect([c.marks, c.extra]).toEqual([6, 3]);
    expect(c.drain().flatMap((e) => (e.t === 'grade' ? [[e.n, e.extra]] : [])).slice(-2)).toEqual([[6, 2], [6, 3]]);
    c.special(near); run(c, 0.3); expect([c.marks, c.extra]).toEqual([0, 0]); expect(c.drain().find((e) => e.t === 'burst')).toMatchObject({ dmg: R.burst[6] });
    const b = fresh().c; b.marks = 6; b.extra = 4; b.addShot().x = near.x; b.tick(0.02, near); expect([b.marks, b.extra]).toEqual([0, 0]);
  });
  test('el combo caduca si se deja de pegar y el máximo se conserva', () => {
    const { c } = quiet(); for (let i = 0; i < 4; i++) hit(c); expect(c.combo).toBe(4); run(c, R.comboWait + 0.1); expect([c.combo, c.stats.maxCombo]).toEqual([0, 4]);
  });
});
describe('nota de la fase', () => {
  test('al ganar se apunta una vez, con las medidas y los puntos de la fase', () => {
    const r = new Run(1); r.score = 500; const c = new Combat(r); c.time = 30; Object.assign(c, { hp: 3, lowest: 3 }); c.punch(near); run(c, 1); c.punch(near);
    expect(r.phases.length).toBe(1); const p = r.phases[0]!;
    expect([p.stage, p.won, p.stats, p.points, r.over]).toEqual(['prensa', true, { time: 10, maxCombo: 1, dealt: 3, hurt: 0 }, r.score - 500, false]);
    expect(p.points).toBeGreaterThanOrEqual(R.pts.grade[p.grade]!);
  });
  test('agotar el tiempo acaba la partida con la fase a cero', () => {
    const { r, c } = fresh(); run(c, 60, { ...near, x: 100 }); expect([r.over, r.phases.length, r.phases[0]!.won, r.phases[0]!.grade, r.phases[0]!.stats.time]).toEqual([true, 1, false, 0, R.time]);
    expect(r.phases[0]!.stats.hurt).toBeGreaterThan(0);
  });
  test('el daño a los enemigos también cuenta', () => {
    const { c } = quiet(), h = { x: 400, y: 0, facing: 1 }; c.addFoe(460); c.punch(h); expect(c.stats.dealt).toBe(R.foe.hp * R.foe.worth);
  });
  test('el entrenamiento no apunta fases', () => { const { r, c } = quiet(); run(c, 60); expect([r.phases.length, r.over]).toEqual([0, false]); });
});
test('acertar la porra multiplica la puntuación una sola vez', () => {
  const r = new Run(1); r.score = 1000; r.bet = r.winner; expect([r.settle(), r.settle(), r.score]).toEqual([1250, 1250, 1250]);
  const f = new Run(1); f.score = 1000; f.bet = f.candidates.find((k) => k !== f.winner)!; expect(f.settle()).toBe(1000);
});
describe('objetos que caen', () => {
  const taken = (kind: PickupId, stage: StageId = 'prensa') => { const g = fresh(stage), far = { x: 300, y: 0, facing: 1 }; Object.assign(g.c, { nextFoe: 99, nextShot: 99, drops: [] }); g.c.drop(kind, 300); run(g.c, 1.5, far); return { ...g, far }; };
  test('caen dos o tres por fase, al alcance, y siempre los mismos con la misma semilla', () => {
    const drops = (seed: number) => { const { c } = fresh('prensa', seed), seen = new Map<number, string>(), h = { x: 30, y: 300, facing: 1 }; while (!c.done) { c.tick(0.02, h); for (const p of c.pickups) seen.set(p.id, `${p.kind} ${p.x}`); } return [...seen.values()]; };
    for (let s = 0; s < 40; s++) { const d = drops(s); expect([2, 3]).toContain(d.length); expect(drops(s)).toEqual(d); for (const k of d) { const x = Number(k.split(' ')[1]); expect(x > FIELD.left && x < FIELD.right).toBe(true); } }
  });
  test('desaparecen solos y se pueden saltar', () => {
    const { c } = quiet(); c.drop('pobre', 300); run(c, 1.6, { x: 100, y: 0, facing: 1 }); expect(c.pickups[0]!.y).toBe(0);
    run(c, 0.4, { x: 300, y: 90, facing: 1 }); expect([c.pickups.length, c.effects.length]).toEqual([1, 0]);
    run(c, R.pickup.stay, { x: 100, y: 0, facing: 1 }); expect(c.pickups.length).toBe(0);
  });
  test('el efecto caduca', () => { const { c, far } = taken('dia1'); expect(c.effects.map((e) => e.kind)).toEqual(['dia1']); run(c, R.pickup.effect, far); expect(c.effects).toEqual([]); });
  test('la explicación sale de las reglas', () => {
    expect((Object.keys(PICKUPS) as PickupId[]).map(explain)).toEqual(['LA BARRA CARGA X3 (8 s)', 'DAÑO 40 % MENOS SALVO ULTRA 2, PUNTOS X2 (8 s)', 'LA BARRA CARGA UN 70 % MENOS (8 s)', 'PIPEROS Y OBSTÁCULOS X2, PUNTOS X1,5 (8 s)', 'BORRA TIROS ENEMIGOS Y ATURDE 3 s']);
  });
  test('DÍA 1 carga más la barra y POBRE PASS menos', () => {
    const sup = (k?: PickupId) => { const { c } = k ? taken(k) : fresh(); c.punch(near); return c.run.power; };
    expect(sup('dia1')).toBeGreaterThan(sup() * 2); expect(sup('pobre')).toBeLessThan(sup() / 2);
  });
  test('PS5 PRO aguanta más y puntúa doble', () => {
    const { r, c } = taken('pro'); c.marks = 6; c.special(near); run(c, 0.3); const dmg = Math.round(R.burst[6]! * 0.6);
    expect([c.maxHp - c.hp, r.score]).toEqual([dmg, Math.round(dmg * R.pts.hp * 2)]);
  });
  test('a Sasel le da igual que el objetivo aguante más', () => { const { r, c } = taken('pro'); r.power = 200; c.invoke(); expect(c.maxHp - c.hp).toBe(R.saselDmg); });
  test('SAN FROILÁN trae más piperos', () => {
    const count = (k?: PickupId) => { const { c } = k ? taken(k) : fresh(), ids = new Set<number>(); c.effects.forEach((e) => (e.left = 8)); if (!k) Object.assign(c, { nextFoe: 99, nextShot: 99, drops: [] }); for (let t = 0; t < 7; t += 0.02) { c.tick(0.02, { x: 300, y: 300, facing: 1 }); for (const f of c.foes) { ids.add(f.id); if (k) expect(f.kind).toBe('pipero'); } c.foes = []; if (!k && t === 0) Object.assign(c, { nextFoe: 0.3 }); } return ids.size; };
    expect(count('sanfroilan')).toBeGreaterThan(count());
  });
  test('SIN CHUSMA limpia los proyectiles y aturde tres segundos, pero siguen llegando enemigos', () => {
    const { c } = fresh(), h = { x: 300, y: 0, facing: 1 }; Object.assign(c, { nextFoe: 2, nextShot: 99, drops: [] }); c.addFoe(500); c.addShot().x = 100; c.drop('chusma', 300).y = 0;
    c.tick(0.02, h); expect([c.shots.length, c.foes[0]!.state]).toEqual([0, 'dazed']); run(c, 2.8, h); expect([c.foes[0]!.state, c.foes.length]).toEqual(['dazed', 2]); run(c, 0.3, h); expect(c.foes[0]!.state).not.toBe('dazed');
  });
  test('SIN CHUSMA cancela también el disparo ya anunciado', () => {
    const { c } = quiet(), h = { x: 300, y: 0, facing: 1 }; c.aimShot(); c.aiming = 0.01; c.drop('chusma', 300).y = 0; run(c, 0.2, h); expect(c.shots.length).toBe(0);
  });
});
describe('especiales', () => {
  const meet = (kind: GuestKind, x: number) => { const { c } = quiet(); return { c, f: c.addFoe(x, kind) }; };
  const until = (c: Combat, h: Hero, ok: () => boolean) => { let t = 0; while (!ok() && t < 12) { c.tick(0.02, h); t += 0.02; } expect(ok()).toBe(true); return t; };
  test('entra uno por fase al romper el primer tramo', () => {
    ALL.forEach((s) => { const { c } = fresh(s.id); c.shielded = false; c.hp = c.segHp * 2 + 1; c.punch(near); expect(c.foes.map((f) => f.kind)).toEqual([s.guest]); c.foes = []; c.hp = c.segHp + 1; run(c, 0.5); c.foes = []; c.punch(near); expect(c.foes.length).toBe(0); });
  });
  test('aguantan varios golpes y hacen mucho daño al estamparse', () => {
    for (const s of ALL) { const { c } = fresh(), h = { x: 500, y: 0, facing: 1 }, f = c.addFoe(560, s.guest); Object.assign(c, { nextFoe: 99, nextShot: 99, drops: [] }); let n = 0; while (f.state !== 'flung') { f.x = 560; f.state = 'rest'; f.left = 9; run(c, 0.46, h); c.punch(h); n++; } expect(n).toBeGreaterThan(3); run(c, 0.4, h); expect(c.maxHp - c.hp).toBe(R.kinds[s.guest].dmg); }
  });
  test('el director se cubre de los golpes flojos y el fuerte le abre la guardia', () => {
    const { c, f } = meet('director', 340), h = { x: 400, y: 0, facing: -1 }; until(c, h, () => f.state === 'guard'); c.punch(h); expect([f.hp, f.state]).toEqual([R.guests.director.hp, 'guard']);
    c.punch({ ...h, y: 60 }); run(c, 0.3, h); c.punch({ ...h, y: 60 }); expect([f.hp, f.state]).toEqual([R.guests.director.hp - 2, 'dazed']);
  });
  test('el golpe del director avisa, aturde más y se puede saltar', () => {
    const go = (y: number) => { const { c, f } = meet('director', 340); until(c, { x: 400, y: 0, facing: 1 }, () => f.state === 'windup'); expect(f.left).toBeGreaterThan(0.7); const h = { x: 400, y, facing: 1 }; let max = 0; until(c, h, () => { max = Math.max(max, c.stun); return f.state === 'rest'; }); return max; };
    expect(go(90)).toBe(0); expect(go(0)).toBeGreaterThan(R.stun);
  });
  test('el comercial lanza una ráfaga en arco que acierta a quien no se mueve', () => {
    const go = (step: number) => { const { c, f } = meet('comercial', 100), h: Hero = { x: 400, y: 0, facing: 1 }; until(c, h, () => c.shots.length > 0); for (let t = 0; t < 2.2; t += 0.02) { c.tick(0.02, h); h.x += step; } expect(f.ammo).toBe(0); return c.stats.hurt; };
    expect(go(0)).toBeGreaterThan(0); expect(go(2)).toBe(0);
  });
  test('el destello del galán solo aturde a quien lo mira desde el suelo', () => {
    const go = (facing: number, y: number) => { const { c, f } = meet('galan', 100), h = { x: 400, y, facing }; const t = until(c, h, () => f.state === 'rest'); expect(t).toBeGreaterThan(R.guests.galan.windup); return c.stun > 0; };
    expect([go(-1, 0), go(1, 0), go(-1, 60)]).toEqual([true, false, false]);
  });
  test('el destello no llega a quien se ha alejado durante la pose', () => {
    const { c, f } = meet('galan', 100), h = { x: 400, y: 0, facing: -1 }; until(c, h, () => f.state === 'pose'); h.x = f.x + R.guests.galan.range + 20; until(c, h, () => f.state === 'rest'); expect(c.stats.hurt).toBe(0);
  });
  test('la ráfaga del comercial no acierta mientras sube, aunque salga pegada al héroe', () => {
    const { c, f } = meet('comercial', 100), h = { x: 400, y: 0, facing: 1 }; until(c, h, () => f.state === 'windup'); h.x = f.x + 45; until(c, h, () => c.shots.length > 0);
    expect(c.stats.hurt).toBe(0); until(c, h, () => c.stats.hurt > 0);
  });
  test('después del destello el galán tira un beso que se puede devolver', () => {
    const { c, f } = meet('galan', 100), h = { x: 400, y: 0, facing: 1 }; until(c, h, () => c.shots.length > 0); expect(c.shots[0]!.art).toBe('beso'); until(c, h, () => c.shots[0]!.x > 320);
    c.punch({ ...h, facing: -1 }); run(c, 0.6, h); expect(f.hp).toBe(R.guests.galan.hp - R.foe.hp);
  });
});
describe('fase de bonus', () => {
  const pc = (power = 0) => { const { r, c } = fresh('bonus'); r.power = power; return { r, c }; };
  test('no entra nadie, no se puede perder y no toca la nota', () => {
    const { r, c } = pc(); const seen: string[] = []; while (!c.done) { c.tick(0.02, { ...near, x: 200 }); seen.push(...c.drain().map((e) => e.t)); }
    expect(seen).toEqual(['timeout']); expect([r.over, r.phases.length, r.score, r.bonus!.perfect, r.bonus!.broken]).toEqual([false, 0, 0, false, 0]); expect(c.stats.time).toBeCloseTo(R.bonus.time, 1);
  });
  test('reventarlo da el perfect y los segundos que sobran', () => {
    const { r, c } = pc(); run(c, 5); Object.assign(c, { hp: 1, lowest: 1 }); const before = r.score; hit(c); expect(c.done).toBe(true);
    const b = r.bonus!; expect([b.perfect, b.broken, b.points]).toEqual([true, 1, r.score]); expect(r.score - before).toBe(Math.round(0.5 * 1) + Math.round(R.bonus.perfect + b.left * R.bonus.second));
  });
  test('la barra se gasta y se llena, y los movimientos no dan puntos', () => {
    const { r, c } = pc(150); for (let i = 0; i < 4; i++) hit(c); run(c, 0.7); const before = r.score; c.marks = 0; c.special(near, true); run(c, 0.5); expect(r.power).toBeGreaterThan(150); r.power = 150; expect(r.score - before).toBe(R.orb.chip * R.pts.hp);
    c.useSuper(); expect([r.power, c.maxHp - c.hp >= R.philDmg]).toEqual([50, true]);
  });
  test('la partida sigue después y la nota final solo cuenta las tres fases', () => {
    const r = new Run(1); expect(STAGES.map((s) => s.id)).toEqual(['prensa', 'consola', 'bonus', 'remake']); let n = 0; while (r.advance()) n++; expect(n).toBe(3);
    expect(r.graded.map((s) => s.id)).toEqual(['prensa', 'consola', 'remake']);
  });
});
test('la nota final es la media de las fases con nota de esa partida, sin la secreta', () => {
  const played = (ids: StageId[], grades: [PhaseId, number][]) => { const r = new Run(1, DIFFICULTIES[1], ids.map((id) => [...STAGES, GALA].find((s) => s.id === id)!)); for (const [stage, grade] of grades) r.phases.push({ stage, grade, won: true, points: 0, stats: { time: 0, maxCombo: 0, dealt: 0, hurt: 0 }, grades: { time: 0, maxCombo: 0, dealt: 0, hurt: 0 } }); return r.grade; };
  expect(played(['remake'], [['remake', 6]])).toBe(6); expect(played(['prensa', 'consola', 'bonus', 'remake', 'gala'], [['prensa', 4], ['consola', 4], ['remake', 4]])).toBe(4); expect(played(['prensa', 'consola', 'bonus', 'remake'], [['prensa', 6]])).toBe(1);
  expect(played(['prensa', 'consola', 'remake'], [['prensa', 6], ['consola', 6], ['remake', 2]])).toBe(3);
});
describe('fase secreta', () => {
  /** Partida que acaba de ganar la última fase con esa nota en todas. */
  const beaten = (grade: number, hit = false, d: (typeof DIFFICULTIES)[number] = DIFFICULTIES[1]) => { const r = new Run(1, d); for (const s of r.graded) r.phases.push({ stage: s.id, grade, won: true, points: 0, stats: { time: 0, maxCombo: 0, dealt: 0, hurt: 0 }, grades: { time: 0, maxCombo: 0, dealt: 0, hurt: 0 } }); r.stageIndex = r.stages.length - 1; r.score = 3000; r.bet = r.candidates.find((k) => (k === r.winner) === hit)!; return r; };
  const gala = (r = beaten(4)) => { r.addGala(); r.advance(); return { r, c: new Combat(r) }; };
  test('sale con un 7/10, con un 5.8/10 y la porra acertada, o a la tercera partida ganada', () => {
    expect([3, 4, 5, 6].map((g) => beaten(g).deserves(1))).toEqual([true, true, true, true]);
    expect([beaten(2).deserves(1), beaten(2, true).deserves(1), beaten(1, true).deserves(1)]).toEqual([false, true, false]);
    expect([1, 2, 3, 4].map((n) => beaten(0).deserves(n))).toEqual([false, false, true, true]); expect(SECRET.runs).toBe(3);
  });
  test('no sale a medias, tras perder ni dos veces', () => {
    const half = beaten(6); half.phases.pop(); const lost = beaten(6); lost.over = true; const twice = gala().r; twice.gala = { won: false, points: 0 };
    expect([half.deserves(9), lost.deserves(9), twice.deserves(9)]).toEqual([false, false, false]);
  });
  test('perderla no acaba la partida ni quita puntos ni nota', () => {
    const { r, c } = gala(), before = [r.grade, r.graded.length]; run(c, 60);
    expect([c.done, r.over, r.gala!.won, r.phases.length, r.grade, r.graded.length]).toEqual([true, false, false, 3, ...before] as (number | boolean)[]); expect(r.score).toBeGreaterThanOrEqual(3000); expect(r.advance()).toBe(false);
  });
  test('ganarla suma el premio una vez y no cambia la nota', () => {
    const { r, c } = gala(); r.power = 300; c.hp = 1; c.punch(near); c.punch(near);
    expect([r.gala!.won, r.over, r.phases.length, r.grade]).toEqual([true, false, 3, 4]); expect(r.score).toBeGreaterThanOrEqual(3000 + R.host.prize); expect(r.gala!.points).toBe(r.score - 3000);
  });
  /** La gala sin enemigos ni objetos, y con el turno que se pida a punto de empezar. */
  const show = (finale: boolean, d: (typeof DIFFICULTIES)[number] = DIFFICULTIES[1]) => { const g = gala(beaten(4, false, d)); Object.assign(g.c, { nextFoe: 999, drops: [], guestCame: true, nextShot: finale ? 999 : 0, finales: finale ? [0] : [] }); return g.c; };
  test('levanta el brazo y entran un anuncio alto y otro por el suelo, de uno en uno', () => {
    const c = show(false), h: Hero = { x: 640, y: 400, facing: 1 }, seen: [number, string][] = []; let t = 0, id = 0; run(c, 0.1, h); expect(c.act?.kind).toBe('premiere'); expect(c.shots.length).toBe(0);
    for (; t < 3.2; t += STEP) { c.tick(STEP, h); for (const s of c.shots) if (s.id > id) { id = s.id; seen.push([t, s.art]); } }
    expect(seen.map(([, a]) => a).sort()).toEqual(['av_anuncio', 'av_premiere']); expect(seen[0]![0]).toBeGreaterThan(R.host.premiere); expect(seen[1]![0] - seen[0]![0]).toBeGreaterThan(R.shot.aim);
  });
  test('devolver el anuncio del suelo con la patada abre el escudo', () => {
    const c = show(false); c.act = undefined; Object.assign(c, { nextShot: 999 }); expect(c.shielded).toBe(true); c.addShot('av_anuncio').x = 560; c.punch({ ...near, facing: -1, low: true }); run(c, 0.4, { ...near, y: 400 }); expect(c.shielded).toBe(false);
  });
  test('las notas ni se golpean ni frenan un orbe ni dañan al objetivo', () => {
    const c = show(true); Object.assign(c, { finales: [] }); const n = c.addShot('nota'); n.x = 560; c.punch({ ...near, facing: -1, low: true }); c.special({ ...near, facing: -1 }); run(c, 0.1, { ...near, y: 400 }); expect(n.mine).toBe(false); expect(c.shots).toContain(n);
    const hp = c.hp; run(c, 1, { ...near, y: 400 }); expect([c.shots.length, c.hp]).toEqual([0, hp]);
  });
  test('mientras manda terminar, los enemigos escuchan y no llega nadie más', () => {
    const c = show(true), h: Hero = { x: 640, y: 400, facing: 1 }, f = c.addFoe(300); run(c, 0.1, h); expect(c.act?.kind).toBe('finale'); const x = f.x; Object.assign(c, { nextFoe: 0 }); run(c, 3, h); expect([f.x, f.state, c.foes.length]).toEqual([x, 'walk', 1]); run(c, 5, h); expect(c.act).toBeUndefined(); expect(f.x).toBeGreaterThan(x);
  });
  test('todas las notas se esquivan desde cualquier sitio atendiendo al aviso', () => {
    for (const d of DIFFICULTIES) for (let seed = 0; seed < 12; seed++) for (const x of [30, 120, 300, 500, 650]) {
      const c = show(true, d), h: Hero = { x, y: 0, facing: 1 }, due: [number, number][] = []; Object.assign(c.run, { rng: makeRng(seed) }); let vy = 0;
      for (let t = 0; t < 10; t += STEP) {
        c.tick(STEP, h); for (const e of c.drain()) if (e.t === 'aim') due.push([t + (R.shot.aim + (x - R.shot.from) / R.host.speed) / d.tempo, e.y]);
        if (h.y > 0) { h.y = Math.max(0, h.y + vy * STEP); vy -= 1900 * STEP; }
        const next = due.find(([at]) => at > t - 0.15); h.low = !h.y && !!next && next[1] > 100 && next[0] - t < 0.3; if (next && next[1] < 100 && !h.y && next[0] - t < 0.3 && next[0] > t) { vy = 660; h.y = 0.01; }
      }
      expect([d.id, seed, x, due.length, c.stats.hurt]).toEqual([d.id, seed, x, 4, 0]);
    }
  });
  test('nunca coinciden las notas, los anuncios y el beso del galán', () => {
    for (let seed = 0; seed < 25; seed++) {
      const { r, c } = gala(); Object.assign(r, { rng: makeRng(seed) }); const h: Hero = { x: 500, y: 0, facing: 1 }; c.addFoe(100, 'galan'); Object.assign(c, { drops: [] });
      while (!c.done) { c.tick(STEP, h); c.stun = c.safe = 0; const kinds = new Set(c.shots.filter((s) => !s.mine).map((s) => (s.art === 'nota' || s.art === 'beso' ? s.art : 'anuncio'))); expect(kinds.size).toBeLessThan(2); }
    }
  });
});
describe('presentación', () => {
  const calm = (seed = 1) => { const f = fresh('remake', seed); Object.assign(f.c, { nextFoe: 999, drops: [], guestCame: true }); return f; };
  test('un REMASTER devuelto vuelve una sola vez, como REMAKE y por lo alto', () => {
    const { c } = calm(), h: Hero = { x: 400, y: 0, facing: -1, low: true }, seen: [string, number][] = []; Object.assign(c, { nextShot: 999 }); c.addShot('av_remaster').x = 290; c.punch(h);
    for (let t = 0; t < 8; t += 0.02) { c.tick(0.02, h); for (const e of c.drain()) if (e.t === 'shot') { const s = c.shots.find((k) => k.id === e.id)!; seen.push([s.art, s.y]); } const s = c.shots.find((k) => !k.mine); h.low = s?.art !== 'av_remake'; if (s?.art === 'av_remake' && s.x > 330) c.punch(h); }
    expect(seen).toEqual([['av_remaster', R.shot.y], ['av_remake', R.shot.high]]); expect(c.stats.hurt).toBe(0);
  });
  test('de espaldas no se devuelve ningún anuncio, por ancho que sea', () => {
    for (const art of ['av_10', 'av_remake']) for (let x = 440; x < 560; x += 8) { const { c } = calm(); Object.assign(c, { nextShot: 999 }); c.addShot(art).x = x; for (let t = 0; t < 1; t += STEP) { c.punch(near); c.tick(STEP, near); } expect([art, x, c.stats.hurt, c.drain().some((e) => e.t === 'returned')]).toEqual([art, x, 1, false]); }
  });
  test('uno esquivado no vuelve', () => { const { c } = calm(); Object.assign(c, { nextShot: 999 }); c.addShot('av_remaster').x = 420; run(c, 6, { x: 400, y: 200, facing: 1 }); expect([c.shots.length, c.aiming, c.stats.hurt]).toEqual([0, 0, 0]); });
  test('los anuncios entran de uno en uno, y quien salta los bajos y se agacha ante los altos no recibe ninguno', () => {
    for (let seed = 0; seed < 60; seed++) for (const d of DIFFICULTIES) {
      const c = new Combat(only('remake', seed, d)), h: Hero = { x: 200, y: 0, facing: 1 }; Object.assign(c, { nextFoe: 999, drops: [], guestCame: true, again: false }); let vy = 0, last = -9, clock = 0; const gaps: number[] = [];
      while (!c.done && clock < 38) {
        c.tick(0.02, h); clock += 0.02; for (const e of c.drain()) if (e.t === 'shot') { gaps.push(clock - last); last = clock; }
        // Cada anuncio esquivado se trata como devuelto, para que haya también secuelas.
        for (const s of c.shots) if (!s.mine && s.x > h.x + 40) Object.assign(s, { mine: true, over: s.x });
        if (h.y > 0) { h.y = Math.max(0, h.y + vy * 0.02); vy -= 1900 * 0.02; }
        const s = c.shots.find((k) => !k.mine && h.x - k.x > -50 && h.x - k.x < 110); h.low = !!s && ALOFT.includes(s.art); if (s && !h.low && h.y === 0 && s.x < h.x) { vy = 660; h.y = 0.01; }
      }
      expect(Math.min(...gaps)).toBeGreaterThan((R.shot.aim + R.shot.lull) / d.tempo - 0.05); expect([seed, d.id, c.stats.hurt]).toEqual([seed, d.id, 0]);
    }
  });
  test('cada golpe recibido devuelve vida a la presentación, sin rehacer el tramo roto', () => {
    const { c } = calm(); Object.assign(c, { nextShot: 999 }); const eat = () => { c.addShot('av_remaster').x = 630; run(c, 1.2); return c.drain().flatMap((e) => (e.t === 'hype' ? [e.hp] : [])); };
    expect(eat()).toEqual([]); c.hp = c.segHp * 2 - 100; expect(eat()).toEqual([35]); expect(c.hp).toBe(c.segHp * 2 - 65); c.hp = c.segHp * 2 - 10; expect(eat()).toEqual([10]); expect(c.segmentsLeft).toBe(2);
  });
  test('quitar otra vez la vida que dio el hype no da puntos ni cuenta como daño', () => {
    const { r, c } = calm(); Object.assign(c, { nextShot: 999 }); hit(c); const lowest = c.hp; c.addShot('av_remaster').x = 630; run(c, 1.2); const healed = c.hp - lowest; expect(healed).toBeGreaterThan(0);
    const before = { score: r.score, dealt: c.stats.dealt }; while (c.hp > lowest) hit(c); const fresh = lowest - c.hp;
    expect(c.stats.dealt - before.dealt).toBe(fresh); expect(r.score - before.score).toBeLessThanOrEqual(fresh * R.pts.hp + 1);
  });
  /** La envidiosa ya avisando, pegada al héroe. */
  const grab = (power: number, h: Hero = { x: 400, y: 0, facing: 1 }) => { const { r, c } = calm(); Object.assign(c, { nextShot: 999 }); r.power = power; const f = c.addFoe(h.x - 60, 'envidioso'); c.tick(0.02, h); expect([f.state, f.left > 0.8]).toEqual(['windup', true]); return { r, c, f, h }; };
  test('roba menos de una carga y, si nadie la para, se la lleva', () => {
    const { r, c, f, h } = grab(190); run(c, 1 / TEMPO, h); expect([f.state, r.power, c.stats.hurt]).toEqual(['flee', 190 - R.guests.envidioso.steal, 0]); expect(R.guests.envidioso.steal).toBeLessThanOrEqual(R.power.charge);
    run(c, 4 / TEMPO, h); expect([c.foes.length, r.power]).toEqual([0, 190 - R.guests.envidioso.steal]);
  });
  test('una carga a medias, por poca que sea, también se la lleva', () => { const { r, c, f, h } = grab(0.5); run(c, 1 / TEMPO, h); expect([f.state, f.loot, r.power, c.stats.hurt]).toEqual(['flee', 0.5, 0, 0]); });
  test('un golpe, un orbe o un especial devuelven lo robado', () => {
    const go = (act: (c: Combat, h: Hero) => unknown) => { const { r, c, f, h } = grab(190); run(c, 1.4 / TEMPO, h); expect(f.state).toBe('flee'); act(c, { x: f.x + 50, y: 0, facing: -1 }); run(c, 0.4, h); return r.power; };
    expect(go((c, h) => c.punch(h))).toBeGreaterThanOrEqual(190); expect(go((c, h) => c.special(h))).toBeGreaterThanOrEqual(190); expect(go((c, h) => c.shoryu(h))).toBeGreaterThanOrEqual(190); expect(go((c) => c.useSuper())).toBeGreaterThanOrEqual(90);
  });
  test('saltar o apartarse evita el agarrón, y con la barra vacía solo pega', () => {
    for (const move of [{ y: 90 }, { x: 520 }]) { const { r, c, h } = grab(190); Object.assign(h, move); run(c, 1.2, h); expect([r.power, c.stats.hurt]).toEqual([190, 0]); }
    const { r, c, h } = grab(0); run(c, 1.2, h); expect([r.power, c.stats.hurt]).toEqual([0, 1]);
  });
});
test('el entrenamiento no gasta reloj ni vida', () => {
  const { c } = quiet(); for (let i = 0; i < 6; i++) hit(c); run(c, 60);
  expect([c.time, c.hp, c.marks, c.done, c.foes.length]).toEqual([R.time, c.maxHp, 6, false, 0]);
});
test('el ritmo frena lo que va contra el héroe, pero no lo que él lanza', () => {
  const go = (tempo: number) => {
    const r = new Run(1, { ...DIFFICULTIES[1], tempo } as unknown as (typeof DIFFICULTIES)[number], [STAGES[0]!]), c = new Combat(r), h: Hero = { x: 640, y: 400, facing: 1 }; Object.assign(c, { nextFoe: 99, nextShot: 99, drops: [] });
    const f = c.addFoe(100), s = c.addShot(), own = c.addShot(), out = c.addFoe(100); Object.assign(own, { mine: true, over: 0, x: 0 }); Object.assign(out, { state: 'flung', dir: 1 }); c.aimShot(); run(c, 0.4, h);
    return { foe: f.x - 100, shot: s.x - R.shot.from, aim: R.shot.aim - c.aiming, own: own.x, out: out.x, time: c.time };
  };
  const slow = go(0.5), full = go(1); for (const k of ['foe', 'shot', 'aim'] as const) expect(slow[k]).toBeCloseTo(full[k] / 2, 5); for (const k of ['own', 'out', 'time'] as const) expect(slow[k]).toBeCloseTo(full[k], 5);
  expect(DIFFICULTIES.map((d) => Math.sign(d.tempo - 1))).toEqual([-1, -1, 1]);
});
test('en MUY TÉCNICO hay más variedad desde la primera fase y entra un segundo especial', () => {
  const kinds = (d: (typeof DIFFICULTIES)[number]) => { const seen = new Set<string>(); for (let s = 0; s < 20; s++) { const c = new Combat(only('prensa', s, d)); Object.assign(c, { guestCame: true }); for (let t = 0; t < 30; t += 0.02) { c.tick(0.02, { x: 640, y: 400, facing: 1 }); for (const f of c.foes) seen.add(f.kind); c.foes = []; } } return seen; };
  expect(kinds(DIFFICULTIES[1]).has('revendedor')).toBe(false); expect(['revendedor', 'ofendido'].every((k) => kinds(DIFFICULTIES[2]).has(k))).toBe(true);
  const guests = (d: (typeof DIFFICULTIES)[number]) => { const c = new Combat(only('prensa', 1, d)), out: string[] = []; for (const n of [2, 1]) { c.hp = c.segHp * n + 1; c.punch(near); out.push(...c.foes.map((f) => f.kind)); c.foes = []; run(c, 0.5); c.foes = []; } return out; };
  expect(guests(DIFFICULTIES[1])).toEqual(['director']); const two = guests(DIFFICULTIES[2]); expect([two.length, two[0], two[1] !== 'director']).toEqual([2, 'director', true]);
});
test('una partida nueva empieza limpia', () => {
  const b = fresh(); expect([b.r.score, b.r.power, b.c.marks, b.c.foes.length]).toEqual([0, 0, 0, 0]);
});

/** Jugador simulado. `gap` es cada cuánto decide y `aim` la frecuencia con la que ve venir el peligro. `keys` son los botones que usa: J golpe, K orbe, W gancho, L especiales, P solo Phil y C siempre agachado. Con `secret` juega también la gala, gane o pierda las demás. Sin reflejos (`aim` 0) aporrea los suyos por turnos, ya pegado al objetivo. */
function bot(seed: number, gap: number, aim: number, keys = 'JKWL', d: (typeof DIFFICULTIES)[number] = DIFFICULTIES[1], secret = false) {
  const r = new Run(seed * 7919 * 65537, d), rnd = makeRng(seed + 99), has = (k: string) => keys.includes(k), used = { orb: 0, shoryu: 0, low: 0, duck: 0, phil: 0, sasel: 0 };
  if (secret) r.addGala();
  for (let s = 0; s < r.stages.length && (secret || !r.over); s++) {
    r.stageIndex = s; r.power = 0; const c = new Combat(r), h: Hero = { x: aim ? 180 : 640, y: 0, facing: 1, low: has('C') }; let next = 0.5, clock = 0, vy = 0, duck = 0, turn = 0;
    const rise = () => { if (!c.shoryu(h)) return false; used.shoryu++; vy = R.shoryu.speed; h.y = 0.01; h.low = false; return true; };
    while (!c.done) {
      c.tick(STEP, h); clock += STEP; c.drain();
      // Misma gravedad que en la escena.
      if (h.y > 0) { h.y = Math.max(0, h.y + vy * STEP); vy -= 1900 * STEP; }
      if (duck > 0 && (duck -= STEP) <= 0) h.low = false;
      if (c.stun <= 0 && c.lag <= 0 && !h.low && h.x < 640) h.x += 300 * STEP;
      if (clock < next) continue;
      next = clock + gap * (0.8 + rnd() * 0.4); if (duck > 0) continue;
      h.facing = 1; h.low = has('C');
      if (!aim) { if (has('L') && !c.invoke()) c.useSuper(); const k = [...keys].filter((q) => 'JKW'.includes(q)); switch (k[turn++ % k.length]) { case 'K': if (c.special(h)) used.orb++; break; case 'W': rise(); break; default: c.punch(h); } continue; }
      const foe = c.foes.find((f) => f.state !== 'flung' && Math.abs(f.x - h.x) < 90), sniper = c.foes.find((f) => (R.ranged[f.kind] || f.kind === 'galan' || f.kind === 'comercial' || f.state === 'flee') && f.state !== 'flung');
      const shot = c.shots.find((k) => !k.mine && k.art !== 'nota' && Math.abs(k.x - h.x) < 105), high = shot && shot.y > R.body.crouch && !shot.gravity;
      // Las notas se ven venir de lejos y no se golpean.
      const note = c.shots.find((k) => k.art === 'nota' && h.x - k.x > 40 && h.x - k.x < 220);
      if (note && !h.y && rnd() < aim) { if (note.y > 100) { h.low = true; duck = 0.6; } else { vy = 660; h.y = 0.01; } }
      else if (has('P') && c.canPhil) { c.useSuper(); used.phil++; }
      else if (has('L') && c.canInvoke) { c.invoke(); used.sasel++; } else if (has('L') && c.canPhil && c.hp <= R.philDmg) { c.useSuper(); used.phil++; }
      else if (shot && rnd() < aim) {
        h.facing = shot.x < h.x ? -1 : 1;
        // Lo alto se esquiva la mitad de las veces y lo que va por el suelo pide patada.
        if (high && rnd() < 0.5) { h.low = true; duck = 0.45; used.duck++; } else { h.low = shot.y < R.body.fist; if (h.low) { duck = 0.2; used.low++; } c.punch(h); }
      }
      else if (has('K') && sniper && c.marks < 3 && rnd() < aim * 0.5) { h.facing = -1; if (c.special(h)) used.orb++; }
      else if (foe && rnd() < aim) { h.facing = foe.x < h.x ? -1 : 1; if (!(has('W') && isGuest(foe.kind) && rise())) c.punch(h); }
      else if (c.marks === R.maxMarks && has('W') && FIELD.front - h.x < R.shoryu.reach && rnd() < 0.5) rise();
      else if (has('K') && c.marks === R.maxMarks) { if (c.special(h)) used.orb++; } else c.punch(h);
    }
  }
  return { score: r.score, bonus: r.bonus, gala: r.gala, seen: r.deserves(1), phases: r.phases, grade: r.grade, won: !r.over, used };
}
/** Se queda quieto en `x` mirando a la izquierda, sin soltar el golpe. Con `L` gasta los especiales en cuanto puede y con `K` lanza el orbe al llenar la nota. Devuelve si gana la partida. */
function camper(seed: number, x: number, low: boolean, keys: string, d: (typeof DIFFICULTIES)[number]) {
  const r = new Run(seed * 7919 * 65537, d), h: Hero = { x, y: 0, facing: -1, low };
  for (let s = 0; s < STAGES.length && !r.over; s++) {
    r.stageIndex = s; r.power = 0; const c = new Combat(r);
    while (!c.done) { c.tick(STEP, h); c.drain(); if (keys.includes('L') && !c.invoke()) c.useSuper(); if (keys.includes('K') && c.marks === R.maxMarks) c.special({ ...h, facing: 1 }); c.punch(h); }
  }
  return !r.over;
}
test('balance: quedarse quieto a la izquierda no gana', () => {
  for (const d of DIFFICULTIES) for (const low of [true, false]) for (const keys of ['', 'L', 'LK']) {
    const at = [30, 90, 200, 400].map((x) => Array.from({ length: 100 }, (_, s) => camper(s, x, low, keys, d)).filter(Boolean).length / 100);
    if (process.env.BALANCE) console.log(d.name.slice(0, 6), 'quieto', low ? 'agachado' : 'de pie', keys || '-', 'gana en x=30/90/200/400', at.join('/'));
    expect(Math.max(...at)).toBeLessThan(d.id === 'pipero' ? 0.1 : 0.05);
  }
}, 60000);
/** Un solo botón, siempre agachado, y combinaciones que gastan los especiales en cuanto se cargan. */
const MASHERS = ['J', 'K', 'W', 'JC', 'JCL', 'JKL', 'JWL', 'JKWL'];
test('balance: jugar bien gana y aporrear un botón no', () => {
  const many = (...a: [number, number, string?, (typeof DIFFICULTIES)[number]?]) => Array.from({ length: 120 }, (_, s) => bot(s, ...a));
  const wins = (xs: ReturnType<typeof bot>[]) => xs.filter((g) => g.won).length / xs.length;
  if (process.env.BALANCE) for (const d of DIFFICULTIES) for (const [g, a, k] of [[0.25, 1, 'JKWL'], [0.3, 0.95, 'JKWL'], [0.3, 0.95, 'JKL'], [0.3, 0.95, 'JWL'], [0.45, 0.8, 'JKWL'], [0.6, 0.6, 'JKWL'], [0.9, 0.4, 'JKWL'], ...MASHERS.map((m) => [0.05, 0, m] as const)] as const) {
    const xs = many(g, a, k, d), at = (v: number[]) => [0.1, 0.5, 0.9].map((q) => v.sort((p, w) => p - w)[Math.floor(v.length * q)] ?? '-').join('/'), won = xs.flatMap((x) => x.phases.filter((p) => p.won));
    console.log(d.name.slice(0, 6), g, a, k, 'gana', wins(xs).toFixed(2), 'fases', (won.length / xs.length).toFixed(1), 'puntos', at(xs.map((x) => x.score)), 'total', at(xs.map((x) => x.grade)), 'por fase', GRADED.map((s) => (won.filter((p) => p.stage === s.id).length / xs.length).toFixed(2)).join('/'), 'nota remake', at(won.filter((p) => p.stage === 'remake').map((p) => p.grade)), 'bonus', (xs.filter((x) => x.bonus?.perfect).length / Math.max(1, xs.filter((x) => x.bonus).length)).toFixed(2), at(xs.flatMap((x) => x.bonus?.points ?? [])), 'fase', at(won.map((p) => p.grade)), ...METRICS.map(({ id }) => `${id} ${at(won.map((p) => Math.round(p.stats[id])))}`), 'usa', ...Object.keys(xs[0]!.used).map((u) => `${u} ${(xs.reduce((t, x) => t + x.used[u as 'orb'], 0) / xs.length).toFixed(1)}`));
  }
  const good = many(0.3, 0.95), grade = (xs: ReturnType<typeof bot>[]) => xs.map((x) => x.grade).sort((p, q) => p - q)[xs.length / 2]!;
  expect(wins(good)).toBeGreaterThan(0.95); expect(good.every((g) => g.phases.reduce((t, p) => t + p.points, g.bonus!.points) === g.score)).toBe(true);
  const mid = wins(many(0.45, 0.8)), weak = wins(many(0.6, 0.6)); expect([mid > 0.75, mid < 0.98, weak > 0.2, weak < 0.5]).toEqual([true, true, true, true]);
  // Jugar bien ronda el 9/10, a medias entre el 7 y el 9, y aporrear no pasa del 2/10.
  expect([4, 5]).toContain(grade(good)); expect([3, 4]).toContain(grade(many(0.45, 0.8))); expect(grade(many(0.05, 0, 'JKWL'))).toBeLessThan(2);
  expect(wins(many(0.9, 0.4))).toBeLessThan(0.15);
  // Los especiales no se pueden ignorar, pero ninguno de los dos basta para ir mejor que usando ambos.
  for (const k of ['JKL', 'JWL']) expect(wins(many(0.3, 0.95, k))).toBeGreaterThan(0.8);
  for (const k of MASHERS) expect(wins(many(0.05, 0, k))).toBeLessThan(0.05);
  // MUY TÉCNICO cuesta incluso jugando bien.
  const hard = (gap: number, aim: number, keys?: string) => wins(many(gap, aim, keys, DIFFICULTIES[2])), pro = hard(0.3, 0.95), fair = hard(0.45, 0.8);
  expect([pro > 0.3, pro < 0.55, hard(0.1, 1) > 0.9, fair < 0.1, hard(0.6, 0.6) < 0.05, hard(0.05, 0, 'JKL') < 0.02]).toEqual(Array(6).fill(true));
}, 60000);
test('balance: la gala la ve quien juega bien, y aporreando no se gana', () => {
  const many = (gap: number, aim: number, keys: string, d: (typeof DIFFICULTIES)[number], secret: boolean) => Array.from({ length: 100 }, (_, s) => bot(s, gap, aim, keys, d, secret));
  const LEVELS = [['buena', 0.3, 0.95], ['media', 0.45, 0.8], ['floja', 0.6, 0.6]] as const;
  /** Parte de las partidas en las que sale, contando la porra como un acierto de cada tres. */
  const seen = (xs: ReturnType<typeof bot>[]) => xs.reduce((a, g) => a + (g.seen ? 1 : g.won && g.grade >= SECRET.bet ? 1 / 3 : 0), 0) / xs.length;
  const wins = (gap: number, aim: number, keys = 'JKWL', d: (typeof DIFFICULTIES)[number] = DIFFICULTIES[1]) => many(gap, aim, keys, d, true).filter((g) => g.gala!.won).length / 100;
  if (process.env.BALANCE) for (const d of DIFFICULTIES) for (const [name, gap, aim] of LEVELS) console.log(d.name.slice(0, 6), name, 'la ve', seen(many(gap, aim, 'JKWL', d, false)).toFixed(2), 'la gana', wins(gap, aim, 'JKWL', d).toFixed(2));
  const [good, mid, weak] = LEVELS.map(([, gap, aim]) => ({ seen: seen(many(gap, aim, 'JKWL', DIFFICULTIES[1], false)), wins: wins(gap, aim) })) as [Record<'seen' | 'wins', number>, Record<'seen' | 'wins', number>, Record<'seen' | 'wins', number>];
  expect([good.seen > 0.7, mid.seen > 0.2, mid.seen < 0.97, good.wins > 0.85, mid.wins > 0.35, mid.wins < 0.88, weak.wins < 0.35]).toEqual(Array(7).fill(true));
  for (const k of MASHERS) expect(wins(0.05, 0, k)).toBeLessThan(0.05);
}, 60000);

test('el código de un enlace devuelve la misma partida', () => {
  const r = new Run(3, DIFFICULTIES[2]); r.bet = r.winner; r.score = 8437;
  r.graded.forEach((s, i) => r.phases.push({ stage: s.id, won: true, stats: { time: 0, maxCombo: 0, dealt: 0, hurt: 0 }, grades: { time: 0, maxCombo: 0, dealt: 0, hurt: 0 }, grade: 6 - i, points: 0 }));
  r.gala = { won: true, points: 1000 };
  for (let rest = 0; rest <= 100; rest++) {
    r.bonus = { broken: 1 - (rest + 0.5) / 100, left: 0, perfect: !rest, points: 174 };
    const code = encode(r, r.score), back = decode(code)!; expect(code).toMatch(/^[A-Za-z0-9]+$/);
    expect(encode(back, back.score)).toBe(code); expect([back.grade, back.bet, back.betHit, back.score, back.difficulty.name, back.gala?.won, back.bonus?.perfect, back.phases.map((p) => p.grade)]).toEqual([r.grade, r.bet, true, 8437, r.difficulty.name, true, !rest, [6, 5, 4]]);
  }
  const lost = new Run(1); lost.over = true; lost.bet = lost.candidates.find((k) => k !== lost.winner)!; const back = decode(encode(lost, 0))!;
  expect([back.over, back.betHit, back.bet, back.phases.length, back.bonus, back.gala, back.grade]).toEqual([true, false, lost.bet, 0, undefined, undefined, 0]);
});
test('todas las apuestas posibles caben en un enlace', () => {
  for (let seed = 0; seed < 200; seed++) for (const bet of new Run(seed).candidates) { const r = new Run(seed); r.bet = bet; expect(decode(encode(r, 1))!.bet).toBe(bet); }
});
test('un enlace roto o manipulado no se lee', () => {
  for (const t of ['', '1', '2.1.1.0.1.1.1.1.0.0.0.0', '1.3.1.0.1.1.1.1.0.0.0.0', '1.1.99.0.1.1.1.1.0.0.0.0', '1.1.1.0.1.8.1.1.0.0.0.0', '1.1.1.0.-1.1.1.1.0.0.0.0', '1.1.1.0.1.1.1.1.0.0.0.0.0', '<b>hola</b>']) expect(decode(btoa(t))).toBeUndefined();
  expect(decode('%%%')).toBeUndefined();
});
