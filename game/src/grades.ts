import type Phaser from 'phaser';
import { GRADES } from './core/config';
import { sfx } from './sfx';
import { txt } from './ui';
/** Color de cada nota, de suspenso a obra maestra. */
export const GRADE_COLORS = ['#9aa3b5', '#ff4a3d', '#ff8a3d', '#ffd23d', '#9be84a', '#ffd700', '#ff7bff'];
/** Estampa una nota que cae desde grande. */
export function stamp(s: Phaser.Scene, x: number, y: number, n: number, size: number) {
  const t = txt(s, x, y, GRADES[n]!, size, GRADE_COLORS[n]).setAngle(-5).setScale(2.4).setAlpha(0);
  s.tweens.add({ targets: t, scale: 1, alpha: 1, duration: 120, ease: 'Cubic.in' });
  return t;
}
/** El tampón suena más agudo cuanto mejor es la nota. */
export const tick = (n: number) => sfx('stamp', 2 ** ((n - 1) / 4));
/** Remate de una nota global. GOTY y ULTRAGOTY tienen sintonía propia. */
export function fanfare(n: number) { if (n === 6) sfx('ultragoty'); else if (n === 5) sfx('goty'); else if (n) sfx('medalla'); else sfx('stamp', 0.6); }
