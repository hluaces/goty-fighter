export type Command = 'orb' | 'shoryu';
/** Tiempos en milisegundos. `window` va de soltar la primera dirección a llegar a la última, `late` de ahí al golpe y `gap` es lo que se puede pasar por el centro. `tap` es lo más que dura el → corto de un gancho que acaba en →. */
type Rules = { orb: RegExp; shoryu: RegExp; window: number; late: number; gap: number; tap: number };
// Cada dirección es una letra: F adelante, D abajo, X la diagonal de las dos y O cualquier otra.
const KEYS: Rules = { orb: /DXF$/, shoryu: /FX?DX$/, window: 450, late: 400, gap: 250, tap: 185 };
/** Con el pulgar la diagonal sobra y se admite un temblor de más. */
const THUMB: Rules = { orb: /DX?FX?$/, shoryu: /FX?D+(XD+)?X?$/, window: 500, late: 270, gap: 120, tap: 210 };
/** Un → más largo que esto es andar. Con el pulgar, un gancho sin diagonal final también lo necesita corto para no confundirse con una patada baja. */
const FLICK = 240;
/** El gancho que acaba en →, como un orbe con un toque de → justo antes. Andando es un orbe. */
const FULL = /FX?D+X?F$/;
let rules = KEYS;
/** El mando avisa de si se juega con el pulgar o con teclas. */
export const useThumb = (on: boolean) => { rules = on ? THUMB : KEYS; };

type Step = { x: number; down: boolean; start: number; end: number };
/** Reconoce ↓ ↘ → y → ↓ ↘. El golpe lo comprueba quien llama. */
export class Motion {
  private log: Step[] = []; private facing = 1;
  push(x: number, down: boolean, facing: number, t: number) {
    const last = this.log.at(-1); this.facing = facing;
    if (last) last.end = t;
    if (last?.x !== x || last.down !== down) this.log.push({ x, down, start: t, end: t });
    if (this.log.length > 14) this.log.shift();
  }
  /** Lo que se está pulsando pasa por antiguo, para que encadenar orbes no parezca un gancho. */
  clear() { const last = this.log.at(-1); this.log = last ? [{ ...last, start: -Infinity }] : []; }
  take(t: number): Command | undefined {
    // Se empieza a mirar tras la última parada larga en el centro.
    let steps: Step[] = [];
    for (const [i, e] of this.log.entries()) if (e.x || e.down) steps.push(e); else if ((this.log[i + 1] ? e.end : t) - e.start > rules.gap) steps = [];
    const last = steps.at(-1); if (!last || t - last.start > rules.late) return;
    // Al pulgar se le escapa ↙ cuando baja, y vale como ↓.
    const text = steps.map((e) => (e.x === this.facing ? (e.down ? 'X' : 'F') : e.x && !(rules === THUMB && e.down) ? 'O' : 'D')).join('');
    /** Primer paso del movimiento, si encaja y se hizo a tiempo. */
    const match = (r: RegExp) => { const i = text.search(r), first = steps[i]; return first && last.start - first.end <= rules.window ? first : undefined; };
    const brief = (e: Step | undefined, ms: number) => !!e && e.end - e.start <= ms, rise = match(rules.shoryu);
    const move = (rise && (brief(rise, FLICK) || /DX$/.test(text))) || brief(match(FULL), rules.tap) ? 'shoryu' : match(rules.orb) ? 'orb' : undefined;
    if (move) this.clear();
    return move;
  }
}
