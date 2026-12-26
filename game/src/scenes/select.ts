import Phaser from 'phaser';
import { Bag } from '../core/rng';
import { hero } from '../heroes';
import { LOCKED, ROSTER } from '../phrases';
import { image, loadArt, otherStyle, play, setupArt, sprite, swapStyle } from '../art';
import { loadSounds, music, sfx } from '../sfx';
import { CONFIRM } from '../input';
import { padLabels } from '../mando';
import { GREEN, PURPLE, H, W, button, live, txt } from '../ui';
const COLS = 5;
/** Salida y destino. Son puntos inventados, en un parque y en el monte. */
const HOME = { x: 355, y: 262 }, AWAY = { x: 800, y: 215 };
/** Vuelta del avión sobre el Miño y la muralla, en pares x, y. Se posa al lado de la bandera para no taparla. */
const ROUTE = [HOME.x, HOME.y, 230, 285, 110, 200, 200, 95, 400, 95, 560, 150, 680, 195, AWAY.x - 22, AWAY.y];
/** El panel de luchadores ocupa la parte de abajo y deja libre el mapa. */
const PANEL = 360;
/** Los luchadores con retrato. El último es un interrogante. */
const FACES = ROSTER.length - 1;
export class Select extends Phaser.Scene {
  private cur = 0; private tries = 0; private busy = false;
  private card?: Phaser.GameObjects.Container; private pin!: Phaser.GameObjects.Triangle;
  constructor() { super('select'); }
  preload() { loadArt(this); }
  create() {
    setupArt(this); music('seleccion'); void loadSounds();
    this.cur = 0; this.tries = 0; this.busy = false; this.card = undefined;
    const bag = new Bag(LOCKED, Math.random);
    this.map();
    this.add.rectangle(W / 2, (PANEL + H) / 2, W + 8, H - PANEL, 0x081c40).setStrokeStyle(4, 0xffd54a);
    const cells = Array.from({ length: 10 }, (_, i) => {
      const x = 328 + (i % COLS) * 76, y = 402 + Math.floor(i / COLS) * 72;
      const r = this.add.rectangle(x, y, 72, 68, i ? 0x26324a : GREEN).setStrokeStyle(2, 0x88a0c8).setInteractive();
      if (i) { const n = ROSTER[i - 1]!.name; if (i <= FACES) this.face(i, x, y + 33, 65).setAlpha(0.8); else txt(this, x, y - 8, '?', 40, '#5d6f92'); txt(this, x, y + 25, n, 12, '#c8d4ee'); } else { const l = sprite(this, hero().sheet, x - 4, y + 33); play(l.setScale(l.scale * 0.34), 'reposo'); }
      r.on('pointerdown', () => { if (this.busy) return; move(i); choose(); });
      return r;
    });
    const cursor = this.add.rectangle(0, 0, 78, 74).setStrokeStyle(5, 0xff3b30);
    this.tweens.add({ targets: cursor, alpha: 0.35, duration: 220, yoyo: true, repeat: -1 });
    const name = txt(this, 144, 405, '', 32, '#fff', 270), sub = txt(this, 144, 468, '', 18, '#ffd54a', 270);
    const swap = () => { if (this.busy) return; swapStyle(); this.scene.restart(); };
    button(this, 816, 412, 240, 64, `PONER GRÁFICOS\n${otherStyle()}`, swap, PURPLE);
    live(txt(this, 816, 474, '', 17, '#9fc0ff'), () => { const p = padLabels(); return p ? `CRUCETA   ${p.a}: ELEGIR   ${p.y}: GRÁFICOS` : '← ↑ ↓ →   ENTER   V: GRÁFICOS'; });
    txt(this, W - 12, H - 14, '© OpenStreetMap contributors', 13, '#c8d4ee').setOrigin(1, 0.5);
    const move = (i: number) => {
      this.card?.destroy(); this.card = undefined; this.cur = i; cursor.setPosition(cells[i]!.x, cells[i]!.y);
      name.setText(i ? ROSTER[i - 1]!.name : hero().name); sub.setText(i ? 'NO DISPONIBLE' : `${hero().bio}\n${hero().map.from}`);
    };
    const choose = () => {
      if (this.busy) return;
      if (this.cur) {
        sfx('error'); this.tries++; const { name, why } = ROSTER[this.cur - 1]!;
        this.excuse(name, this.tries === 12 ? `QUE NO. QUE SOLO ESTÁ ${hero().name}.` : why || '¿?', bag.next());
        this.cameras.main.shake(120, 0.004);
        return;
      }
      this.busy = true; sfx('ok'); this.card?.destroy(); this.fly();
    };
    this.input.keyboard!.on('keydown', (e: KeyboardEvent) => {
      if (this.busy) return;
      const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLS, ArrowDown: COLS }[e.code];
      if (e.code === 'KeyV') swap();
      else if (d) { sfx('move'); move((this.cur + d + 10) % 10); }
      else if (CONFIRM.includes(e.code)) choose();
    });
    move(0);
  }
  private map() {
    image(this, 'mapa', W / 2, H / 2, H);
    txt(this, W / 2, 26, 'SELECCIONA TU GAMER', 34, '#ffd54a');
    txt(this, 400, 70, 'MURALLA', 16, '#ffe6b0'); txt(this, 405, 130, 'LUGO', 28); txt(this, 262, 338, 'MIÑO', 18, '#cfe8ff');
    const pin = this.pin = this.add.triangle(HOME.x, HOME.y - 24, 0, 0, 24, 0, 12, 22, 0xff3b30).setStrokeStyle(3, 0x000000);
    this.tweens.add({ targets: pin, y: pin.y + 10, duration: 350, yoyo: true, repeat: -1 });
    this.add.circle(AWAY.x, AWAY.y, 9, 0xff3b30).setStrokeStyle(3, 0x000000);
    const ring = this.add.circle(AWAY.x, AWAY.y, 32).setStrokeStyle(5, 0xff3b30);
    this.tweens.add({ targets: ring, scale: { from: 0.3, to: 1 }, alpha: { from: 1, to: 0.1 }, duration: 900, repeat: -1 });
    image(this, 'bandera', AWAY.x, AWAY.y, 46).setOrigin(0.2, 1);
  }
  private face(i: number, x: number, y: number, h: number) { const f = sprite(this, 'caras', x, y, i - 1); return f.setScale(h / f.height); }
  /** Cartel con el retrato difuminado y el motivo por el que ese luchador no se puede elegir. */
  private excuse(name: string, why: string, tag: string) {
    this.card?.destroy(); const i = this.cur, x = W / 2, y = 200;
    const box = [this.add.rectangle(0, 0, 690, 200, 0x0a0f1e, 0.96).setStrokeStyle(5, 0xff3b30), this.add.rectangle(-240, 0, 180, 180, 0x26324a).setStrokeStyle(2, 0x88a0c8),
      i <= FACES ? this.face(i, -240, 90, 176) : txt(this, -240, 0, '?', 110, '#5d6f92'), txt(this, 95, -66, name, 36, '#ffd54a'), txt(this, 95, 4, why, 25, '#fff', 450), txt(this, 95, 72, tag, 19, '#ff7b6b', 450)];
    this.card = this.add.container(x, y, box).setDepth(10).setScale(0.7); this.tweens.add({ targets: this.card, scale: 1, duration: 110, ease: 'Back.out' });
  }
  /** Vuela hasta el destino, y al aterrizar sale el rótulo del destino. */
  private fly() {
    const path = new Phaser.Curves.Spline(ROUTE), line = this.add.graphics(), plane = image(this, 'avion', HOME.x, HOME.y, 44), o = { t: 0 };
    this.tweens.killTweensOf(this.pin); this.pin.setVisible(false); sfx('avion');
    this.tweens.add({ targets: o, t: 1, duration: 2600, ease: 'Sine.inOut', onUpdate: () => {
      const p = path.getPoint(o.t), dir = path.getTangent(o.t);
      // El dibujo mira a la derecha. Al volar hacia la izquierda se voltea para que no quede boca abajo.
      plane.setPosition(p.x, p.y).setRotation(dir.angle()).setFlipY(dir.x < 0); line.fillStyle(0xff3b30).fillCircle(p.x, p.y, 3);
    }, onComplete: () => {
      plane.setRotation(0); sfx('segment'); this.cameras.main.shake(140, 0.006);
      const sign = txt(this, AWAY.x, AWAY.y + 48, hero().map.to, 30, '#ff7b6b').setScale(1.5); this.tweens.add({ targets: sign, scale: 1, duration: 200 });
      this.time.delayedCall(1800, () => this.scene.start('porra'));
    } });
  }
}
