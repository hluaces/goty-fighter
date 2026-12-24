/** Segundos de cada paso de simulación. */
export const STEP = 1 / 120;
/** Lo máximo que se recupera de un fotograma lento. Por debajo de 20 fps el juego va más despacio. */
const CATCH_UP = 0.05;
type Point = { x: number; y?: number };
/** Reparte el tiempo de cada fotograma en pasos iguales, para que las reglas no dependan de los hercios de la pantalla. */
export class Clock {
  private debt = 0; private before = new WeakMap<Point, { x: number; y: number }>();
  /** Da los pasos que tocan. `step` devuelve si la simulación sigue. Si no sigue, el tiempo que falta se descarta. */
  advance(ms: number, step: () => boolean) {
    this.debt = Math.min(CATCH_UP, this.debt + ms / 1000);
    // El margen absorbe el redondeo de sumar fotogramas.
    while (this.debt > STEP - 1e-9) { this.debt -= STEP; if (!step()) { this.reset(); return; } }
  }
  /** Olvida también las posiciones anteriores, para que lo que se coloque fuera de un paso se pinte en su sitio. */
  reset() { this.debt = 0; this.before = new WeakMap(); }
  /** Guarda dónde está cada cosa antes de un paso. */
  mark(all: Point[]) { for (const p of all) this.before.set(p, { x: p.x, y: p.y ?? 0 }); }
  /** Dónde pintar algo, entre su posición anterior y la actual según el tiempo que sobra. */
  at(p: Point) { const b = this.before.get(p) ?? { x: p.x, y: p.y ?? 0 }, k = Math.max(0, this.debt) / STEP; return { x: b.x + (p.x - b.x) * k, y: b.y + ((p.y ?? 0) - b.y) * k }; }
}
