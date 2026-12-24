import { Run } from './core/run';
import { DIFFICULTIES, SECRET } from './core/config';
export const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]!;
/** Solo dura hasta recargar la página. La primera fase de cada visita es el entrenamiento. */
let done = false;
export const trained = () => done;
export const setTrained = () => { done = true; };
export const G = { tutorial: false, run: new Run(newSeed()), difficulty: DIFFICULTIES[1] as (typeof DIFFICULTIES)[number] };
const WINS = 'bonus-ganadas'; let wins = 0;
/** Partidas ganadas que faltan para que la fase secreta salga con cualquier nota. */
export const winsLeft = () => Math.max(0, SECRET.runs - wins);
/** Apunta una partida ganada y devuelve cuántas van en este navegador. En modo privado solo cuenta las de esta visita. */
export function countWin() {
  try { wins = Math.max(wins, Number(localStorage.getItem(WINS)) || 0); } catch { /* modo privado */ }
  wins++; try { localStorage.setItem(WINS, `${wins}`); } catch { /* modo privado */ }
  return wins;
}
