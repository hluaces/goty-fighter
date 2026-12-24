export type Dir = 'left' | 'right' | 'down' | 'jump';
/** Ocho sectores en el sentido de las agujas del reloj, desde la derecha. */
const SECTORS: Dir[][] = [['right'], ['right', 'down'], ['down'], ['left', 'down'], ['left'], ['left', 'jump'], ['jump'], ['right', 'jump']];
/** Grado en que acaba cada sector. El primero empieza en -32. */
const ENDS = [32, 66, 114, 148, 212, 248, 292, 328];
/** Grados que hay que pasarse para cambiar de sector, para que el temblor del dedo no lo haga. */
const SLACK = 6;
/** Radios de 0 a 1 para salir del centro y para volver a él. Saltar pide más recorrido. */
const REST = { out: 0.38, back: 0.28 }, UP = { out: 0.62, back: 0.45 };
/** Joystick táctil en píxeles. El centro es donde se apoya el dedo y lo sigue si se aleja demasiado. */
export class Stick {
  private ox = 0; private oy = 0; private sector = -1; private turned = -Infinity;
  /** Desplazamiento de la bola en píxeles. */
  x = 0; y = 0;
  constructor(private reach: number) {}
  get origin() { return [this.ox, this.oy] as const; }
  get dirs(): Dir[] { return SECTORS[this.sector] ?? []; }
  start(x: number, y: number) { this.ox = x; this.oy = y; this.stop(); }
  stop() { this.x = this.y = 0; this.sector = -1; }
  move(px: number, py: number, t: number) {
    let dx = px - this.ox, dy = py - this.oy; const d = Math.hypot(dx, dy), far = this.reach * 1.15;
    if (d > far) { this.ox += dx * (1 - far / d); this.oy += dy * (1 - far / d); dx = px - this.ox; dy = py - this.oy; }
    const k = Math.min(1, this.reach / (Math.hypot(dx, dy) || 1)); this.x = dx * k; this.y = dy * k;
    const next = this.find(Math.hypot(dx, dy) / this.reach, (Math.atan2(dy, dx) * 180) / Math.PI);
    if (next !== this.sector) { this.sector = next; this.turned = t; }
  }
  /** Si al pulsar en `hit` el dedo iba bajando y puede seguir camino de →. */
  rolling(hit: number, t = hit) { return this.dirs.includes('down') && Math.max(hit, t) - this.turned < 120; }
  private find(r: number, angle: number) {
    if (r < (this.sector < 0 ? REST.out : REST.back)) return -1;
    const a = (angle + 360 + 32) % 360, ends = ENDS.map((e) => e + 32), now = this.sector;
    let next = ends.findIndex((e) => a < e);
    // Sigue en el sector actual mientras no se pase del borde.
    if (now >= 0) { const from = now ? ends[now - 1]! : 0, mid = (from + ends[now]!) / 2, off = Math.abs(((a - mid + 540) % 360) - 180); if (off <= (ends[now]! - from) / 2 + SLACK) next = now; }
    // Hacia arriba sin recorrido suficiente cuenta como ir de lado o quedarse quieto.
    if (next >= 5 && r < (now >= 5 ? UP.back : UP.out)) return [4, -1, 0][next - 5]!;
    return next;
  }
}
