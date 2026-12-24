import { ALOFT, DIFFICULTIES, ELITE, otherGuests, FIELD, GALA, GOTYS, HALF, PICKUPS, RANKS, RULES as R, SECRET, SEQUEL, STAGES, type Difficulty, type FoeKind, type GuestKind, type Phase, type PhaseId, type PickupId, type Stage } from './config';
import { Bag, makeRng, pick, type Rng } from './rng';
import { judge, totalGrade, type BonusResult, type GalaResult, type PhaseResult, type PhaseStats } from './score';

export type Move = 'jab' | 'cross' | 'hook' | 'slap' | 'low';
/** `low` indica que está agachado. */
export interface Hero { x: number; y: number; facing: number; low?: boolean }
/** `from` guarda desde dónde sale lanzado un enemigo y `over` si pasa por encima del héroe. `ammo` son los tiros que le quedan en la ráfaga, `turns` los ataques hechos y `loot` lo que ha robado de la barra. */
export interface Foe { id: number; kind: FoeKind; guard: boolean; hp: number; x: number; state: 'walk' | 'windup' | 'rest' | 'block' | 'dazed' | 'flung' | 'guard' | 'pose' | 'flee'; left: number; dir: number; from: number; over?: boolean; ammo?: number; turns?: number; loot?: number }
/** Proyectil enemigo. `owner` es el enemigo que lo disparó y falta si fue el objetivo. `mine` indica que el héroe ya lo ha devuelto. `over` guarda desde dónde vuela al volver al objetivo. Con `gravity` cae en arco. */
interface Shot { id: number; art: string; x: number; y: number; vx: number; vy: number; gravity?: number; mine: boolean; owner?: number; over?: number }
/** Bola del héroe. Cada enemigo le quita fuerza, primero de `base` y luego de los sellos, y sigue con lo que le quede. */
interface Orb { id: number; x: number; y: number; dir: number; base: number; marks: number; motion: boolean; wait: number; hit: Set<number> }
/** Golpe en curso. `hit` guarda los blancos que ya ha tocado, con 0 para el objetivo. */
interface Swing { move: Move; left: number; hit: Set<number> }
/** Objeto que cae. `left` es lo que tarda en desaparecer una vez en el suelo. */
interface Pickup { id: number; kind: PickupId; x: number; y: number; left: number }
export const isGuest = (k: FoeKind): k is GuestKind => k in R.guests;
export type Ev =
  | { t: 'hit'; dmg: number; move: Move } | { t: 'blocked' } | { t: 'shieldBroken' }
  | { t: 'grade'; n: number; extra: number } | { t: 'orb'; id: number } | { t: 'orbGone'; id: number } | { t: 'burst'; marks: number; dmg: number; motion: boolean }
  | { t: 'rise' } | { t: 'shoryu'; x: number; marks: number; dmg: number; foe?: number }
  | { t: 'segment'; left: number } | { t: 'destroyed' } | { t: 'timeout' } | { t: 'premiere' } | { t: 'finale' }
  | { t: 'foe'; id: number } | { t: 'foeHit'; id: number; move: Move } | { t: 'foeBlock'; id: number } | { t: 'foeOrb'; id: number; down: boolean } | { t: 'thrown'; dmg: number } | { t: 'foeGone'; id: number }
  | { t: 'guest' } | { t: 'pose' } | { t: 'flash' } | { t: 'stolen'; id: number } | { t: 'recovered' }
  | { t: 'pickup'; id: number } | { t: 'pickupTaken'; kind: PickupId } | { t: 'pickupGone'; id: number }
  | { t: 'aim'; y: number } | { t: 'shot'; id: number } | { t: 'returned'; id: number } | { t: 'shotGone'; id: number; dmg: number }
  | { t: 'hurt' } | { t: 'hype'; hp: number } | { t: 'super' } | { t: 'sasel'; dmg: number } | { t: 'bolt'; dmg: number; x?: number } | { t: 'charged'; n: number };

/** Estado de la partida que se conserva entre fases. */
export class Run {
  score = 0; stageIndex = 0; destroyed = 0; over = false;
  /** Puntos de la barra de especial. Pasan de una fase a otra. */
  power = 0;
  readonly rng: Rng;
  /** Reparte los objetos de toda la partida sin repetir hasta agotarlos. */
  readonly drops: Bag<PickupId>;
  readonly candidates: string[];
  readonly winner: string = GOTYS.winner;
  bet = ''; private settled = false;
  /** Una entrada por fase jugada, en orden. */
  readonly phases: PhaseResult[] = [];
  /** Falta hasta que se juega la fase de bonus. */
  bonus?: BonusResult;
  /** Falta hasta que se juega la fase secreta. */
  gala?: GalaResult;
  get betHit() { return this.bet === this.winner; }
  /** Nota final, de 0 a 6 como `GRADES`. */
  get grade() { return totalGrade(this.graded.map((s) => this.result(s.id)?.grade ?? 0)); }
  /** Fases de esta partida que llevan nota. */
  get graded() { return this.stages.filter((s): s is Phase => s.id !== 'bonus' && !s.secret); }
  /** Falta si la fase no se ha jugado. */
  result(id: PhaseId) { return this.phases.find((p) => p.stage === id); }
  constructor(readonly seed: number, readonly difficulty: Difficulty = DIFFICULTIES[1], public stages = STAGES) {
    this.rng = makeRng(seed);
    this.drops = new Bag(Object.keys(PICKUPS) as PickupId[], this.rng);
    // Azar aparte, para que tocar la porra no cambie los combates de cada semilla.
    const luck = makeRng(~seed), some = (from: readonly string[], n: number) => { const bag = new Bag(from, luck); return Array.from({ length: n }, () => bag.next()); };
    // El primero es fijo y los demás se barajan, para que el ganador no delate su sitio.
    this.candidates = [GOTYS.pet, ...some([GOTYS.winner, ...some(GOTYS.nominees, GOTYS.real), ...some(GOTYS.jokes, GOTYS.fake)], 1 + GOTYS.real + GOTYS.fake)];
  }
  get stage(): Stage { return this.stages[this.stageIndex]!; }
  /** Si se ha ganado la última fase con mérito para ver la secreta. `completed` son las partidas ganadas en este navegador, con esta. */
  deserves(completed: number) { return !this.over && !this.gala && this.phases.length === this.graded.length && (this.grade >= SECRET.grade || (this.betHit && this.grade >= SECRET.bet) || completed >= SECRET.runs); }
  addGala() { this.stages = [...this.stages, GALA]; }
  /** Pasa a la siguiente fase. Devuelve si quedaba alguna. */
  advance() { if (this.over || this.stageIndex === this.stages.length - 1) return false; this.stageIndex++; return true; }
  get rank() { return [...RANKS].reverse().find((r) => this.score >= r.min)!.name; }
  add(points: number) { this.score += Math.round(points * this.difficulty.score); }
  /** Aplica el premio de la porra una sola vez y devuelve la puntuación final. */
  settle() { if (!this.settled && this.betHit) this.score = Math.round(this.score * R.betBonus); this.settled = true; return this.score; }
}

/** Reglas de una fase, independientes de Phaser. La escena le pasa la posición del héroe. */
export class Combat {
  readonly maxHp: number; readonly segHp: number;
  hp: number; time: number; marks = 0; extra = 0; combo = 0; done = false; stun = 0; safe = 0;
  /** Lo que queda sin poder actuar y lo que queda de invulnerabilidad tras un gancho ascendente. */
  lag = 0; rise = 0;
  /** Segundos que le quedan a la tormenta de Sasel. */
  storm = 0; private bolt = 0;
  foes: Foe[] = []; shots: Shot[] = []; orbs: Orb[] = []; pickups: Pickup[] = []; effects: { kind: PickupId; left: number }[] = []; aiming = 0; shielded: boolean;
  /** Lo que queda con la protección del GOTY abierta. */
  openLeft = 0;
  readonly stats: PhaseStats = { time: 0, maxCombo: 0, dealt: 0, hurt: 0 };
  private swing?: Swing;
  /** Gancho que aún no ha encontrado blanco. */
  private upper?: { motion: boolean; left: number };
  private chain = 0; private chainLeft = 0; private punchCd = 0; private specialCd = 0; private shoryuCd = 0; private comboLeft = 0; private guestCame = false; private drops: number[] = []; private readonly scoreBefore: number;
  /** Reglas de la fase. Falta en la de bonus. */
  private readonly phase?: Phase;
  private readonly total: number;
  /** Si falta por entrar el segundo especial. */
  private again: boolean;
  /** Vida más baja que ha tenido el objetivo. */
  private lowest: number;
  /** Anuncios y notas que esperan su turno, con la altura si no es la suya, y lo que falta para poder avisar del siguiente. */
  private queue: [art: string, y?: number][] = []; private lull = 0; private coming!: [art: string, y: number];
  /** Lo que hace el presentador. `left` es lo que le queda al aviso. */
  act?: { kind: 'premiere' | 'finale'; left: number }; private finales: number[] = [];
  private nextFoe = 1.2; private nextShot: number; private ids = 0; private out: Ev[] = [];

  /** Con `practice` no hay reloj, daño al objetivo ni enemigos automáticos. */
  constructor(readonly run: Run, readonly practice = false) {
    const s = run.stage;
    this.segHp = Math.round((s.hp * run.difficulty.hp) / R.segments);
    this.maxHp = this.hp = this.lowest = this.segHp * R.segments;
    if (s.id !== 'bonus') this.phase = s;
    this.time = this.total = this.phase ? this.phase.time ?? R.time : R.bonus.time;
    this.again = !!run.difficulty.elite && !this.phase?.secret;
    if (this.phase?.secret) this.finales = [...R.host.at];
    this.nextShot = this.phase?.shotEvery ?? Infinity;
    this.shielded = !!this.phase?.shield; this.scoreBefore = run.score;
    if (!practice && this.phase) for (let n = 2 + Math.floor(run.rng() * 2), t = 0; n > 0; n--) { const [min, span] = t ? R.pickup.gap : R.pickup.first; this.drops.push((t += min + run.rng() * span)); }
  }
  get segmentsLeft() { return Math.ceil(this.hp / this.segHp); }
  /** Si el héroe puede actuar. */
  get free() { return !this.done && this.stun <= 0 && this.lag <= 0; }
  get canPunch() { return this.free && this.punchCd <= 0; }
  /** Cargas completas de la barra. */
  get charges() { return Math.floor(this.run.power / R.power.charge); }
  get canPhil() { return this.free && this.charges >= R.power.phil; }
  get canInvoke() { return this.free && this.charges >= R.power.sasel; }
  private get pace() { return this.run.difficulty.every * this.mul('every'); }
  /** Junta los efectos activos sobre un mismo valor. */
  private mul(k: 'charge' | 'resist' | 'score' | 'every') { return this.effects.reduce((a, e) => a * (PICKUPS[e.kind][k] ?? 1), 1); }
  private add(points: number) { this.run.add(points * this.mul('score')); }

  private hurtBoss(raw: number) {
    return this.wound(Math.max(1, Math.round(raw * (this.shielded ? R.shield : 1) * this.mul('resist'))));
  }
  /** Daño ya calculado, sin protección ni resistencia. */
  private wound(raw: number) {
    const dmg = Math.min(this.hp, raw);
    if (this.practice || this.done) return dmg;
    const before = this.segmentsLeft;
    this.hp -= dmg;
    // Solo cuenta el daño que rebaja el mínimo, para no cobrar dos veces la vida que devuelve el hype.
    const fresh = Math.max(0, this.lowest - this.hp); this.lowest -= fresh; this.stats.dealt += fresh; this.add(fresh * R.pts.hp);
    if (this.segmentsLeft < before) this.out.push({ t: 'segment', left: this.segmentsLeft });
    if (this.hp <= 0) {
      this.run.destroyed++; if (this.phase) this.add(R.pts.destroyed); this.finish(true); this.out.push({ t: 'destroyed' });
    } else if (this.segmentsLeft < R.segments && !this.guestCame && this.phase) {
      this.guestCame = true; this.addFoe(-40, this.phase.guest); this.out.push({ t: 'guest' });
    } else if (this.segmentsLeft === 1 && this.again && this.phase) {
      this.again = false; this.addFoe(-40, pick(this.run.rng, otherGuests(this.phase.guest))); this.out.push({ t: 'guest' });
    }
    return dmg;
  }
  /** Cada golpe que recibe el héroe anima la presentación. */
  private cheer() {
    const hp = Math.min(this.phase?.hype ?? 0, this.segmentsLeft * this.segHp - this.hp); if (hp <= 0 || this.practice) return;
    this.hp += hp; this.out.push({ t: 'hype', hp });
  }
  /** Estampa contra el objetivo algo lanzado desde `x`. Cuanto más lejos, menos fuerza lleva. */
  private slam(dmg: number, x: number) {
    const { far, near, min } = R.carry, k = Math.min(1, Math.max(min, (x - far) / (near - far)));
    this.crack(); this.charge(R.power.throw * k); return this.hurtBoss(dmg * k);
  }
  /** Cierra la fase y la puntúa. Los puntos de la nota no llevan el multiplicador de los objetos. */
  private finish(won: boolean) {
    this.done = true; this.stats.time = this.total - this.time;
    if (!this.phase) {
      const left = won ? this.time : 0; if (won) this.run.add(R.bonus.perfect + left * R.bonus.second);
      this.run.bonus = { broken: 1 - this.hp / this.maxHp, left, perfect: won, points: this.run.score - this.scoreBefore }; return;
    }
    if (this.phase.secret) { if (won) this.run.add(R.host.prize); this.run.gala = { won, points: this.run.score - this.scoreBefore }; return; }
    const p = judge(this.phase.id, won, this.stats);
    this.run.add(R.pts.grade[p.grade]!); this.run.phases.push({ ...p, points: this.run.score - this.scoreBefore });
  }
  /** En la de bonus la barra solo se gasta. Si se llenara, pegar al PC saldría gratis para la fase siguiente. */
  private charge(points: number) {
    if (!this.phase) return;
    const before = this.charges; this.fill(points * this.mul('charge'));
    if (this.charges > before) this.out.push({ t: 'charged', n: this.charges });
  }
  private fill(points: number) { this.run.power = Math.min(R.power.max * R.power.charge, this.run.power + points); }
  private spend(charges: number) { this.run.power -= charges * R.power.charge; }
  /** Con la nota al máximo sigue contando en `extra`, que alarga la cadena sin dar más daño. */
  private mark() { if (this.marks < R.maxMarks) this.marks++; else this.extra++; this.out.push({ t: 'grade', n: this.marks, extra: this.extra }); }
  private count() { this.combo++; this.comboLeft = R.comboWait; this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo); }
  private crack() {
    if (this.shielded) { this.shielded = false; this.out.push({ t: 'shieldBroken' }); }
    if (this.phase?.shield) this.openLeft = R.open;
  }

  /** Lanza un golpe, que sigue activo mientras el brazo o la pierna están extendidos. Al objetivo solo le da si no hay nada más delante. */
  punch(h: Hero): Move | undefined {
    if (!this.canPunch) return;
    const air = h.y > 10, low = !air && !!h.low, move: Move = air ? 'slap' : low ? 'low' : (['jab', 'cross', 'hook'] as const)[this.chain]!;
    this.punchCd = air ? 0.5 : low ? R.low.miss : R.chainEvery[this.chain]!;
    const base = air ? R.slap : low ? R.low.dmg : R.chain[this.chain]!;
    this.chain = air || low ? 0 : (this.chain + 1) % 3; this.chainLeft = R.chainReset;
    this.swing = { move, left: low ? R.low.active : R.active[move as Exclude<Move, 'low'>], hit: new Set() }; this.strike(h);
    if (!this.swing.hit.size && this.touches(h, FIELD.front, R.body.half) && h.facing > 0) {
      this.land(this.swing, 0);
      if (this.shielded) this.out.push({ t: 'blocked' });
      this.out.push({ t: 'hit', dmg: this.hurtBoss(base), move });
    }
    return move;
  }
  /** Tramo horizontal que cubre el golpe en curso, medido hacia donde mira el héroe. */
  get swingBox() { return this.swing && { from: R.body.half - R.back, to: this.swing.move === 'low' ? R.low.tip : R.fist, low: this.swing.move === 'low' }; }
  /** Si el golpe en curso toca algo centrado en `x` que ocupa `half` a cada lado. Lo ancho no cuenta por detrás, para que haya que girarse. */
  private touches(h: Hero, x: number, half: number) { const b = this.swingBox!, d = (x - h.x) * h.facing; return d + Math.min(half, R.body.half) > b.from && d - half <= b.to; }
  /** Apunta un blanco tocado. El primero de cada golpe suma el sello y el combo. */
  private land(s: Swing, id: number) {
    if (!s.hit.size) { this.count(); this.mark(); this.charge(R.power.hit); if (s.move === 'low') this.punchCd -= R.low.miss - R.low.every; }
    s.hit.add(id);
  }
  /** Golpea los proyectiles y enemigos que toca el golpe en curso, una vez cada uno. */
  private strike(h: Hero) {
    const w = this.swing; if (!w) return;
    const { move } = w, low = move === 'low', light = R.fists[move] === 1, inReach = (y: number) => (low ? y < R.body.crouch : y >= R.body.fist && h.y < y + 62 && y < h.y + 170);
    for (const s of this.shots) if (!s.mine && s.art !== 'nota' && this.touches(h, s.x, HALF[s.art]!) && inReach(s.y)) { this.giveBack(s, h); this.land(w, s.id); this.out.push({ t: 'returned', id: s.id }); this.add(R.pts.returned); }
    for (const f of this.foes) if (f.state !== 'flung' && !w.hit.has(f.id) && this.touches(h, f.x, R.body.half) && h.y < 110) {
      this.land(w, f.id);
      // El periodista se tapa con la revista. Los golpes fuertes le rompen la guardia a la primera.
      if (f.guard && light) { f.guard = false; f.dir = -h.facing; f.state = 'block'; f.left = R.foe.block; this.out.push({ t: 'foeBlock', id: f.id }); continue; }
      if (isGuest(f.kind)) {
        // El golpe fuerte rompe la guardia del director e interrumpe cualquier ataque. El flojo solo resta.
        if (f.state === 'guard' && light) { this.out.push({ t: 'foeBlock', id: f.id }); continue; }
        this.hurtFoe(f, R.fists[move]);
        if (f.hp > 0) { this.out.push({ t: 'foeHit', id: f.id, move }); if (!light) this.daze(f); continue; }
      } else this.hurtFoe(f, f.hp);
      this.out.push({ t: 'foeHit', id: f.id, move });
      // De pie siempre lo manda contra el objetivo, por encima del héroe si estaba detrás. La patada lo tumba hacia donde mira.
      if (low) this.fling(f, h.facing); else this.fling(f, 1, h.facing < 0);
    }
  }
  private fling(f: Foe, dir: number, over = false) { f.state = 'flung'; f.dir = dir; f.from = f.x; f.over = over; this.add(R.pts.foe); }
  /** Gancho al enemigo más cercano o, si no hay, al objetivo. Rompe cualquier guardia. Contra el objetivo gasta todos los sellos, contra un enemigo solo los que hagan falta y al fallar ninguno. */
  shoryu(h: Hero, motion = false): boolean {
    if (!this.free || this.shoryuCd > 0 || h.y > 10) return false;
    this.rise = R.shoryu.safe; this.shoryuCd = R.shoryu.every; this.lag = R.shoryu.miss; this.chain = 0; this.swing = undefined; this.out.push({ t: 'rise' });
    this.upper = { motion, left: R.shoryu.active }; this.uppercut(h);
    return true;
  }
  /** Busca blanco para el gancho en curso. Al acertar acorta la espera. */
  private uppercut(h: Hero) {
    const u = this.upper; if (!u) return;
    const k = R.shoryu, gap = (x: number) => (x - h.x) * h.facing;
    const f = this.foes.filter((e) => e.state !== 'flung' && gap(e.x) > -R.back && gap(e.x) < k.reach).sort((p, q) => Math.abs(p.x - h.x) - Math.abs(q.x - h.x))[0];
    if (!f && !(h.facing > 0 && gap(FIELD.front) <= k.reach)) return;
    this.upper = undefined; this.lag -= k.miss - k.lag;
    this.count(); if (u.motion && this.phase) this.add(R.pts.motion);
    const force = k.force + (u.motion ? k.motion.force : 0), marks = f ? Math.min(this.marks, Math.max(0, f.hp - force)) : this.marks;
    this.marks -= marks; if (marks) this.extra = 0;
    this.charge(R.power.hit + R.power.burst * R.burst[marks]!);
    if (f) {
      f.guard = false; this.hurtFoe(f, force + marks); if (f.hp > 0) this.daze(f); else this.fling(f, 1, h.facing < 0);
      this.out.push({ t: 'shoryu', x: f.x, marks, dmg: 0, foe: f.id }); return;
    }
    if (this.shielded) this.out.push({ t: 'blocked' });
    this.out.push({ t: 'shoryu', x: FIELD.front, marks, dmg: this.hurtBoss(k.dmg + (u.motion ? k.motion.dmg : 0) + R.burst[marks]! * k.burst) });
  }
  /** Lo del objetivo vuelve al objetivo. Lo de un enemigo vuelve hacia él, si sigue en pie. */
  private giveBack(s: Shot, h: Hero) {
    const o = this.foes.find((f) => f.id === s.owner), v = R.shot.speed * R.shot.back;
    s.mine = true; s.gravity = undefined;
    if (s.owner === undefined) { s.over = s.x; s.vx = v; s.vy = 0; return; }
    s.vx = v * (o ? Math.sign(o.x - s.x) || h.facing : h.facing); s.vy = o ? ((80 - s.y) * v) / Math.max(1, Math.abs(o.x - s.x)) : 0;
  }
  /** El orbe se lleva todos los sellos, vaya hacia donde vaya. */
  special(h: Hero, motion = false): boolean {
    if (!this.free || this.specialCd > 0) return false;
    this.specialCd = R.specialEvery;
    const marks = this.marks; this.marks = this.extra = 0;
    const o: Orb = { id: ++this.ids, x: h.x, y: h.y + R.orb.height, dir: h.facing, base: R.orb.base + (motion ? R.orb.motion : 0), marks, motion, wait: R.orb.wait, hit: new Set() };
    this.orbs.push(o); this.out.push({ t: 'orb', id: o.id });
    return true;
  }
  private moveOrbs(dt: number) {
    for (const o of [...this.orbs]) {
      if ((o.wait -= dt) > 0) continue;
      const step = o.dir * R.orb.speed * dt; let gone = false;
      // Cubre todo el tramo recorrido en este paso para no saltarse a nadie.
      const touches = (x: number, w: number) => { const d = (x - o.x) * o.dir; return d > -w && d < Math.abs(step) + w; };
      // Los proyectiles se los lleva por delante sin perder fuerza.
      const shots = this.shots.filter((s) => !s.mine && s.art !== 'nota' && touches(s.x, 36) && Math.abs(s.y - o.y) < 60).map((s) => ({ x: s.x, hit: () => { this.dropShot(s); return false; } }));
      const foes = this.foes.filter((f) => f.state !== 'flung' && !o.hit.has(f.id) && o.y < R.foeHeight && touches(f.x, 34)).map((f) => ({ x: f.x, hit: () => this.orbFoe(o, f) }));
      // Por orden de contacto, hasta que se queda sin fuerza.
      for (const k of [...shots, ...foes].sort((p, q) => (p.x - q.x) * o.dir)) if (!gone) gone = k.hit();
      o.x += step;
      if (!gone && o.x > FIELD.front) {
        gone = true; this.count(); if (this.shielded) this.out.push({ t: 'blocked' });
        this.charge(R.power.burst * R.burst[o.marks]!);
        if (o.motion && this.phase) this.add(R.pts.motion);
        const dmg = this.hurtBoss(o.marks ? R.burst[o.marks]! : R.orb.chip);
        this.out.push({ t: 'burst', marks: o.marks, dmg, motion: o.motion });
      }
      if (gone || o.x < -60) { this.orbs = this.orbs.filter((x) => x !== o); this.out.push({ t: 'orbGone', id: o.id }); }
      if (this.done) return;
    }
  }
  /** Golpea a un enemigo y descuenta la fuerza gastada. Devuelve si el orbe se ha agotado. */
  private orbFoe(o: Orb, f: Foe): boolean {
    o.hit.add(f.id); this.count(); let force = o.base + o.marks; const before = force;
    if (f.guard) {
      f.guard = false; force--;
      if (!force) { f.dir = -o.dir; f.state = 'block'; f.left = R.foe.block; this.out.push({ t: 'foeBlock', id: f.id }); return true; }
    }
    const dmg = Math.min(force, f.hp); force -= dmg; this.knock(f, dmg, o.dir);
    const spent = before - force, base = Math.min(o.base, spent); o.base -= base; o.marks -= spent - base;
    this.charge(R.power.burst * R.burst[spent - base]!);
    return force === 0;
  }
  private knock(f: Foe, dmg: number, dir: number) {
    this.hurtFoe(f, dmg); const down = f.hp <= 0; this.out.push({ t: 'foeOrb', id: f.id, down });
    if (down) this.fling(f, dir); else { this.daze(f); f.x = Math.max(R.minX, Math.min(FIELD.front - 20, f.x + dir * R.foe.push)); }
  }
  private hurtFoe(f: Foe, dmg: number) {
    const d = Math.min(f.hp, dmg); f.hp -= d; this.stats.dealt += d * R.foe.worth;
    if (f.loot) { this.recover(f); this.daze(f); }
  }
  /** Devuelve a la barra lo que llevaba la envidiosa. */
  private recover(f: Foe) { if (!f.loot) return; this.fill(f.loot); f.loot = 0; this.out.push({ t: 'recovered' }); }
  /** Nunca acorta un aturdimiento más largo. */
  private daze(f: Foe, left: number = R.foe.dazed) { f.left = f.state === 'dazed' ? Math.max(f.left, left) : left; f.state = 'dazed'; }
  private dropShot(s: Shot, dmg = 0) { this.shots = this.shots.filter((x) => x !== s); this.out.push({ t: 'shotGone', id: s.id, dmg }); }
  private sweep() {
    for (const f of this.foes) { this.recover(f); this.out.push({ t: 'foeGone', id: f.id }); }
    this.foes = []; this.clear(); for (const s of this.shots) this.dropShot(s);
  }
  /** Olvida lo que aún no ha entrado. */
  private clear() { this.queue = []; this.aiming = 0; this.act = undefined; }
  useSuper(): boolean {
    if (!this.canPhil) return false;
    this.spend(R.power.phil); this.sweep(); this.crack();
    this.out.push({ t: 'super' }); this.hurtBoss(R.philDmg);
    return true;
  }
  /** Sasel no entiende de protecciones ni de resistencias. El reloj lo para la escena, que no llama a tick. */
  invoke(): boolean {
    if (!this.canInvoke) return false;
    this.spend(R.power.sasel); this.sweep(); this.crack();
    this.storm = R.storm.time; this.bolt = R.storm.every;
    this.out.push({ t: 'sasel', dmg: this.wound(R.saselDmg) });
    return true;
  }
  private thunder(dt: number, h: Hero) {
    if (this.storm <= 0) return;
    this.storm -= dt; if ((this.bolt -= dt) > 0) return;
    this.bolt += R.storm.every;
    const near = <T extends { x: number }>(xs: T[]) => xs.sort((p, q) => Math.abs(p.x - h.x) - Math.abs(q.x - h.x))[0];
    const f = near(this.foes.filter((e) => e.state !== 'flung' && e.x > 0)), s = near(this.shots.filter((e) => !e.mine && e.art !== 'nota')), x = f?.x ?? s?.x;
    if (s) this.dropShot(s);
    if (f) {
      f.guard = false; this.hurtFoe(f, R.storm.force);
      if (f.hp > 0) this.daze(f); else { this.add(R.pts.foe); this.foes = this.foes.filter((e) => e !== f); this.out.push({ t: 'foeGone', id: f.id }); }
    }
    this.out.push({ t: 'bolt', dmg: this.wound(this.phase?.secret ? R.storm.gala : R.storm.dmg), x });
  }
  addFoe(x: number, kind: FoeKind = 'pipero') { const f: Foe = { id: ++this.ids, kind, guard: kind === 'periodista', hp: isGuest(kind) ? R.guests[kind].hp : R.foe.hp, x, from: x, state: 'walk', left: 0, dir: 1 }; this.foes.push(f); this.out.push({ t: 'foe', id: f.id }); return f; }
  /** Avisa antes de que entre el obstáculo, para dar tiempo a girarse, agacharse o saltar. */
  aimShot(art = this.phase!.shots.length > 1 ? pick(this.run.rng, this.phase!.shots) : this.phase!.shots[0]!) { this.warn(art); }
  private warn(art: string, y: number = ALOFT.includes(art) ? R.shot.high : R.shot.y) { this.coming = [art, y]; this.aiming = R.shot.aim; this.lull = art === 'nota' ? R.host.every : R.shot.aim + R.shot.lull; this.out.push({ t: 'aim', y }); }
  addShot(art = this.phase!.shots[0]!, y: number = ALOFT.includes(art) ? R.shot.high : R.shot.y) { return this.launch({ art, x: R.shot.from, y, vx: art === 'nota' ? R.host.speed : R.shot.speed, vy: 0 }); }
  private launch(p: Omit<Shot, 'id' | 'mine'>) { const s: Shot = { ...p, id: ++this.ids, mine: false }; this.shots.push(s); this.out.push({ t: 'shot', id: s.id }); return s; }
  /** Con el héroe en el suelo apunta a los pies, para que se pueda saltar, o recto por lo alto, para que se pueda agachar. */
  private fire(f: Foe, h: Hero) {
    const far = R.ranged[f.kind], k = far ?? R.guests.galan, y = far?.high ?? R.muzzle, x = f.x + 40 * f.dir, dx = h.x - x || f.dir, dy = (h.y > 10 ? h.y + 70 : far?.high ?? R.feet) - y, d = Math.hypot(dx, dy);
    this.launch({ art: k.art, x, y, vx: (dx / d) * k.speed, vy: (dy / d) * k.speed, owner: f.id });
  }
  /** Tiro en arco que cae donde está el héroe ahora. Se esquiva moviéndose. */
  private lob(f: Foe, h: Hero) {
    const k = R.guests.comercial, x = f.x + 40 * f.dir;
    this.launch({ art: k.art, x, y: R.muzzle, vx: (h.x - x) / k.fly, vy: (R.feet - R.muzzle) / k.fly + (k.gravity * k.fly) / 2, gravity: k.gravity, owner: f.id });
  }
  private hurtHero(stun: number = R.stun) {
    if (this.stun > 0 || this.safe > 0 || this.rise > 0) return;
    this.stun = stun; this.lag = 0; this.swing = this.upper = undefined; this.safe = stun + R.safe; this.stats.hurt++; this.out.push({ t: 'hurt' });
    this.combo = 0; this.chain = 0; if (!this.practice) { this.marks = this.extra = 0; this.time = Math.max(0.01, this.time - this.run.difficulty.hurt); }
    this.cheer();
  }

  tick(dt: number, h: Hero) {
    if (this.done) return;
    this.punchCd -= dt; this.specialCd -= dt; this.shoryuCd -= dt; this.lag = Math.max(0, this.lag - dt); this.rise = Math.max(0, this.rise - dt); this.stun = Math.max(0, this.stun - dt); this.safe = Math.max(0, this.safe - dt);
    if (this.combo && (this.comboLeft -= dt) <= 0) this.combo = 0;
    if (this.chain && (this.chainLeft -= dt) <= 0) this.chain = 0;
    const slow = dt * this.run.difficulty.tempo;
    if (!this.practice) {
      this.time = Math.max(0, this.time - dt);
      if (this.time === 0) { this.run.over = !!this.phase && !this.phase.secret; this.finish(false); this.out.push({ t: 'timeout' }); return; }
      if (this.openLeft > 0 && (this.openLeft -= dt) <= 0) this.shielded = true;
      // Si no cabe nadie más, la llegada espera a que haya hueco.
      const s = this.phase;
      if (s && this.act?.kind !== 'finale' && (this.nextFoe -= slow) <= 0 && this.foes.length < R.foe.max) { this.nextFoe = s.foeEvery * this.pace; const { rng, difficulty } = this.run; let kind = pick(rng, !s.secret && difficulty.elite && rng() < difficulty.elite ? ELITE : s.foes); if (R.ranged[kind] && this.foes.some((f) => R.ranged[f.kind] || isGuest(f.kind))) kind = 'pipero'; for (const e of this.effects) kind = PICKUPS[e.kind].only ?? kind; this.addFoe(-40, kind); }
      this.lull -= slow; if (!s?.secret) this.nextShot -= slow;
      if (s?.secret) this.present(slow, s);
      // Una secuela pasa delante de los anuncios nuevos. Nunca hay dos avisos a la vez.
      if (this.lull <= 0) { const next = this.queue.shift(); if (next) this.warn(...next); else if (s && !s.secret && this.nextShot <= 0) { this.nextShot = s.shotEvery * this.pace * (0.8 + this.run.rng() * 0.4); this.aimShot(); } }
      this.drops = this.drops.filter((t) => { if (this.total - this.time < t) return true; this.drop(this.run.drops.next(), R.pickup.minX + this.run.rng() * R.pickup.spanX); return false; });
    }
    this.movePickups(dt, h);
    this.thunder(dt, h); if (this.done) return;
    if (this.aiming > 0 && (this.aiming -= slow) <= 0) this.addShot(...this.coming);
    // El golpe se comprueba antes de mover nada, para que gane al proyectil que llega a la vez.
    this.strike(h); this.uppercut(h);
    if (this.swing && (this.swing.left -= dt) <= 0) this.swing = undefined;
    if (this.upper && (this.upper.left -= dt) <= 0) this.upper = undefined;
    this.moveOrbs(dt); if (this.done) return;
    this.moveFoes(slow, h); if (!this.done) this.moveShots(slow, h);
  }
  /** Si queda algo por entrar o por esquivar. */
  private get pending() { return this.aiming > 0 || this.queue.length > 0 || this.shots.some((s) => !s.mine); }
  /** Turnos del presentador. Solo empieza algo cuando no queda nada por esquivar, para que nada se junte. */
  private present(dt: number, s: Phase) {
    const k = R.host, a = this.act, rng = this.run.rng, busy = this.pending || this.foes.some((f) => f.kind === 'galan' && f.state === 'windup');
    if (a && a.left > 0) {
      if ((a.left -= dt) > 0) return;
      if (a.kind === 'finale') this.queue.push(...pick(rng, k.patterns).map((y): [string, number] => ['nota', y]));
      else { const [p, q] = s.shots as [string, string]; this.queue.push(...(rng() < 0.5 ? [p, q] : [q, p]).map((x): [string] => [x])); }
      return;
    }
    if (a && (a.kind === 'premiere' || !busy)) this.act = undefined;
    if (busy || this.act) return;
    this.nextShot -= dt;
    if (this.total - this.time >= (this.finales[0] ?? Infinity)) { this.finales.shift(); this.act = { kind: 'finale', left: k.warn }; this.out.push({ t: 'finale' }); }
    else if (this.nextShot <= 0) { this.nextShot = s.shotEvery * this.pace * (0.8 + rng() * 0.4); this.act = { kind: 'premiere', left: k.premiere }; this.out.push({ t: 'premiere' }); }
  }
  private moveFoes(dt: number, h: Hero) {
    for (const f of [...this.foes]) {
      if (this.done) return;
      if (this.act?.kind === 'finale' && f.state !== 'flung' && f.state !== 'dazed') continue;
      const d = h.x - f.x, far = R.ranged[f.kind], near = far ? Math.abs(d) < far.range && f.x >= R.minX : Math.abs(d) < R.foe.range;
      if (f.state === 'flung') {
        // Lo que sale despedido por un golpe no va al ritmo de los enemigos.
        f.x += (f.dir * R.foe.fling * dt) / this.run.difficulty.tempo;
        if (f.x > FIELD.front) { this.add(R.pts.thrown); this.out.push({ t: 'thrown', dmg: this.slam(R.kinds[f.kind].dmg, f.from) }); }
        if (f.x > FIELD.front || f.x < -60) { this.foes = this.foes.filter((x) => x !== f); this.out.push({ t: 'foeGone', id: f.id }); }
      } else if (isGuest(f.kind) && f.state !== 'dazed') this.moveGuest(f, f.kind, dt, h);
      else if (f.state === 'walk' && f.kind === 'revendedor') {
        // Embiste en línea recta y no se gira. Saltarlo también vale.
        f.x += f.dir * R.kinds.revendedor.speed * dt;
        if (Math.abs(h.x - f.x) < R.foe.touch && h.y < 70) this.hurtHero();
        if (f.x > FIELD.front - 10) { this.foes = this.foes.filter((x) => x !== f); this.out.push({ t: 'foeGone', id: f.id }); }
      } else if (f.state === 'walk') { f.dir = far && f.x < R.minX ? 1 : Math.sign(d) || 1; if (near) { f.state = 'windup'; f.left = far?.windup ?? R.foe.windup; } else f.x += f.dir * R.kinds[f.kind].speed * dt; }
      // El ritmo no cambia lo que dura un aturdimiento.
      else if ((f.left -= f.state === 'dazed' ? dt / this.run.difficulty.tempo : dt) <= 0) {
        if (f.state === 'windup' && far) { f.dir = Math.sign(d) || 1; this.fire(f, h); f.state = 'rest'; f.left = far.rest; }
        else if (f.state === 'windup') { if (Math.abs(d) < R.foe.range + 20 && h.y < 70) this.hurtHero(); f.state = 'rest'; f.left = R.foe.rest; } else f.state = 'walk';
      }
    }
  }
  private moveGuest(f: Foe, kind: GuestKind, dt: number, h: Hero) {
    const k = R.guests[kind], d = h.x - f.x, face = Math.sign(d) || 1, go = (s: Foe['state'], left: number) => { f.state = s; f.left = left; };
    if (f.state === 'walk') {
      f.dir = f.x < R.minX ? 1 : face;
      if (Math.abs(d) >= k.range || f.x < R.minX) { f.x += f.dir * R.kinds[kind].speed * dt; return; }
      // El beso pide saltar y un anuncio alto, agacharse. Nunca van a la vez.
      if (kind === 'galan' && (this.act || this.pending)) return;
      const turn = (f.turns = (f.turns ?? 0) + 1);
      if (kind === 'director') go('guard', R.guests.director.guard);
      else if (kind === 'galan' && turn % 2) { go('pose', k.windup); this.out.push({ t: 'pose' }); }
      else { f.ammo = kind === 'comercial' ? R.guests.comercial.burst : 1; go('windup', k.windup); }
    } else if (f.state === 'flee') {
      if ((f.left -= dt) > 0) return;
      f.dir = -1; f.x -= R.guests.envidioso.flee * dt;
      if (f.x < -40) { this.foes = this.foes.filter((x) => x !== f); this.out.push({ t: 'foeGone', id: f.id }); }
    } else if ((f.left -= dt) <= 0) {
      if (f.state === 'guard') { f.dir = face; go('windup', k.windup); return; }
      if (f.state === 'rest') { f.state = 'walk'; return; }
      if (f.state === 'pose') {
        this.out.push({ t: 'flash' });
        // El destello solo deslumbra a quien lo mira de cerca y desde el suelo.
        if (Math.abs(d) < k.range && h.facing === -face && h.y < 30) this.hurtHero();
      } else if (kind === 'director') { if (d * f.dir > -20 && Math.abs(d) < k.range + 20 && h.y < 70) this.hurtHero(R.guests.director.stun); }
      else if (kind === 'envidioso') { if (d * f.dir > -20 && Math.abs(d) < k.range + 20 && h.y < 70 && this.rob(f)) return; }
      else {
        f.dir = face; if (kind === 'comercial') this.lob(f, h); else this.fire(f, h);
        if (--f.ammo! > 0) { f.left = R.guests.comercial.every; return; }
      }
      go('rest', k.rest);
    }
  }
  /** Agarra al héroe y sale corriendo con parte de una carga. Con la barra vacía solo pega. Devuelve si se lleva algo. */
  private rob(f: Foe) {
    if (this.stun > 0 || this.safe > 0 || this.rise > 0) return false;
    if (this.run.power <= 0) { this.hurtHero(); return false; }
    const k = R.guests.envidioso; f.loot = Math.min(k.steal, this.run.power); this.run.power -= f.loot; f.state = 'flee'; f.left = k.grab;
    this.stun = k.grab; this.safe = k.grab + R.safe; this.lag = 0; this.swing = this.upper = undefined; this.out.push({ t: 'stolen', id: f.id }); return true;
  }
  drop(kind: PickupId, x: number) { const p: Pickup = { id: ++this.ids, kind, x, y: R.pickup.from, left: R.pickup.stay }; this.pickups.push(p); this.out.push({ t: 'pickup', id: p.id }); return p; }
  private movePickups(dt: number, h: Hero) {
    this.effects = this.effects.filter((e) => (e.left -= dt) > 0);
    this.pickups = this.pickups.filter((p) => {
      if (p.y > 0) p.y = Math.max(0, p.y - R.pickup.speed * dt); else p.left -= dt;
      const taken = Math.abs(p.x - h.x) < R.pickup.width && h.y < p.y + R.pickup.height && p.y < h.y + 150;
      if (taken) this.take(p.kind);
      if (taken || p.left <= 0) { this.out.push({ t: 'pickupGone', id: p.id }); return false; }
      return true;
    });
  }
  private take(kind: PickupId) {
    this.out.push({ t: 'pickupTaken', kind }); const { daze, every } = PICKUPS[kind];
    if (daze) {
      this.clear();
      for (const s of this.shots) if (!s.mine) this.dropShot(s);
      for (const f of this.foes) if (f.state !== 'flung') this.daze(f, daze);
      return;
    }
    this.effects = [...this.effects.filter((e) => e.kind !== kind), { kind, left: R.pickup.effect }];
    if (every) this.nextFoe = Math.min(this.nextFoe, 0.3);
  }
  private moveShots(dt: number, h: Hero) {
    for (const s of [...this.shots]) {
      const t = s.mine ? dt / this.run.difficulty.tempo : dt;
      if (s.gravity) s.vy -= s.gravity * t;
      s.x += s.vx * t; s.y += s.vy * t;
      // Un tiro en arco solo acierta al caer, porque puede salir pegado al héroe.
      const rising = !!s.gravity && s.vy > 0;
      if (s.y < 0) { this.dropShot(s); continue; }
      if (s.x > FIELD.front && s.vx > 0 && s.y < R.bossHeight) {
        // Salvo con `hype` y las notas de la gala, un disparo esquivado de espaldas también daña al objetivo, aunque menos que uno devuelto.
        const back = s.mine && s.owner === undefined; if (back && SEQUEL[s.art]) this.queue.push([SEQUEL[s.art]!]);
        this.dropShot(s, back ? this.slam(R.shot.dmg, s.over!) : this.phase?.hype || s.art === 'nota' ? 0 : this.hurtBoss(R.stray));
      } else if (!s.mine && !rising && this.rise <= 0 && Math.abs(s.x - h.x) < R.shot.width && s.y > h.y - 22 && s.y < h.y + (h.low ? R.body.crouch : R.body.stand)) { this.hurtHero(); this.dropShot(s); }
      else if (s.mine && s.owner !== undefined) {
        const f = this.foes.find((k) => k.state !== 'flung' && Math.abs(k.x - s.x) < 40 && s.y < R.foeHeight);
        if (f) { this.dropShot(s); this.knock(f, R.foe.hp, Math.sign(s.vx)); }
      }
      if (this.shots.includes(s) && ((s.x < -40 && s.vx < 0) || s.x > FIELD.width + 40 || s.y > 560)) this.dropShot(s);
      if (this.done) return;
    }
  }
  drain(): Ev[] { const e = this.out; this.out = []; return e; }
}
