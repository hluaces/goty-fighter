import { hero } from '../heroes';
export type StageId = 'prensa' | 'consola' | 'bonus' | 'remake' | 'gala';
/** Fases con rival, reloj que se puede agotar y nota. */
export type PhaseId = Exclude<StageId, 'bonus'>;
export type FoeKind = 'pipero' | 'periodista' | 'revendedor' | 'pipera' | 'ofendido' | 'director' | 'comercial' | 'galan' | 'envidioso';
/** Enemigo especial de cada fase. Entra una vez, al romper el primer tramo. */
export type GuestKind = 'director' | 'comercial' | 'galan' | 'envidioso';
export interface Phase {
  id: PhaseId; name: string; goal: string; hp: number; foeEvery: number; shotEvery: number;
  /** Lo que lanza el objetivo. Los de `ALOFT` van por lo alto y los demás por el suelo. */
  shots: string[]; foes: FoeKind[]; guest: GuestKind;
  /** Protección que solo se abre estampando algo contra el objetivo. */
  shield?: true;
  /** Vida que recupera el objetivo con cada golpe que recibe el héroe, sin rehacer los tramos rotos. A cambio, lo que se esquiva no le hace daño. */
  hype?: number;
  /** Segundos de reloj, si no son los de siempre. */
  time?: number;
  /** Fase secreta. No lleva nota y perderla no acaba la partida. */
  secret?: true;
}
/** Fase sin enemigos ni derrota. */
interface Bonus { id: 'bonus'; name: string; goal: string; hp: number }
export type Stage = Phase | Bonus;

/** Orden de una partida. */
export const STAGES: readonly Stage[] = [
  { id: 'prensa', name: 'HOBBY PIPEROLAS', goal: 'REVIENTA LA SEDE', hp: 345, foeEvery: 3.2, shotEvery: 5, shots: ['maletin'], foes: ['pipero', 'pipero', 'periodista', 'pipera'], guest: 'director' },
  { id: 'consola', name: 'PIPERSTATION 5 PRO', goal: 'REVIENTA LA CONSOLA', hp: 420, foeEvery: 3, shotEvery: 3.4, shots: ['fps'], foes: ['pipero', 'revendedor', 'pipera', 'ofendido'], guest: 'comercial' },
  { id: 'bonus', name: 'BONUS STAGE', goal: 'EL PC DE DEBEJOTA: SU PC DE MIERDA NO CORRE ESTE JUEGO', hp: 560 },
  { id: 'remake', name: 'STATE OF REMAKE', goal: 'REVIENTA LA PRESENTACIÓN\nCADA GOLPE QUE RECIBAS SUBE EL HYPE', hp: 440, foeEvery: 2.2, shotEvery: 2.6, shots: ['av_remaster', 'av_10'], foes: ['pipero', 'pipero', 'pipera'], guest: 'envidioso', hype: 35 },
];
/** Fase secreta, que se añade al final de la partida que la merece. */
export const GALA: Phase = { id: 'gala', name: 'GALA DE OJOS POCHOS', goal: 'EL GOTY TIENE ESCUDO\nDEVUELVE LOS ANUNCIOS PARA ABRIRLO', hp: 960, foeEvery: 2.4, shotEvery: 2, shots: ['av_anuncio', 'av_premiere'], foes: ['pipero', 'pipero', 'periodista'], guest: 'galan', shield: true, time: 45, secret: true };
/** Para ver la fase secreta tras ganar la última basta una nota `grade` o más, una nota `bet` o más con la porra acertada, o llevar `runs` partidas ganadas en el mismo navegador. */
export const SECRET = { grade: 3, bet: 2, runs: 3 } as const;
/** Anuncios que van por lo alto. Se esquivan agachándose y se devuelven de pie. */
export const ALOFT: readonly string[] = ['av_10', 'av_remake', 'av_premiere'];
/** Lo que ni los ultras ni la tormenta borran. Hay que esquivarlo. */
export const UNSTOPPABLE: readonly string[] = ['grito', 'nota'];
/** Lo que vuelve una vez cuando un anuncio devuelto se estampa contra el objetivo. */
export const SEQUEL: Record<string, string> = { av_remaster: 'av_remake' };

/** Posiciones en píxeles de pantalla. */
export const FIELD = { left: 30, right: 650, front: 700, width: 960 } as const;

/** Velocidades en píxeles por segundo, distancias en píxeles y tiempos en segundos. */
export const RULES = {
  time: 40, segments: 3,
  chain: [3, 3, 7], chainEvery: [0.24, 0.26, 0.44], chainReset: 0.7, slap: 9, comboWait: 1.6,
  reach: 112, back: 24,
  maxMarks: 6, burst: [0, 2, 5, 18, 36, 54, 74], specialEvery: 0.6,
  /** `base` y `motion` son la fuerza del orbe sin contar sellos. `wait` es lo que tarda en salir de las manos. */
  orb: { speed: 900, height: 75, wait: 0.06, chip: 2, base: 1, motion: 2 },
  /** Patada baja, la única que alcanza lo que va por el suelo. `tip` es hasta dónde llega el pie y `active` los segundos que sigue golpeando. Tras dar en algo se repite a los `every` segundos y al aire a los `miss`. */
  low: { dmg: 2, every: 0.34, miss: 0.95, tip: 147, active: 0.17 },
  /** Hasta dónde llega el puño desde el centro del héroe, y los segundos que cada uno sigue golpeando. */
  fist: 78, active: { jab: 0.14, cross: 0.17, hook: 0.28, slap: 0.3 },
  /** Alto del cuerpo de pie y agachado, altura mínima de lo que alcanza un puño de pie y mitad del ancho de un enemigo. */
  body: { stand: 150, crouch: 84, fist: 40, half: 34 },
  /** Gancho ascendente a un solo objetivo. `dmg` es el daño al objetivo sin sellos y `burst` multiplica lo que valen en el orbe. `force` es la vida que quita a un enemigo. `motion` se suma con el movimiento real. `lag` y `miss` son los segundos sin poder actuar si acierta y si falla. */
  shoryu: { reach: 95, active: 0.2, dmg: 5, burst: 1.3, force: 3, motion: { dmg: 4, force: 1 }, speed: 600, safe: 0.32, lag: 0.63, miss: 1.1, every: 0.9 },
  /** Barra de especial. Cada carga son 100 puntos. `hit` es lo que suma un golpe, `throw` algo estampado contra el objetivo y `burst` cada punto de daño de los sellos gastados. Un golpe suelto carga poco para que no compense aporrear. */
  power: { charge: 100, max: 2, phil: 1, sasel: 2, hit: 1, throw: 20, burst: 0.7 },
  philDmg: 80, saselDmg: 180,
  /** Tormenta que deja Sasel. Dura `time` segundos y cada `every` cae un rayo que quita `dmg` al objetivo y `force` al enemigo más cercano, y borra un proyectil. En la fase secreta cada rayo quita solo `gala` al objetivo, para que no se gane sola. */
  storm: { time: 5, every: 0.5, dmg: 10, gala: 5, force: 3 },
  foe: { range: 62, windup: 0.55, rest: 1, block: 0.5, max: 3, fling: 900, touch: 40, hp: 2, dazed: 0.6, push: 60, worth: 10 },
  kinds: { pipero: { speed: 120, dmg: 22 }, periodista: { speed: 85, dmg: 34 }, revendedor: { speed: 330, dmg: 28 }, pipera: { speed: 110, dmg: 22 }, ofendido: { speed: 130, dmg: 24 }, director: { speed: 95, dmg: 60 }, comercial: { speed: 110, dmg: 60 }, galan: { speed: 100, dmg: 60 }, envidioso: { speed: 125, dmg: 60 } },
  /** Vida que quita cada golpe a los especiales. A los demás los tumba cualquiera. */
  fists: { jab: 1, cross: 1, hook: 2, slap: 2, low: 1 },
  /** El director se cubre `guard` segundos y luego golpea. El comercial lanza `burst` tiros en arco que tardan `fly` en caer donde estaba el héroe. El galán alterna destello y beso. La envidiosa agarra, se lleva `steal` puntos de la barra y huye a velocidad `flee`. `grab` es lo que dura el agarrón. */
  guests: {
    director: { hp: 7, range: 78, guard: 0.9, windup: 0.8, rest: 1.6, stun: 1 },
    comercial: { hp: 5, range: 380, windup: 0.9, rest: 2.4, burst: 3, every: 0.4, fly: 1, gravity: 900, art: 'fps' },
    galan: { hp: 5, range: 330, windup: 1, rest: 2, speed: 260, art: 'beso' },
    envidioso: { hp: 5, range: 70, windup: 0.9, rest: 1.8, steal: 60, flee: 235, grab: 0.35 },
  },
  /** Enemigos que disparan. Se paran a `range` del héroe y apuntan desde `muzzle` a los pies, o al cuerpo si está en el aire. Con `high` el tiro va recto a esa altura y pasa por encima de quien se agacha. */
  ranged: { pipera: { range: 430, windup: 0.8, rest: 1.7, speed: 260, art: 'mando' }, ofendido: { range: 520, windup: 0.9, rest: 2.3, speed: 370, art: 'grito', high: 132 } } as Partial<Record<FoeKind, { range: number; windup: number; rest: number; speed: number; art: string; high?: number }>>,
  /** Lo lanzado contra el objetivo pierde fuerza con la distancia. Desde `near` llega entero y desde `far`, con la parte `min`. */
  carry: { far: 60, near: 420, min: 0.25 },
  muzzle: 110, feet: 48, minX: 60, stray: 6, foeHeight: 170, bossHeight: 340,
  /** Obstáculos del objetivo. Van a ras de suelo y entran por la izquierda desde `from`, tras un aviso de `aim` segundos. `high` es la altura de los que van por lo alto, y `lull` el mínimo entre la entrada de uno y el aviso del siguiente. */
  shot: { speed: 330, dmg: 24, y: 28, width: 34, back: 2.4, aim: 0.7, from: -60, high: 132, lull: 0.5 },
  stun: 0.6, safe: 0.4, open: 5, shield: 0.35,
  /** Objetos que caen. `first` y `gap` son [mínimo, margen] en segundos hasta el primero y entre los demás. */
  pickup: { first: [3, 2], gap: [6, 2], minX: 120, spanX: 480, from: 430, speed: 300, stay: 7, effect: 8, width: 45, height: 50 },
  pts: { hp: 0.5, foe: 10, thrown: 15, returned: 20, destroyed: 100, motion: 15, grade: [0, 300, 600, 900, 1300, 1800, 2500] },
  /** El presentador de la gala. Levanta el brazo `premiere` segundos antes de cada tanda de anuncios. En los segundos `at` de la fase avisa durante `warn` y lanza uno de los `patterns`, que son las alturas de unas notas que salen cada `every`. `prize` son los puntos por ganar la fase. */
  host: { premiere: 0.8, at: [13, 30], warn: 1.2, every: 0.8, speed: 420, patterns: [[28, 132, 28, 132], [132, 28, 28, 132], [28, 28, 132, 28]], prize: 1000 },
  /** La fase de bonus dura `time` segundos. `perfect` son los puntos por destruirlo todo y `second` los de cada segundo que sobre. */
  bonus: { time: 20, perfect: 300, second: 25 },
  /** Multiplica la puntuación final si se acierta la porra. */
  betBonus: 1.25,
} as const;

/** Mitad del ancho con el que se dibuja cada proyectil. */
export const HALF: Record<string, number> = { maletin: 34, fps: 41, sobre: 29, av_premiere: 50, av_anuncio: 56, nota: 28, mando: 31, beso: 24, grito: 64, av_remaster: 48, av_remake: 46, av_10: 61 };

/** Nota del sello según los golpes acumulados. */
export const GRADES = ['0/10', '2/10', '5.8/10', '7/10', '9/10', 'GOTY', 'ULTRAGOTY'] as const;

export const ELITE: readonly FoeKind[] = ['revendedor', 'ofendido', 'pipera', 'periodista'];
const GUESTS: readonly GuestKind[] = ['director', 'comercial', 'galan', 'envidioso'];
/** Los especiales de las demás fases. */
export const otherGuests = (own: GuestKind) => GUESTS.filter((k) => k !== own);
/** `tempo` es el ritmo de los enemigos, los disparos, los avisos y las llegadas. Con 1 va a la velocidad que dicen las reglas y con menos, más despacio. `hurt` son los segundos que cuesta un golpe y `charge` multiplica lo que carga la barra. Con `elite`, esa parte de los enemigos sale de `ELITE`, desde la primera fase, y al romper el segundo tramo entra otro especial. La fase secreta no usa `elite`. */
export const DIFFICULTIES = [
  { id: 'pipero', name: 'PIPERO', hp: 0.75, every: 1.5, tempo: 0.85, hurt: 1.2, elite: 0, charge: 1, score: 0.8 },
  { id: 'gamer', name: 'TRUE GAMER', hp: 1, every: 1, tempo: 0.85, hurt: 1.2, elite: 0, charge: 1, score: 1 },
  { id: 'dios', name: 'MUY TÉCNICO DE DIOS', hp: 1.15, every: 0.8, tempo: 1.25, hurt: 2.4, elite: 0.5, charge: 0.85, score: 1.5 },
] as const;
export type Difficulty = Omit<(typeof DIFFICULTIES)[number], 'tempo' | 'charge'> & { tempo: number; charge: number };

/** El entrenamiento va más lento que cualquier nivel. */
export const COACH: Difficulty = { ...DIFFICULTIES[1], tempo: 0.6 };

export type PickupId = 'dia1' | 'pro' | 'pobre' | 'sanfroilan' | 'chusma';
/** Lo que cae del cielo. Los números multiplican mientras dura el efecto. `every` acorta la espera entre enemigos y entre obstáculos y `resist` el daño al objetivo. `only` es el único enemigo que llega. `daze` son los segundos de aturdimiento de los que limpian la pantalla, que no dejan efecto. */
export const PICKUPS: Record<PickupId, { name: string; charge?: number; resist?: number; score?: number; every?: number; only?: FoeKind; daze?: number }> = {
  dia1: { name: 'DÍA 1 GAME PASS', charge: 3 },
  pro: { name: 'BETTER ON PS5 PRO', resist: 0.6, score: 2 },
  pobre: { name: 'POBRE PASS', charge: 0.3 },
  sanfroilan: { name: 'SAN FROILÁN', every: 0.5, only: 'pipero', score: 1.5 },
  chusma: { name: 'SIN CHUSMA', daze: 3 },
};
const times = (n: number) => `X${n.toLocaleString('es-ES', { maximumFractionDigits: 1 })}`, less = (n: number) => `${Math.round((1 - n) * 100)} % MENOS`;
/** Lo que hace un objeto, en pocas palabras y con los números de sus reglas. */
export function explain(kind: PickupId): string {
  const { charge, resist, score, every, only, daze } = PICKUPS[kind], out: string[] = [];
  if (daze) return `BORRA TIROS ENEMIGOS Y ATURDE ${daze} s`;
  if (charge) out.push(`LA BARRA CARGA ${charge > 1 ? times(charge) : `UN ${less(charge)}`}`);
  if (every) out.push(`${only ? 'PIPEROS' : 'ENEMIGOS'} Y OBSTÁCULOS ${times(1 / every)}`);
  if (resist) out.push(`DAÑO ${less(resist)} SALVO ULTRA 2`);
  if (score) out.push(`PUNTOS ${times(score)}`);
  return `${out.join(', ')} (${RULES.pickup.effect} s)`;
}

/** La porra del GOTY 2026. Siempre salen el pronóstico de Luengazo y el ganador real, con `real` nominados y `fake` intrusos sorteados. */
export const GOTYS = {
  pet: 'CRIMSON DESERT', winner: 'GTA VI',
  nominees: ['007 FIRST LIGHT', 'CONTROL RESONANT', 'PHANTOM BLADE ZERO', 'RESIDENT EVIL REQUIEM', 'ZELDA: OCARINA OF TIME'],
  jokes: ['RAYMAN LEGENDS', 'STARFIELD', 'GRIS', 'ASTRO BOT', 'CONCORD 2', 'SILKSONG'],
  real: 2, fake: 2,
} as const;

