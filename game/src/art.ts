import Phaser from 'phaser';
import meta from './art.json';
import { draw, hero } from './heroes';
/** Estilo del arte. Los ficheros `hd` miden el doble y los `px` la mitad, y ambos se ven igual de grandes. */
type Style = 'hd' | 'px';
type Sheet = { w: number; h: number; n: number; ox: number; oy: number };
const M = meta as { sheets: Record<string, Sheet>; images: string[] };
const KEY = 'bonus-estilo';
let style: Style = (() => { try { return localStorage.getItem(KEY) === 'px' ? 'px' : 'hd'; } catch { return 'hd'; } })();
export const getStyle = () => style;
function setStyle(s: Style) { style = s; try { localStorage.setItem(KEY, s); } catch { /* modo privado */ } }
/** Pasa al otro estilo. La escena tiene que reiniciarse para cargarlo. */
export const swapStyle = () => setStyle(style === 'hd' ? 'px' : 'hd');
/** Estilo al que lleva el botón de cambiar, no el que se está viendo. */
export const otherStyle = () => (style === 'hd' ? 'RETRO' : 'REMASTER DEL REMAKE');
const K = { hd: 0.5, px: 2 };
export function loadArt(s: Phaser.Scene) {
  const st = style, d = st === 'hd' ? 1 : 4;
  for (const [k, m] of Object.entries(M.sheets)) if (!s.textures.exists(`${st}_${k}`)) s.load.spritesheet(`${st}_${k}`, `art/${st}/${k}.webp`, { frameWidth: m.w / d, frameHeight: m.h / d });
  for (const k of M.images) if (!s.textures.exists(`${st}_${k}`)) s.load.image(`${st}_${k}`, `art/${st}/${k}.webp`);
}
const BREATH = Array.from({ length: 160 }, (_, i) => (i % 2 ? 35 : 36));
/** Fotogramas y duración en milisegundos de cada animación. Sin `sheet` usa la hoja del protagonista. */
const ANIMS: Record<string, { sheet?: string; f: number[]; ms: number[]; loop?: boolean }> = {
  reposo: { f: [0, 1, 2, 3], ms: [170, 150, 170, 150], loop: true },
  andar: { f: [4, 5, 6, 7, 8, 9], ms: [85, 85, 85, 85, 85, 85], loop: true },
  jab: { f: [10, 11, 12], ms: [35, 110, 80] },
  cross: { f: [13, 14, 15], ms: [40, 130, 90] },
  hook: { f: [16, 17, 18, 19], ms: [50, 45, 190, 110] },
  slap: { f: [20, 21], ms: [60, 260] },
  subir: { f: [22, 23], ms: [50, 2000] },
  caer: { f: [24], ms: [2000] },
  dolor: { f: [25], ms: [420] },
  gana: { f: [26], ms: [4000] },
  pierde: { f: [27], ms: [4000] },
  orbe: { f: [29, 30, 31, 32], ms: [70, 50, 200, 90] },
  // La bajada (34) sale al empezar y no vuelve hasta pasados 48 s, que es lo que dura la respiración.
  agachado: { f: [34, ...BREATH], ms: [60, ...BREATH.map(() => 300)], loop: true },
  golpebajo: { f: [37, 38, 39], ms: [40, 130, 90] },
  shoryu: { f: [40, 41, 42, 43, 44, 45], ms: [60, 60, 120, 240, 160, 100] },
  poder: { f: [33], ms: [4000] },
  pipero: { sheet: 'pipero', f: [0, 1, 2, 3], ms: [110, 110, 110, 110], loop: true },
  periodista: { sheet: 'periodista', f: [0, 1, 2, 3], ms: [140, 140, 140, 140], loop: true },
  director: { sheet: 'director', f: [0, 1, 2, 3], ms: [150, 150, 150, 150], loop: true },
  comercial: { sheet: 'comercial', f: [0, 1, 2, 3], ms: [130, 130, 130, 130], loop: true },
  galan: { sheet: 'galan', f: [0, 1, 2, 3], ms: [140, 140, 140, 140], loop: true },
  envidioso: { sheet: 'envidioso', f: [0, 1, 2, 3], ms: [120, 120, 120, 120], loop: true },
  pochos: { sheet: 'pochos', f: [0, 1], ms: [900, 500], loop: true },
  aplauso: { sheet: 'pochos', f: [6, 7], ms: [130, 110], loop: true },
  pipera: { sheet: 'pipera', f: [0, 1, 2, 3], ms: [120, 120, 120, 120], loop: true },
  ofendido: { sheet: 'ofendido', f: [0, 1, 2, 3], ms: [105, 105, 105, 105], loop: true },
  revendedor: { sheet: 'revendedor', f: [0, 1, 2, 3], ms: [70, 70, 70, 70], loop: true },
};
export function setupArt(s: Phaser.Scene) {
  const st = style;
  if (st === 'px') for (const k of [...Object.keys(M.sheets), ...M.images]) s.textures.get(`px_${k}`).setFilter(Phaser.Textures.FilterMode.NEAREST);
  for (const [k, a] of Object.entries(ANIMS)) if (!s.anims.exists(`${st}_${k}`)) s.anims.create({ key: `${st}_${k}`, frameRate: 1000, repeat: a.loop ? -1 : 0, frames: a.f.map((frame, i) => ({ key: `${st}_${a.sheet ?? hero().sheet}`, frame, duration: a.ms[i] })) });
}
export const hasArt = (s: Phaser.Scene, k: string) => s.textures.exists(`${style}_${k}`);
export function sprite(s: Phaser.Scene, sheet: string, x: number, y: number, frame = 0) {
  const m = M.sheets[sheet]!; return s.add.sprite(x, y, `${style}_${sheet}`, frame).setOrigin(m.ox / m.w, m.oy / m.h).setScale(K[style]);
}
/** Rival de la pantalla de victoria, con la altura en píxeles de pantalla. */
export function bust(s: Phaser.Scene, n: number, x: number, y: number, h: number) {
  const o = sprite(s, 'jefes', x, y, n); return o.setScale(h / o.height);
}
/** Imagen suelta con la altura en píxeles de pantalla. */
export function image(s: Phaser.Scene, k: string, x: number, y: number, h: number) { const i = s.add.image(x, y, `${style}_${k}`); return i.setScale(h / i.height); }
export function play(o: Phaser.GameObjects.Sprite, a: string, keep = false, startFrame = 0) { return o.play({ key: `${style}_${a}`, startFrame }, keep); }
export const playing = (o: Phaser.GameObjects.Sprite) => (o.anims.isPlaying ? o.anims.getName().slice(3) : '');
export const heroFace = (won: boolean) => (won ? draw(hero().faces.win) : hero().faces.lose);
