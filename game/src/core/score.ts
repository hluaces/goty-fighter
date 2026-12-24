import type { PhaseId } from './config';
/** Lo que se mide en una fase. `dealt` cuenta también el daño a enemigos y `hurt` es el número de golpes recibidos. */
export interface PhaseStats { time: number; maxCombo: number; dealt: number; hurt: number }
export type Metric = keyof PhaseStats;
/** Notas de 0 a 6, con el mismo significado que `GRADES`. */
export interface PhaseResult { stage: PhaseId; won: boolean; stats: PhaseStats; grades: Record<Metric, number>; grade: number; points: number }
/** Resultado de la fase secreta, que solo suma puntos. */
export interface GalaResult { won: boolean; points: number }
/** Resultado de la fase de bonus. No tiene nota ni entra en la final. `broken` es la parte destruida, de 0 a 1, y `left` los segundos que sobraron. */
export interface BonusResult { broken: number; left: number; perfect: boolean; points: number }
export const METRICS: { id: Metric; name: string }[] = [
  { id: 'time', name: 'TIEMPO' }, { id: 'maxCombo', name: 'COMBO MÁXIMO' }, { id: 'dealt', name: 'DAÑO HECHO' }, { id: 'hurt', name: 'GOLPES RECIBIDOS' },
];
/** Mínimo de cada nota, de 2/10 a ULTRAGOTY. En `time` son segundos gastados y en `hurt` golpes, y ahí menos es mejor. */
const LIMITS: Record<Metric, readonly number[]> = {
  time: [36, 30, 24, 18, 14, 11], maxCombo: [5, 9, 15, 21, 27, 33], dealt: [220, 330, 400, 460, 510, 570], hurt: [6, 4, 3, 2, 1, 0],
};
const LESS: readonly Metric[] = ['time', 'hurt'];
const gradeOf = (m: Metric, v: number) => LIMITS[m].filter((l) => (LESS.includes(m) ? v <= l : v >= l)).length;
export function judge(stage: PhaseId, won: boolean, stats: PhaseStats): Omit<PhaseResult, 'points'> {
  const grades = Object.fromEntries(METRICS.map(({ id }) => [id, gradeOf(id, stats[id])])) as Record<Metric, number>;
  return { stage, won, stats, grades, grade: won ? Math.round(METRICS.reduce((a, { id }) => a + grades[id], 0) / METRICS.length) : 0 };
}
/** Media de las notas, con un cero por cada fase sin jugar. */
export const totalGrade = (grades: readonly number[]) => Math.floor(grades.reduce((a, g) => a + g, 0) / Math.max(1, grades.length));
