/** Pulgares de mentira para medir los movimientos. Solo lo usan las pruebas. */
import { Motion, type Command } from './motion';
import { makeRng, type Rng } from './rng';
import { Stick } from './stick';
/** `path` son puntos del dedo cada 8 ms desde que se apoya, y `hit` el momento del golpe. */
interface Trace { path: { t: number; x: number; y: number }[]; hit: number }
/** Giro en grados, 0 a la derecha y 90 abajo, con su distancia en píxeles. `go` es lo que tarda en llegar y `stay` lo que se queda. Con `arc` va girando y sin él en línea recta. */
interface Leg { deg: number; r?: number; go: number; stay?: number; arc?: boolean }
function maker(seed: number) {
  const rng: Rng = makeRng(seed), span = (a: number, b: number) => a + rng() * (b - a), odds = (p: number) => rng() < p;
  const bell = (mid: number, dev: number) => mid + dev * Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
  /** `wait` es el retraso del golpe desde que se llega al final. */
  const draw = (legs: Leg[], wait: number): Trace => {
    const path: Trace['path'] = [], size = span(38, 78), px = span(0.4, 1.8); let t = 0, from = { deg: legs[0]!.deg, r: 0 }, arrive = 0;
    const put = (x: number, y: number) => { path.push({ t, x: x + bell(0, px), y: y + bell(0, px) }); t += 8; };
    for (const l of legs) {
      const to = { deg: l.deg + bell(0, 8), r: (l.r ?? size) * span(0.85, 1.15) }, polar = (d: number, r: number) => [Math.cos((d * Math.PI) / 180) * r, Math.sin((d * Math.PI) / 180) * r] as const;
      const end = t + l.go, t0 = t, a = polar(from.deg, from.r), b = polar(to.deg, to.r);
      while (t < end) { const u = (t - t0) / l.go, k = u * u * (3 - 2 * u); if (l.arc) { const [x, y] = polar(from.deg + (to.deg - from.deg) * k, from.r + (to.r - from.r) * k); put(x, y); } else put(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k); }
      arrive = t; const rest = t + (l.stay ?? 0); while (t < rest) put(b[0], b[1]);
      from = to;
    }
    const hit = Math.max(16, arrive + wait), [x, y] = [Math.cos((from.deg * Math.PI) / 180) * from.r, Math.sin((from.deg * Math.PI) / 180) * from.r]; while (t < hit + 250) put(x, y);
    return { path, hit };
  };
  const press = () => Math.min(190, Math.max(-60, bell(40, 55))), turn = () => span(80, 320);
  return {
    // Un cuarto de vuelta, a veces pasándose de → y a veces cortando por el centro.
    orb: () => { const go = turn(); return draw([{ deg: 90, go: span(30, 90), stay: span(0, 70) }, ...(odds(0.35) ? [{ deg: -18, go, arc: true }, { deg: 0, go: 40, arc: true }] : [{ deg: 0, go, arc: odds(0.8) }])], press()); },
    orbWalking: () => draw([{ deg: 0, go: 50, stay: span(350, 1500) }, { deg: 90, go: span(50, 130), stay: span(0, 60), arc: odds(0.6) }, { deg: 0, go: turn(), arc: true }], press()),
    shoryu: () => draw([{ deg: 0, go: span(30, 70), stay: span(20, 110) }, { deg: 90, go: span(50, 150), stay: span(0, 50), arc: odds(0.5) }, ...(odds(0.75) ? [{ deg: odds(0.15) ? 22 : 45, go: span(40, 120), arc: true }] : [])], press()),
    shoryuWalking: () => draw([{ deg: 0, go: 50, stay: span(350, 1500) }, { deg: 90, go: span(50, 150), stay: span(0, 50), arc: odds(0.5) }, { deg: 45, go: span(40, 120), arc: true }], press()),
    // El gancho que acaba en →, girando o cortando por el centro.
    shoryuFull: () => draw([{ deg: 0, go: span(30, 70), stay: span(20, 110) }, { deg: 90, go: span(50, 150), stay: span(0, 50), arc: odds(0.5) }, { deg: 0, go: span(80, 260), arc: odds(0.75) }], press()),
    // Un paso corto antes del orbe, el caso que más se parece al gancho.
    orbAfterStep: () => draw([{ deg: 0, go: 50, stay: span(150, 400) }, { deg: 90, go: span(50, 130), stay: span(0, 60), arc: odds(0.6) }, { deg: 0, go: turn(), arc: true }], press()),
    walkPunch: () => draw([{ deg: bell(0, 9), go: 60, stay: span(300, 1500) }], span(0, 1200)),
    turnPunch: () => draw([{ deg: 180, go: 60, stay: span(100, 700) }, { deg: 0, go: span(60, 140), stay: 0 }], span(0, 500)),
    crouchPunch: () => draw([{ deg: 90, go: span(40, 100), stay: span(0, 600) }], span(0, 700)),
    walkCrouchPunch: () => draw([{ deg: 0, go: 60, stay: span(300, 1500) }, { deg: 90, go: span(60, 200), arc: odds(0.6) }], span(60, 700)),
    crouchWalkPunch: () => draw([{ deg: 90, go: 60, stay: span(200, 1000) }, { deg: 0, go: span(80, 220), arc: odds(0.6) }], span(150, 1000)),
    jumpPunch: () => draw([{ deg: 0, go: 60, stay: span(100, 800) }, { deg: -50, go: span(50, 120), arc: true }], span(0, 600)),
  };
}
type Kind = keyof ReturnType<typeof maker>;
/** Repite un trazo como el juego: el joystick lo lee entre fotogramas y el golpe puede esperar. `side` vale -1 para jugar hacia la izquierda. */
function replay({ path, hit }: Trace, fps: number, side: number): Command | undefined {
  const s = new Stick(52), m = new Motion(); let i = 0, facing = side; s.start(0, 0);
  for (let t = 0; t < hit + 200; t += 1000 / fps) {
    for (; path[i] && path[i]!.t <= t; i++) s.move(path[i]!.x * side, path[i]!.y, path[i]!.t);
    const x = Number(s.dirs.includes('right')) - Number(s.dirs.includes('left')); if (x) facing = x;
    m.push(x, s.dirs.includes('down'), facing, t);
    if (t >= hit && !(t < hit + 80 && s.rolling(hit, t))) return m.take(t);
  }
}
/** Porcentaje de cada resultado en mil trazos, a 60 y a 30 fotogramas por segundo y hacia los dos lados. */
export function rates(kind: Kind, run = replay) {
  const make = maker(7)[kind], n = 1000, out = { orb: 0, shoryu: 0 };
  for (let i = 0; i < n; i++) { const r = run(make(), i % 4 === 3 ? 30 : 60, i % 2 ? 1 : -1); if (r) out[r] += 100 / n; }
  return { orb: Math.round(out.orb * 10) / 10, shoryu: Math.round(out.shoryu * 10) / 10 };
}
/** Milisegundos que dura cada dirección en el teclado según lo fino que se juegue. */
const HANDS = { strict: [30, 70], clean: [50, 110], sloppy: [80, 200] } as const;
export type Hand = keyof typeof HANDS;
/** Una secuencia de direcciones: F es →, D es ↓, X las dos y N ninguna. Las que empiezan por W andan antes, y con S dan un paso corto. */
export function keyRates(seq: string, hand: Hand, make: () => Motion) {
  const rng = makeRng(3), span = (a: number, b: number) => a + rng() * (b - a), out = { orb: 0, shoryu: 0 }, [lo, hi] = HANDS[hand];
  for (let i = 0; i < 1000; i++) {
    const m = make(), side = i % 2 ? 1 : -1, ev = [{ at: 0, x: 0, down: false }]; let t = 16;
    [...seq].forEach((c, k) => {
      ev.push({ at: t, x: 'FXWS'.includes(c) ? side : 0, down: 'DX'.includes(c) });
      t += c === 'W' ? span(350, 1500) : c === 'S' ? span(150, 400) : k === seq.length - 1 ? span(0, hi) : span(lo, hi);
      // Entre soltar una tecla y pulsar la siguiente a veces no hay ninguna.
      if ('FWS'.includes(c) && seq[k + 1] === 'D' && rng() < 0.5) { ev.push({ at: t, x: 0, down: false }); t += span(0, hi / 2); }
    });
    const step = i % 4 > 1 ? 1000 / 30 : 1000 / 60;
    for (let f = 0; ; f += step) { const now = ev.filter((e) => e.at <= f).at(-1)!; m.push(now.x, now.down, side, f); if (f >= t) { const r = m.take(f); if (r) out[r] += 0.1; break; } }
  }
  return { orb: Math.round(out.orb * 10) / 10, shoryu: Math.round(out.shoryu * 10) / 10 };
}
