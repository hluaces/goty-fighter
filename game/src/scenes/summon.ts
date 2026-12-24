import Phaser from 'phaser';
import { image, sprite } from '../art';
import { pick } from '../core/rng';
import { QUOTES } from '../phrases';
import { hush, quote, sfx } from '../sfx';
import { H, W, lightning, txt } from '../ui';
const LEVELS = ['LA ABELLA', 'LUGO', 'GALICIA', 'LA TIERRA', 'EL SISTEMA SOLAR', 'LA VÍA LÁCTEA', 'EL MULTIVERSO DE XBOX'];
/** Fracción de la duración a partir de la cual Sasel ya ha llegado. */
const READY = 0.74;
/** Parodia de las invocaciones de Final Fantasy VII. El combate espera en pausa. */
export class Summon extends Phaser.Scene {
  private t = 0; private dur = 25; private secret = false; private over = false; private level = -1;
  private world!: Phaser.GameObjects.Container; private label!: Phaser.GameObjects.Text; private skip!: Phaser.GameObjects.Text; private sasel!: Phaser.GameObjects.Container; private beam!: Phaser.GameObjects.Rectangle; private said = false; private greeted = false; private rate = 1; private ended = false; private storm = 0; private bolts!: Phaser.GameObjects.Graphics; private fury!: Phaser.GameObjects.Rectangle;
  constructor() { super('summon'); }
  init() { const dbg = (window as { bonus?: { normal?: boolean } }).bonus; this.secret = !dbg?.normal && Math.random() < 1 / 50; }
  create() {
    this.t = 0; this.over = false; this.level = -1; this.said = this.greeted = this.ended = false; this.rate = 1; this.dur = this.secret ? 300 : 25;
    this.add.rectangle(W / 2, H / 2, W, H, 0x000008);
    for (let i = 0; i < 140; i++) this.add.circle(Math.random() * W, Math.random() * H, Math.random() * 2, 0xffffff, 0.7);
    this.world = this.add.container(W / 2, 260);
    const rays = this.add.graphics(); for (let a = 0; a < 16; a++) rays.fillStyle(a % 2 ? 0xffe9a0 : 0xffc93c, 0.5).slice(0, 0, 420, (a * Math.PI) / 8, ((a + 1) * Math.PI) / 8).fillPath();
    this.storm = 0; this.fury = this.add.rectangle(W / 2, H / 2, W, H, 0xb00000, 0);
    this.sasel = this.add.container(W / 2, -700, [rays, image(this, 'sasel_ira', 0, 0, 500)]); this.bolts = this.add.graphics().setDepth(3);
    this.tweens.add({ targets: rays, angle: 360, duration: 14000, repeat: -1 });
    this.beam = this.add.rectangle(W / 2, 0, 10, H, 0xfff7c0).setOrigin(0.5, 0).setVisible(false);
    this.label = txt(this, W / 2, 90, '', 50, '#ffd54a');
    this.skip = txt(this, W / 2, H - 34, 'Toca para saltar', 18, '#bbb').setDepth(6);
    sfx('choir');
    // El margen evita que la pulsación que invoca a Sasel también salte la escena.
    let from = this.time.now + 250;
    const skip = () => { if (this.time.now < from) return; from = this.time.now + 250; if (this.rate > 1 || this.t >= this.dur * READY) this.finish(); else this.hurry(); };
    this.input.on('pointerdown', skip); this.input.keyboard!.on('keydown', (e: KeyboardEvent) => { if (!e.repeat) skip(); });
  }
  override update(_: number, ms: number) {
    if (this.over) return;
    this.t += (Math.min(ms, 100) / 1000) * this.rate;
    const p = this.t / this.dur;
    if (p > 0.12 && p < 0.62) {
      const q = ((p - 0.12) / 0.5) * LEVELS.length, i = Math.min(LEVELS.length - 1, Math.floor(q));
      if (i !== this.level) { this.level = i; this.label.setText(LEVELS[i]!).setFontSize(40); sfx('move'); this.world.addAt(this.disc(i), 0); }
      // La escala de cada disco depende de su distancia al nivel actual.
      this.world.each((o: Phaser.GameObjects.Container) => o.setScale(Math.max(0.01, 1.5 * Math.pow(0.22, q - (o.getData('level') as number)))));
    } else if (p >= 0.62 && p < 0.86) {
      const q = Math.min(1, (p - 0.62) / 0.12); this.world.setVisible(false); this.sasel.y = Phaser.Math.Linear(-700, 240, 1 - (1 - q) ** 3);
      if (q >= 1 && !this.said) { this.said = true; this.speak(QUOTES.saselIra, 84); this.cameras.main.shake(1200, 0.02); sfx('segment'); this.tweens.add({ targets: this.sasel, scale: 1.45, y: 330, duration: (this.dur * 120) / this.rate, ease: 'Quad.in' }); } else if (q >= 1) this.rage(); else if (!this.greeted) { this.greeted = true; this.speak(QUOTES.saselEntra, 54); }
    } else if (p >= 0.86) { if (!this.ended) { this.ended = true; this.label.setAngle(0); if (this.rate === 1) this.speak(QUOTES.saselRemata, 74); } this.fury.setAlpha(0); this.bolts.clear(); this.beam.setVisible(true).setDepth(4); this.beam.width = 10 + ((p - 0.86) / 0.14) * W * 1.3; this.beam.setOrigin(0.5, 0); }
    if (p >= 1) this.finish();
  }
  /** Se salta el viaje. Sasel aparece ya en su sitio y descarga más deprisa. */
  private hurry() { this.dur = 25; this.rate = 2; this.t = this.dur * READY; this.greeted = true; this.sasel.y = 240; this.world.setVisible(false); this.label.setText(''); }
  private speak(from: readonly { id: string; text: string }[], size: number) {
    const q = pick(Math.random, from); quote(q.id); this.label.setText(q.text).setWordWrapWidth(860).setFontSize(q.text.length > 30 ? 46 : size).setY(432).setDepth(5).setColor('#ff5a3c');
  }
  /** Sasel tiembla de ira entre rayos hasta que cae el haz final. */
  private rage() {
    this.sasel.x = W / 2 + (Math.random() - 0.5) * 10; this.label.setAngle((Math.random() - 0.5) * 3); this.fury.setAlpha(1).setFillStyle(0xb00000, 0.25 + 0.2 * Math.sin(this.t * 14));
    if (this.t < this.storm) return;
    this.storm = this.t + 0.4; sfx('thunder', 0.85 + Math.random() * 0.3); this.cameras.main.flash(70, 255, 240, 200); this.bolts.clear().setAlpha(1);
    for (let b = 0; b < 3; b++) {
      lightning(this.bolts, Math.random() * W, H, 110);
    }
    this.tweens.add({ targets: this.bolts, alpha: 0, duration: 260 });
  }
  /** Cada nivel del zoom es un disco. El último es el multiverso, con la X dibujada aquí. */
  private disc(i: number) {
    const c = this.add.container(0, 0).setData('level', i);
    if (i < 6) return c.add(sprite(this, 'zoom', 0, 0, i));
    const x = this.add.graphics().lineStyle(46, 0xffffff); for (const k of [-1, 1]) x.lineBetween(-130 * k, -130, 130 * k, 130);
    return c.add([this.add.circle(0, 0, 230, 0x107c10).setStrokeStyle(14, 0x7cfc00), x]);
  }
  private finish() { if (this.over) return; this.over = true; hush(); sfx('super'); this.scene.stop(); this.scene.resume('fight'); }
}
