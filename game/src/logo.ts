/** Rótulo de ABELLACOM, dibujado a trazos para no depender de ninguna fuente. Medidas en píxeles, con la línea base en y = 0 y hacia arriba en negativo. */
const T = 20, X = 80, UP = 112, R = (X - T) / 2, MID = -X / 2, GAP = 15;
type Pen = (c: CanvasRenderingContext2D, x: number) => void;
const stem = (c: CanvasRenderingContext2D, x: number, top: number) => { c.moveTo(x, 0); c.lineTo(x, -top); };
const ring = (c: CanvasRenderingContext2D, x: number, from = 0, to = Math.PI * 2) => { c.moveTo(x + R * Math.cos(from), MID + R * Math.sin(from)); c.arc(x, MID, R, from, to); };
/** Ancho de cada letra sin contar el trazo, y cómo se dibuja desde su borde izquierdo. */
const GLYPHS: Record<string, [number, Pen]> = {
  A: [62, (c, x) => { c.moveTo(x, 0); c.lineTo(x, -UP + T / 2 + 31); c.arc(x + 31, -UP + T / 2 + 31, 31, Math.PI, 0); c.lineTo(x + 62, 0); c.moveTo(x, -38); c.lineTo(x + 62, -38); }],
  b: [2 * R, (c, x) => { stem(c, x, UP); ring(c, x + R); }],
  e: [2 * R, (c, x) => { c.moveTo(x, MID + 2); c.lineTo(x + 2 * R + T / 2, MID + 2); ring(c, x + R, Math.PI * 0.26, Math.PI * 2); }],
  l: [0, (c, x) => stem(c, x, UP)],
  a: [2 * R, (c, x) => { ring(c, x + R); stem(c, x + 2 * R, X); }],
  c: [2 * R - 12, (c, x) => ring(c, x + R, Math.PI * 0.24, Math.PI * 1.76)],
  o: [2 * R, (c, x) => ring(c, x + R)],
  m: [84, (c, x) => { stem(c, x, X); for (const k of [0, 42]) { c.moveTo(x + k, MID + 4); c.arc(x + k + 21, -X + T / 2 + 21, 21, Math.PI, 0); c.lineTo(x + k + 42, 0); } }],
};
/** Lienzo con el rótulo dentro de una cápsula, todo de un color. */
export function drawLogo(color: string) {
  const word = [...'Abellacom'], width = word.reduce((w, ch) => w + GLYPHS[ch]![0] + T + GAP, -GAP), padX = 70, padY = 44, line = 15;
  const cv = document.createElement('canvas'); cv.width = Math.ceil(width + padX * 2); cv.height = UP + padY * 2;
  const c = cv.getContext('2d')!; c.strokeStyle = color;
  c.lineWidth = line; c.beginPath(); c.roundRect(line / 2 + 1, line / 2 + 1, cv.width - line - 2, cv.height - line - 2, cv.height); c.stroke();
  c.translate(padX, cv.height - padY); c.lineWidth = T; c.beginPath();
  let x = T / 2; for (const ch of word) { const [w, pen] = GLYPHS[ch]!; pen(c, x); x += w + T + GAP; }
  c.stroke(); return cv;
}
