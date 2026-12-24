/** Tarjeta de la partida para guardar o compartir. Se dibuja y se queda en el navegador, sin subir nada. */
import { GRADES, RULES } from './core/config';
import type { Run } from './core/run';
import { GRADE_COLORS } from './grades';
import { hero } from './heroes';
import { FONT } from './ui';
export const CARD = { w: 1200, h: 630 };
/** Premio de la porra, ya escrito. */
export const BONUS = `×${RULES.betBonus.toLocaleString('es-ES')}`;
/** Nota final solo en cifras. El título de cada una sale de `levels`. */
const SCORES = [...GRADES.slice(0, 5), '10/10', '11/10'];
/** Línea dorada de quien gana la fase secreta. */
const AWARD = 'GOTY ENTREGADO EN MANO';
/** En es-ES las cifras de cuatro dígitos solo llevan punto de millares si se fuerza. */
export const num = (n: number) => n.toLocaleString('es-ES', { useGrouping: true });

/** El bonus en una línea, o nada si no se llegó a jugar. */
const extra = ({ bonus: b }: Run) => b && `BONUS: PC DE DEBEJOTA ${b.perfect ? 'REVENTADO' : `AL ${Math.floor((1 - b.broken) * 100)} %`} (+${num(b.points)})`;

/** `before` es la puntuación antes de la porra. `pixel` conserva los cuadrados del arte retro. */
export function drawCard(run: Run, before: number, face: CanvasImageSource & { width: number; height: number }, pixel: boolean) {
  const { w, h } = CARD, canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  const c = canvas.getContext('2d')!, win = !run.over;
  /** Escribe centrado en `x` y encoge la letra hasta que quepa en `max`. */
  const write = (t: string, x: number, y: number, size: number, color: string | CanvasGradient, max: number, italic = false) => {
    const font = (px: number) => { c.font = `${italic ? 'italic ' : ''}${px}px ${FONT}`; };
    font(size); const fit = Math.min(size, (size * max) / c.measureText(t).width); font(fit);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = Math.max(5, fit / 7); c.strokeStyle = '#000'; c.strokeText(t, x, y); c.fillStyle = color; c.fillText(t, x, y);
  };
  const box = (x: number, y: number, bw: number, bh: number, fill: string, edge: string) => { c.fillStyle = fill; c.fillRect(x, y, bw, bh); c.lineWidth = 4; c.strokeStyle = edge; c.strokeRect(x, y, bw, bh); };

  c.fillStyle = win ? '#0b2a5c' : '#4a0d14'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#ffffff12'; for (let a = 0; a < 12; a++) { c.beginPath(); c.moveTo(240, 290); c.arc(240, 290, 1200, (a * Math.PI) / 6, ((a + 0.5) * Math.PI) / 6); c.fill(); }
  c.imageSmoothingEnabled = !pixel;
  const fw = Math.min(490, (510 * face.width) / face.height), fh = (fw * face.height) / face.width; c.drawImage(face, 245 - fw / 2, 536 - fh, fw, fh);

  if (!win) { c.save(); c.translate(235, 462); c.rotate(-0.05); box(-215, -27, 430, 54, '#ffd54a', '#000'); write(`EL ${hero().casual}`, 0, 1, 38, '#fff', 400); c.restore(); }

  const gold = c.createLinearGradient(0, 30, 0, 110); gold.addColorStop(0.1, '#fff3a0'); gold.addColorStop(0.55, '#ff9a00'); gold.addColorStop(0.95, '#d01818');
  write('GOTY FIGHTER', 825, 68, 88, gold, 660, true);
  const cell = 690 / run.graded.length;
  run.graded.forEach((s, i) => {
    const p = run.result(s.id), x = 480 + (i + 0.5) * cell;
    box(x - cell / 2 + 7, 130, cell - 14, 130, '#000000a0', p ? GRADE_COLORS[p.grade]! : '#667');
    write(s.name, x, 160, 28, '#fff', cell - 34); write(p ? GRADES[p.grade]! : 'NO JUGADA', x, 215, p ? 56 : 32, p ? GRADE_COLORS[p.grade]! : '#889', cell - 40);
  });
  const bonus = extra(run); if (bonus) write(bonus, 825, 281, 22, run.bonus!.perfect ? '#ffd700' : '#cfd6e6', 670);
  write('NOTA FINAL', 640, 315, 30, '#cfd6e6', 300);
  c.save(); c.translate(640, 385); c.rotate(-0.09); write(SCORES[run.grade]!, 0, 0, 112, GRADE_COLORS[run.grade]!, 310); c.restore();
  write(run.betHit ? `${num(before)} ${BONUS}` : 'PUNTOS', 990, 315, 30, run.betHit ? '#9be89b' : '#cfd6e6', 330);
  write(num(run.score), 990, 378, 100, '#fff', 340);
  write(hero().levels[run.grade]!, 825, run.gala?.won ? 462 : 484, run.gala?.won ? 50 : 66, GRADE_COLORS[run.grade]!, 680);
  if (run.gala?.won) { const shine = c.createLinearGradient(480, 0, 1170, 0); shine.addColorStop(0, '#ffb000'); shine.addColorStop(0.5, '#fff3a0'); shine.addColorStop(1, '#ffb000'); write(AWARD, 825, 510, 36, shine, 670); }

  box(-4, 536, w + 8, 98, '#000000e0', '#fff');
  write(hero().name, 235, 536, 44, '#ffd54a', 400); write(run.difficulty.name, 235, 590, 32, '#fff', 400);
  write(`${run.betHit ? 'PORRA ACERTADA' : 'PORRA FALLADA'}: ${run.bet}`, 825, 585, 42, run.betHit ? '#9be89b' : '#ff7b6b', 670);
  return canvas;
}
export const pngFile = (canvas: HTMLCanvasElement) => new Promise<File | undefined>((ok) => canvas.toBlob((b) => ok(b ? new File([b], 'goty-fighter.png', { type: 'image/png' }) : undefined), 'image/png'));
export const shareText = (run: Run) => [
  `🥊 GOTY FIGHTER: ${num(run.score)} puntos`, `🏆 ${hero().levels[run.grade]}`,
  `⭐ Nota final: ${SCORES[run.grade]} (${run.graded.map((s) => GRADES[run.result(s.id)?.grade ?? -1] ?? 'no jugada').join(' · ')})`,
  ...(run.gala?.won ? [`🤝 ${AWARD}`] : []),
  ...(run.bonus ? [`🖥️ ${extra(run)}`] : []),
  `🎮 ${run.difficulty.name}`, `🔮 Porra: ${run.bet} ${run.betHit ? `✅ ${BONUS}` : '❌'}`,
].join('\n');

/** Lo que permite el navegador con una imagen. Por http en red local no hay ni compartir ni portapapeles. */
export const canShareImage = (file: File) => !!navigator.canShare?.({ files: [file] });
export const canCopyImage = () => !!navigator.clipboard && 'ClipboardItem' in window;
/** Hay que llamarla dentro del gesto, con el fichero ya creado, o Safari la rechaza. */
export const shareImage = (file: File) => navigator.share({ files: [file] });
export const copyImage = (file: File) => navigator.clipboard.write([new ClipboardItem({ 'image/png': file })]);
export function saveImage(file: File) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.append(a); a.click(); a.remove();
  // Safari lee el fichero después del clic.
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
/** Devuelve si ha podido copiar. El último recurso enseña el texto para copiarlo a mano. */
export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* sin contexto seguro o sin permiso */ }
  const area = document.createElement('textarea'); area.value = text; area.readOnly = true; area.style.cssText = 'position:fixed;top:0;opacity:0;user-select:text;-webkit-user-select:text'; document.body.append(area); area.select(); area.setSelectionRange(0, text.length);
  const ok = document.execCommand('copy'); area.remove();
  if (!ok) window.prompt('Copia tu puntuación:', text);
  return ok;
}
