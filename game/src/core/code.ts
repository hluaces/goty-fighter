import { DIFFICULTIES, GOTYS } from './config';
import { Run } from './run';
/** Versión del formato. Hay que subirla si cambia el orden de los campos o de las listas. */
const VERSION = 1;
const BETS: readonly string[] = [GOTYS.pet, GOTYS.winner, ...GOTYS.nominees, ...GOTYS.jokes];
/**
 * Máximo de cada campo, en orden: versión, dificultad, apuesta, derrota, puntos antes de la porra, tres notas, bonus jugado, vida que le quedó en %, puntos del bonus y fase secreta.
 * En las notas y la apuesta, 0 indica que falta.
 */
const MAX = [VERSION, DIFFICULTIES.length - 1, BETS.length, 1, 9999999, 7, 7, 7, 1, 100, 99999, 2];
/** Resume la partida en base64 para una URL. Por dentro son números, como `1.2.2.0.8400.6.5.7.1.38.174.0`. `before` es la puntuación antes de la porra. */
export function encode(run: Run, before: number) {
  const b = run.bonus, grades = run.graded.map((s) => (run.result(s.id)?.grade ?? -1) + 1);
  const fields = [VERSION, DIFFICULTIES.findIndex((d) => d.id === run.difficulty.id), BETS.indexOf(run.bet) + 1, Number(run.over), before, ...grades, Number(!!b), b ? Math.floor((1 - b.broken) * 100) : 0, b?.points ?? 0, run.gala ? 1 + Number(run.gala.won) : 0];
  return btoa(fields.join('.')).replace(/=+$/, '');
}
/** Rehace la partida sin sumar la porra, o nada si el código no es válido. */
export function decode(code: string): Run | undefined {
  let text: string; try { text = atob(code); } catch { return; }
  if (!/^\d+(\.\d+)*$/.test(text)) return;
  const f = text.split('.').map(Number); if (f.length !== MAX.length || f[0] !== VERSION || f.some((n, i) => n > MAX[i]!)) return;
  const [, level, bet, over, before, g1, g2, g3, played, rest, points, gala] = f as [number, number, number, number, number, number, number, number, number, number, number, number];
  const run = new Run(0, DIFFICULTIES[level]); run.bet = BETS[bet - 1] ?? ''; run.over = !!over; run.score = before;
  [g1, g2, g3].forEach((g, i) => { if (g) run.phases.push({ stage: run.graded[i]!.id, won: g > 1, grade: g - 1, points: 0, stats: { time: 0, maxCombo: 0, dealt: 0, hurt: 0 }, grades: { time: 0, maxCombo: 0, dealt: 0, hurt: 0 } }); });
  // El medio punto evita que el redondeo baje el porcentaje al volver a calcularlo.
  if (played) run.bonus = { broken: 1 - (rest + 0.5) / 100, left: 0, perfect: rest === 0, points };
  if (gala) run.gala = { won: gala === 2, points: 0 };
  return run;
}
