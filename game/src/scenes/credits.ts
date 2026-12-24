import Phaser from 'phaser';
import list from '../../audio/creditos.json';
import { hasArt, image } from '../art';
import { CONFIRM } from '../input';
import { music, sfx } from '../sfx';
import { H, W, htmlButton, txt } from '../ui';
type Credit = { uso: string; titulo: string; autor: string; licencia: string; licenciaUrl: string; url: string; cambios: string };
const PHASER: Credit = { uso: 'Motor del juego', titulo: 'Phaser', autor: 'Richard Davey, Phaser Studio Inc.', licencia: 'MIT', licenciaUrl: 'licencias/phaser.txt', url: 'https://phaser.io', cambios: 'Ninguno' };
/** Píxeles que mueve cada tecla. */
const KEYS: Record<string, number> = { ArrowDown: 60, ArrowUp: -60, PageDown: 300, PageUp: -300 };
/** Milisegundos antes de que la lista avance sola y su velocidad en píxeles por segundo. */
const WAIT = 1800, SPEED = 38;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
function link(cls: string, text: string, href: string) {
  const a = el('a', cls, text); a.href = href; a.target = '_blank'; a.rel = 'noopener';
  // El enlace suelta el foco para que el siguiente Enter vuelva al título y no abra otra vez la página.
  a.addEventListener('click', () => a.blur()); return a;
}
function row(c: Credit) {
  const r = el('div', 'fila'), info = el('div', 'info');
  info.append(el('div', 'uso', c.uso), el('div', 'titulo', c.titulo), el('div', 'dato', `Autor: ${c.autor}`), el('div', 'dato', `Cambios: ${c.cambios}`));
  // Lo hecho para el juego no tiene página que enlazar.
  r.append(info, ...(c.url ? [link('fuente', 'FUENTE', c.url)] : []), ...(c.licenciaUrl ? [link('licencia', c.licencia, c.licenciaUrl)] : c.licencia ? [el('div', 'licencia', c.licencia)] : [])); return r;
}
/** Autores y licencias en una lista HTML, para que los enlaces y el arrastre sean los del navegador. */
export class Credits extends Phaser.Scene {
  private box!: HTMLDivElement; private auto = false; private wait = 0; private at = 0;
  constructor() { super('credits'); }
  /** Las pruebas pasan su propia `lista`. */
  create(data: { lista?: Credit[] }) {
    music('titulo'); this.cameras.main.setBackgroundColor('#101018');
    if (hasArt(this, 'titulo')) image(this, 'titulo', W / 2, H / 2, H).setDisplaySize(W, H).setTint(0x30303c);
    txt(this, W / 2, 32, 'CRÉDITOS', 40, '#ffd54a');
    txt(this, W / 2, 70, 'Parodia sin ánimo de lucro, sin relación con ninguna de las marcas mencionadas.', 19);
    this.box = el('div', 'creditos'); this.box.append(...[...(data.lista ?? list), PHASER].map(row)); this.add.dom(W / 2, 270, this.box);
    htmlButton(this, W / 2, 500, 220, 62, 'VOLVER', () => this.back());
    this.auto = !matchMedia('(prefers-reduced-motion: reduce)').matches; this.wait = WAIT; this.at = 0;
    // El primer gesto deja el control a quien juega. Un enlace en movimiento cuesta de pulsar.
    const stop = () => { this.auto = false; };
    for (const k of ['wheel', 'pointerdown', 'pointermove', 'touchstart']) this.box.addEventListener(k, stop, { passive: true });
    this.input.keyboard!.on('keydown', (e: KeyboardEvent) => {
      stop(); const d = KEYS[e.code];
      if (d) { e.preventDefault(); this.box.scrollTop += d; return; }
      if (e.repeat) return;
      // Con un enlace o el botón enfocado, Enter y Espacio son del navegador.
      const own = document.activeElement?.matches('#g a, #g button') && ['Enter', 'Space'].includes(e.code);
      if (e.code === 'Escape' || (CONFIRM.includes(e.code) && !own)) this.back();
    });
  }
  update(_: number, ms: number) {
    if (!this.auto || (this.wait -= ms) > 0) return;
    // La posición se lleva aparte porque el navegador redondea `scrollTop`.
    this.at += (SPEED * ms) / 1000; this.box.scrollTop = this.at;
  }
  private back() { sfx('ok'); this.scene.start('intro', { titulo: true }); }
}
