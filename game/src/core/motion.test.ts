import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Motion, useThumb } from './motion';
import { Stick } from './stick';
import { keyRates, rates, type Hand } from './trazos';
describe('movimientos con el pulgar', () => {
  beforeEach(() => useThumb(true)); afterEach(() => useThumb(false));
  test('los giros reales salen y no se confunden', () => {
    for (const k of ['orb', 'orbWalking'] as const) { const r = rates(k); expect(r.orb).toBeGreaterThan(95); expect(r.shoryu).toBeLessThan(1); }
    const flick = rates('shoryu'), walk = rates('shoryuWalking'); expect(flick.shoryu).toBeGreaterThan(95); expect(flick.orb).toBeLessThan(1); expect(rates('shoryuFull').shoryu).toBeGreaterThan(95); expect(rates('orbAfterStep').orb).toBeGreaterThan(98); expect(walk.shoryu).toBeGreaterThan(85); expect(walk.orb).toBeLessThan(5);
  });
  test('andar, girarse, agacharse y saltar con golpes no saca nada', () => {
    for (const k of ['walkPunch', 'turnPunch', 'crouchPunch', 'walkCrouchPunch', 'jumpPunch'] as const) { const r = rates(k); expect(r.orb + r.shoryu).toBeLessThan(1); }
    // Salir de agachado andando y golpear enseguida es el mismo gesto que un orbe.
    expect(rates('crouchWalkPunch').orb).toBeLessThan(10);
  });
  const go = (steps: [number, boolean, number][], at: number, m = new Motion()) => { steps.forEach(([x, d, t]) => m.push(x, d, 1, t)); return m.take(at); };
  test('la diagonal sobra', () => { expect(go([[0, true, 0], [1, false, 90]], 150)).toBe('orb'); expect(go([[1, false, 0], [0, true, 90]], 150)).toBe('shoryu'); });
  test('encadenar orbes sin levantar el dedo no saca un gancho', () => {
    const m = new Motion(); expect(go([[0, true, 0], [1, true, 60], [1, false, 100]], 150, m)).toBe('orb');
    expect(go([[1, false, 180], [0, true, 260], [1, true, 320], [1, false, 360]], 400, m)).toBe('orb');
  });
});
describe('movimientos con el teclado', () => {
  const run = (seq: string, hand: Hand) => keyRates(seq, hand, () => new Motion()), hands: Hand[] = ['strict', 'clean', 'sloppy'];
  test('el gancho sale con o sin → al final, y con o sin diagonal', () => {
    for (const q of ['FDX', 'FDXF', 'FDF']) for (const h of hands) { const r = run(q, h); expect(r.shoryu).toBeGreaterThan(h === 'sloppy' ? 80 : 99); }
  });
  test('el orbe sale quieto y andando, y un paso corto lo convierte pocas veces', () => {
    for (const h of hands) { for (const q of ['DXF', 'WDXF']) { const r = run(q, h); expect(r.orb).toBeGreaterThan(99); expect(r.shoryu).toBe(0); } expect(run('SDXF', h).shoryu).toBeLessThan(18); }
  });
  test('andar y agacharse no saca nada, y el orbe sigue pidiendo la diagonal', () => { for (const h of hands) for (const q of ['WD', 'DW', 'WDW', 'WDF', 'DF']) expect(run(q, h)).toEqual({ orb: 0, shoryu: 0 }); });
  test('tras un orbe, seguir pulsando → y repetirlo es otro orbe', () => {
    const m = new Motion(), go = (x: number, down: boolean, t: number) => m.push(x, down, 1, t); go(0, true, 0); go(1, true, 60); go(1, false, 120); expect(m.take(150)).toBe('orb');
    go(0, true, 220); go(1, true, 280); go(1, false, 340); expect(m.take(370)).toBe('orb');
  });
});
describe('joystick', () => {
  const at = (s: Stick, deg: number, r: number) => { s.move(Math.cos((deg * Math.PI) / 180) * r, Math.sin((deg * Math.PI) / 180) * r, 0); return s.dirs.join('+'); };
  const fresh = () => { const s = new Stick(52); s.start(0, 0); return s; };
  test('las ocho direcciones', () => { const s = fresh(); expect([0, 45, 90, 135, 180, 225, 270, 315].map((d) => at(s, d, 50))).toEqual(['right', 'right+down', 'down', 'left+down', 'left', 'left+jump', 'jump', 'right+jump']); });
  test('andar torcido hacia arriba o con poco recorrido no salta', () => { const s = fresh(); expect(at(s, -30, 55)).toBe('right'); expect(at(s, -45, 28)).toBe('right'); expect(at(fresh(), -90, 28)).toBe(''); });
  test('se vuelve a saltar sin levantar el dedo, también andando', () => {
    const s = fresh(); expect(at(s, -90, 45)).toBe('jump'); expect(at(s, -90, 10)).toBe(''); expect(at(s, -90, 45)).toBe('jump');
    expect(at(s, 0, 50)).toBe('right'); expect(at(s, -50, 50)).toBe('right+jump'); expect(at(s, -15, 50)).toBe('right'); expect(at(s, -50, 50)).toBe('right+jump');
  });
  test('un temblor en el borde no cambia de dirección', () => { const s = fresh(); at(s, 25, 50); for (const d of [31, 35, 30, 36, 33]) expect(at(s, d, 50)).toBe('right'); });
  test('el centro sigue al dedo que se aleja, y desde ahí basta un gesto corto', () => { const s = fresh(); s.move(150, 0, 0); s.move(150, -48, 0); expect(s.dirs.join('+')).toBe('right+jump'); s.move(110, 0, 0); s.move(70, 0, 0); expect(s.dirs.join('+')).toBe('left'); });
});
