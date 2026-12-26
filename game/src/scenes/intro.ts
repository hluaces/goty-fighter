import Phaser from 'phaser';
import { drawLogo } from '../logo';
import { audio, loadSounds, music, sfx } from '../sfx';
import { FONT } from '../theme';
import { H, PURPLE, W, live, txt } from '../ui';
import { hasArt, image, loadArt, otherStyle, setupArt, swapStyle } from '../art';
import { CONFIRM } from '../input';
import { padLabels } from '../mando';
import { installHint } from '../pantalla';
import { G } from '../state';
import { onSound, soundOn, toggleSound } from '../sonido';
/** Opciones del título, con su centro y el ancho de su zona táctil. */
const MENU = [
  { label: () => 'JUGAR', x: 130, y: 438, w: 230 },
  { label: () => 'ENTRENAMIENTO', x: 375, y: 438, w: 260 },
  { label: () => 'CRÉDITOS', x: 150, y: 490, w: 220 },
  { label: () => `SONIDO: ${soundOn() ? 'SÍ' : 'NO'}`, x: 375, y: 490, w: 230 },
  { label: () => `PONER GRÁFICOS ${otherStyle()}`, x: 727, y: 490, w: 446 },
];
/** Opciones de cada fila, para moverse con las flechas. */
const ROWS = [[0, 1], [2, 3, 4]];
/** Milisegundos hasta el golpe final de la sintonía. */
const HIT = 2350;
/** Arranque de recreativa con la moneda, el logo de la compañía inventada y el título. */
export class Intro extends Phaser.Scene {
  /** Vale 0 en la moneda, 1 en el logo, 2 mientras entra el título y 3 con el menú listo. */
  private stage = 0; private cur = 0; private items: Phaser.GameObjects.Text[] = [];
  constructor() { super('intro'); }
  preload() {
    const t = txt(this, W / 2, H / 2, '', 26, '#8fb0ff'); this.load.on('progress', (v: number) => t.setText(`CARGANDO ${Math.round(v * 100)} %`)); this.load.once('complete', () => t.destroy()); loadArt(this);
  }
  /** Con `titulo` se salta la moneda y el logo, al volver de los créditos. */
  create(data: { titulo?: boolean; cur?: number }) {
    this.cur = data.cur ?? 0;
    setupArt(this); this.stage = 0; this.cameras.main.setBackgroundColor('#000');
    this.input.on('pointerdown', (_: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      // En el título, tocar fuera de las opciones también empieza la partida.
      if (this.stage === 3) this.choose(Number(over[0]?.name || 0)); else this.next();
    });
    this.input.keyboard!.on('keydown', (e: KeyboardEvent) => {
      if (e.repeat || ['ShiftLeft', 'ControlLeft', 'AltLeft', 'MetaLeft'].includes(e.code)) return;
      if (this.stage !== 3) this.next();
      else if (e.code.startsWith('Arrow')) { sfx('move'); this.mark(this.step(e.code)); }
      else if (CONFIRM.includes(e.code)) this.choose(this.cur);
    });
    this.events.once('shutdown', onSound(() => { if (this.stage === 3) this.mark(this.cur); }));
    if (data.titulo) { this.title(); return; }
    const coin = txt(this, W / 2, H / 2, 'INSERTA 20 DUROS', 38, '#ffd54a'); live(txt(this, W / 2, H / 2 + 56, '', 20, '#aaa'), () => (padLabels() ? 'Pulsa un botón' : 'Pulsa una tecla o toca la pantalla'));
    if (installHint()) txt(this, W / 2, 500, 'Para pantalla completa: Compartir → Añadir a pantalla de inicio', 20, '#8fa3c8');
    this.tweens.add({ targets: coin, alpha: 0.15, duration: 420, yoyo: true, repeat: -1 });
  }
  private next() {
    if (this.stage === 0) { 
      this.tweens.killAll(); this.children.removeAll(true); this.stage = 1; audio();
      // La animación espera a la sintonía para ir a la vez, pero no más de dos segundos.
      let begun = false; const go = () => { if (begun || this.stage !== 1) return; begun = true; sfx('logo'); this.logo(); };
      void loadSounds().then(go); this.time.delayedCall(2000, go);
    }
    else if (this.stage === 1) this.title();
  }
  /** Opción a la que lleva una flecha. Al cambiar de fila conserva la columna si existe. */
  private step(code: string) {
    const row = ROWS.findIndex((r) => r.includes(this.cur)), col = ROWS[row]!.indexOf(this.cur);
    if (['ArrowUp', 'ArrowDown'].includes(code)) { const next = ROWS[1 - row]!; return next[Math.min(col, next.length - 1)]!; }
    const n = ROWS[row]!.length; return ROWS[row]![(col + (code === 'ArrowLeft' ? n - 1 : 1)) % n]!;
  }
  private mark(i: number) {
    this.cur = i; this.items.forEach((t, k) => { this.tweens.killTweensOf(t); const s = MENU[k]!.label(); t.setText(k === i ? `► ${s} ◄` : s).setColor(k === i ? '#ffd54a' : '#fff').setAlpha(1); });
    this.tweens.add({ targets: this.items[i], alpha: 0.6, duration: 420, yoyo: true, repeat: -1 });
  }
  private choose(i: number) {
    if (i === 3) { toggleSound(); this.mark(3); sfx('ok'); return; }
    if (i === 4) { sfx('ok'); swapStyle(); this.scene.restart({ titulo: true, cur: 4 }); return; }
    sfx('ok'); if (i === 1) { G.tutorial = true; this.scene.start('fight', { title: true }); } else this.scene.start(i ? 'credits' : 'select');
  }
  /** Va al compás de la sintonía: crece hasta 2,1 s, calla y da el golpe final. El rótulo sale del negro, un brillo lo sube de abajo arriba y destella con el golpe. */
  private logo() {
    for (const [key, color] of [['logo', '#e60012'], ['logo_luz', '#ffffff']] as const) if (!this.textures.exists(key)) this.textures.addCanvas(key, drawLogo(color));
    const y = H / 2, sign = this.add.image(W / 2, y, 'logo').setAlpha(0), high = sign.height;
    // El brillo son franjas del rótulo blanco, más tenues hacia los bordes.
    const bands = Array.from({ length: 17 }, (_, i) => ({ i, art: this.add.image(W / 2, y, 'logo_luz').setAlpha(Math.sin(((i + 1) / 18) * Math.PI) ** 2).setVisible(false) }));
    const band = 5, sweep = { at: high };
    this.tweens.add({ targets: sign, alpha: 1, delay: 200, duration: 1000 });
    this.tweens.add({ targets: sweep, at: -band * bands.length, delay: 1200, duration: 950, ease: 'Sine.in', onUpdate: () => {
      for (const { i, art } of bands) { const top = Math.max(0, sweep.at + i * band), end = Math.min(high, sweep.at + (i + 1) * band); art.setVisible(end > top).setCrop(0, top, art.width, end - top); }
    } });
    this.time.delayedCall(HIT, () => {
      if (this.stage !== 1) return;
      const light = this.add.image(W / 2, y, 'logo_luz'); this.tweens.add({ targets: light, alpha: 0, duration: 700, ease: 'Cubic.out' });
      const star = this.add.star(W / 2 + sign.width / 2 - 62, y - high / 2 + 14, 4, 5, 60, 0xffffff).setScale(0); this.tweens.add({ targets: star, scale: 1, angle: 90, duration: 220, yoyo: true, onComplete: () => star.destroy() });
    });
    this.time.delayedCall(3700, () => { if (this.stage === 1) this.tweens.add({ targets: this.children.list, alpha: 0, duration: 350 }); });
    this.time.delayedCall(4100, () => { if (this.stage === 1) this.title(); });
  }
  private title() {
    this.stage = 2; this.tweens.killAll(); this.children.removeAll(true); music('titulo');
    if (hasArt(this, 'titulo')) image(this, 'titulo', W / 2, H / 2, H).setDisplaySize(W, H); else this.add.rectangle(W / 2, H / 2, W, H, 0x3a0d0d);
    const mk = (y: number, s: string, size: number) => {
      const t = this.add.text(262, y, s, { fontFamily: FONT, fontSize: size, fontStyle: 'italic', color: '#fff', stroke: '#200', strokeThickness: 14, padding: { x: 28 } }).setOrigin(0.5);
      const g = t.context.createLinearGradient(0, 0, 0, t.height); g.addColorStop(0.1, '#fff3a0'); g.addColorStop(0.55, '#ff9a00'); g.addColorStop(0.95, '#d01818'); return t.setFill(g);
    };
    const a = mk(170, 'GOTY', 164).setScale(5).setAlpha(0), b = mk(305, 'FIGHTER', 112).setScale(5).setAlpha(0);
    this.tweens.add({ targets: a, scale: 1, alpha: 1, duration: 200, ease: 'Cubic.in', onComplete: () => { sfx('segment'); this.cameras.main.shake(160, 0.012); } });
    this.tweens.add({ targets: b, scale: 1, alpha: 1, delay: 330, duration: 200, ease: 'Cubic.in', onComplete: () => {
      sfx('segment'); this.cameras.main.flash(180); this.cameras.main.shake(220, 0.015);
      txt(this, 262, 392, 'EDICIÓN HUMILDE', 30, '#9be89b').setAngle(-3);
      // El cambio de gráficos lleva fondo de botón para que no parezca un dato.
      const look = MENU[4]!; this.add.rectangle(look.x, look.y, look.w, 42, PURPLE).setStrokeStyle(3, 0xffffff);
      this.items = MENU.map(({ label, x, y, w }, i) => {
        // En la fila de abajo la zona llega al borde para que el dedo acierte en un móvil.
        this.add.zone(x, i > 1 ? 502 : y, w, i > 1 ? 76 : 52).setName(String(i)).setInteractive({ useHandCursor: true }).on('pointerover', () => { if (this.cur !== i) this.mark(i); });
        return txt(this, x, y, label(), i === 4 ? 23 : i ? 26 : 34);
      });
      this.mark(this.cur);
      txt(this, W / 2, 522, '© 2026 ABELLACOM CO., LTD.  A ABELLA, LUGO', 14, '#ccc'); txt(this, W - 14, 522, `v${__VERSION__}`, 14, '#ccc').setOrigin(1, 0.5).setName('version'); this.stage = 3;
    } });
  }
}
