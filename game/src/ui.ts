import Phaser from 'phaser';
import { onDevice } from './mando';
import { FONT } from './theme';
export const W = 960, H = 540, GROUND = 456;
export const GREEN = 0x107c10, PURPLE = 0x8a1fd1;

export function txt(s: Phaser.Scene, x: number, y: number, t: string, size = 24, color = '#fff', wrap = 0) {
  return s.add.text(x, y, t, { fontFamily: FONT, fontSize: size, color, stroke: '#000', strokeThickness: Math.max(3, size / 7), align: 'center', wordWrap: wrap ? { width: wrap } : undefined }).setOrigin(0.5);
}
/** Mantiene al día un texto que nombra teclas o botones. */
export function live(t: Phaser.GameObjects.Text, make: () => string) { t.setText(make()); t.once('destroy', onDevice(() => t.setText(make()))); return t; }
/** Doce rayos que salen de un punto, para los fondos. */
export function sunburst(s: Phaser.Scene, x: number, y: number, radius: number, color: number, alpha: number) {
  const g = s.add.graphics({ x, y }).fillStyle(color, alpha); for (let a = 0; a < 12; a++) g.slice(0, 0, radius, (a * Math.PI) / 6, ((a + 0.5) * Math.PI) / 6).fillPath();
  return g;
}
/** Rayo verde de Sasel que cae hasta `y`. `drift` es cuánto se tuerce en cada tramo. */
export function lightning(g: Phaser.GameObjects.Graphics, x: number, y: number, drift = 50) {
  // Se traza desde abajo para que acabe en `x`.
  let at = x; const pts = Array.from({ length: 8 }, (_, i) => new Phaser.Math.Vector2(i ? (at += (Math.random() - 0.5) * drift) : at, y * (1 - i / 7)));
  g.lineStyle(12, 0x7cfc00, 0.5).strokePoints(pts).lineStyle(4, 0xffffff).strokePoints(pts);
}
export function button(s: Phaser.Scene, x: number, y: number, w: number, h: number, label: string, fn: () => void, color = GREEN) {
  const r = s.add.rectangle(x, y, w, h, color).setStrokeStyle(3, 0xffffff).setInteractive({ useHandCursor: true });
  const t = txt(s, x, y, label, 20, '#fff', w - 12);
  r.on('pointerdown', fn);
  return { r, t };
}
/** Botón HTML sobre el lienzo. Compartir y copiar necesitan un `click` del navegador, y Phaser lo anula en táctil. `fn` recibe el botón para cambiarle el texto. */
export function htmlButton(s: Phaser.Scene, x: number, y: number, w: number, h: number, label: string, fn: (b: HTMLButtonElement) => void, color = GREEN) {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
  b.style.cssText = `width:${w}px;height:${h}px;background:#${color.toString(16).padStart(6, '0')}`;
  b.addEventListener('click', () => fn(b)); return s.add.dom(x, y, b);
}
