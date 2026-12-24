import { expect, test } from 'bun:test';
import { Clock, STEP } from './clock';
const frames = (hz: number, seconds: number, clock: Clock, step: () => boolean) => { for (let n = 0; n < Math.round(hz * seconds); n++) clock.advance(1000 / hz, step); };

test('da los mismos pasos a cualquier frecuencia', () => {
  for (const hz of [24, 30, 50, 60, 75, 120, 144, 240]) { let n = 0; frames(hz, 5, new Clock(), () => { n++; return true; }); expect(Math.abs(n - 5 / STEP)).toBeLessThanOrEqual(1); }
});
test('un parón no se recupera entero', () => { let n = 0; new Clock().advance(3000, () => { n++; return true; }); expect(n).toBe(Math.round(0.05 / STEP)); });
test('si la simulación se detiene, no quedan pasos pendientes', () => {
  const c = new Clock(); let n = 0; c.advance(50, () => { n++; return false; }); c.advance(0, () => { n++; return true; }); expect(n).toBe(1);
});
test('al detenerse se pinta la posición actual', () => { const c = new Clock(), p = { x: 0, y: 90 }; c.advance(10, () => { c.mark([p]); return false; }); p.y = 0; expect(c.at(p)).toEqual({ x: 0, y: 0 }); });
test('a 144 Hz lo pintado avanza lo mismo en cada fotograma', () => {
  const c = new Clock(), p = { x: 0 }, seen: number[] = []; for (let n = 0; n < 60; n++) { c.advance(1000 / 144, () => { c.mark([p]); p.x += 330 * STEP; return true; }); seen.push(c.at(p).x); }
  for (let n = 3; n < 60; n++) expect(seen[n]! - seen[n - 1]!).toBeCloseTo(330 / 144, 3);
});
