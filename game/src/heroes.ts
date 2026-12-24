/** Todo lo que pertenece al protagonista. Los villanos, Phil, Sasel y el resto del mundo van en `phrases.ts`. */
import { Bag } from './core/rng';
import type { PhaseId } from './core/config';
import type { Fx } from './sfx';
/** `sound` es el grito. */
type Move = { name: string; sound: Fx };
interface HeroProfile {
  name: string; bio: string;
  /** Rótulos del mapa, a la salida y a la llegada del avión. */
  map: { from: string; to: string };
  /** Hoja de animaciones. Todas siguen el orden de fotogramas de `art.ts`. */
  sheet: string;
  /** Retratos grandes. Los de ganar salen por turnos y `award` es el de la fase secreta. */
  faces: { win: string[]; lose: string; award: string };
  moves: { orb: Move; shoryu: Move };
  /** Lo que dice en combate. `lose` sale junto a su retrato en la pantalla de derrota. */
  phrases: Record<'burst' | 'segment' | 'lose' | 'rare', string[]>;
  /** Lo que dice al ganar cada fase. */
  wins: Record<PhaseId, string[]>;
  /** Título de quien pierde. */
  casual: string;
  /** Nombres de los rangos, de menos a más. Los puntos de cada uno están en `config.ts`. */
  ranks: [string, string, string, string, string];
}
const LUENGAZO: HeroProfile = {
  name: 'LUENGAZO', bio: 'Gamer mítico lucense. HUMILDE.',
  map: { from: 'Abella (la buena)', to: 'ABELLA (LA MALA)' },
  sheet: 'heroe',
  faces: { win: ['retrato_gana1', 'retrato_gana2', 'retrato_gana3', 'retrato_gana4'], lose: 'retrato_pierde', award: 'goty_mano' },
  moves: { orb: { name: 'LUENGUKEN', sound: 'orb' }, shoryu: { name: 'LUENGORYUKEN', sound: 'shoryu' } },
  phrases: {
    burst: ['TRUE AS FUCK', 'VAYA JUEGARRAL', 'PÁIPERS GONNA PÁIP', 'Y SI NO, DESMIÉNTEMELO', 'ESTO NO ES UN MEME, ES UN FACTÍSIMO', 'PARA VOSOTROS, PIPEADORES', 'JOURNEY >>>> GRIS', 'TAL CUAL', 'SE VIENE', 'GOOD SHIT', 'GOL EN LAS GAUNAS', 'DURÍSIMO, MIS PANAS', 'SIN DUDA', 'LEGO LA MURALLA DE LUGO'],
    segment: ['OTRO GOTY', 'MADRE MÍA', 'GAME CHANGER', 'QUÉ MARAVILLA', '100% RAZÓN. PROFETA Y SABIO.', 'PLAYSTATION GOES THIRD PARTY'],
    lose: ['F EN EL CHAT', 'REST IN POWER', 'AY, LOS FEELINGS', 'VAITE DEITAR JOSÉ MANUEL', 'NO PUEDE SER', 'MECAGO EN MI VIDA', 'OTRA VEZ', 'NO SÉ, RICK', 'A VER HÉCTOR MARIA, Y ESTO QUE?', 'SNIF SNIF'],
    rare: ['STADIA, ESE MITO, COLOSO, TITÁN QUE NUNCA FALLARÁ', 'RETROFERROL. ABRIL 2017. NEVER FORGET.', 'TODOS LOS TOKENS DEL MES FUNDIDOS EN ESTE GOTARDO AL QUE ESTÁS JUGANDO AHORA MISMO', 'LLEVO MÁS CERVEZA ENCIMA QUE DIOS'],
  },
  wins: {
    prensa: ['OTRO SÍNTOMA DE LA DEBACLE PIPERA. NEVER FORGET.', 'TE PONGO UN 5.8. Y PORQUE HOY ESTOY GENEROSO.', 'GUARDA EL MALETÍN, QUE TE VA A HACER FALTA PARA LA MUDANZA.', 'TU LÍNEA EDITORIAL HA DURADO MENOS QUE UN EXCLUSIVO.', 'PUBLICA ESTO EN PORTADA. A DOBLE PÁGINA.'],
    consola: ['¿PS5 PRO? ESO ES DE PARGUELAS.', '800 PAVOS Y NI LECTOR NI REFLEJOS.', 'BETTER ON PS5 PRO, DECÍAS. EL SUELO SÍ QUE SE VE MEJOR.', 'PÁIPERS GONNA PÁIP. TRUE AS FUCK.', 'APÚNTAME LA DEVOLUCIÓN. SIN TICKET Y SIN CAJA.'],
    remake: ['CUARENTA MINUTOS DE PRESENTACIÓN Y NI UN JUEGO NUEVO.', 'REMAKE DEL REMASTER. TE PONGO UN 5.8 REMASTERIZADO.', 'EL TRÁILER, BIEN. EL JUEGO YA LO TENÍA.', 'DEVUELVE LOS CHIPS, ENVIDIOSA.', 'EL +10 € TE LO DEVUELVO DE UN GOLPE.'],
    gala: ['LO LEÍSTEIS AQUÍ PRIMERO.', 'HUMILDE. EXCELENTE GAMER. Y AHORA, GOTY.', 'EL DISCURSO, EN MENOS DE 30 SEGUNDOS: TRUE AS FUCK.', 'GRACIAS. LO PONGO EN LA ESTANTERÍA, AL LADO DE MI HUMILDAD.'],
  },
  casual: 'GAMER MÁS PUTO CASUAL',
  ranks: ['POBRE PASS', 'UN 5.8', 'ALCALDE DE LA ABELLA', 'EL SINNER DE LA ZONA NOBLE DE LUGO', 'GOTY COMO LA COPA DE UN PINO'],
};
/** Protagonista de la partida. */
export const hero = (): HeroProfile => LUENGAZO;

const bags = new Map<readonly unknown[], Bag<unknown>>();
/** Saca un elemento de una lista fija, sin repetir hasta agotarla. */
export function draw<T>(list: readonly T[]): T {
  if (!bags.has(list)) bags.set(list, new Bag<unknown>(list, Math.random));
  return bags.get(list)!.next() as T;
}
