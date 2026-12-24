import Phaser from 'phaser';
import { sprite } from '../art';
import { music, sfx } from '../sfx';
import { H, W, txt } from '../ui';
/** Milisegundos que dura la interrupción. */
const STAY = 3000;
/** Interrumpe la pantalla de victoria, que queda parada debajo, y lleva a la fase secreta. */
export class Rival extends Phaser.Scene {
  constructor() { super('rival'); }
  create() {
    music(); sfx('thunder'); this.cameras.main.flash(260).shake(260, 0.012);
    this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.82);
    for (const [y, color, from] of [[172, 0xd01818, -W], [368, 0xffb000, W * 2]] as const) { const bar = this.add.rectangle(from, y, W * 1.3, 14, color).setAngle(-4); this.tweens.add({ targets: bar, x: W / 2, duration: 260, ease: 'Cubic.out' }); }
    const glow = this.add.ellipse(W / 2, 300, 300, 420, 0xffd54a, 0.35).setAlpha(0), who = sprite(this, 'pochos', W / 2, 500, 2).setTint(0x000000).setAlpha(0); who.setScale(who.scale * 2);
    this.tweens.add({ targets: [glow, who], alpha: 1, delay: 700, duration: 500 });
    txt(this, W / 2, 120, 'HERE COMES A NEW CHALLENGER', 24, '#cfd6e6');
    const t = txt(this, W / 2, H / 2, '¡UN NUEVO RIVAL!', 92, '#ffd54a', W - 40).setScale(3).setAlpha(0).setAngle(-4);
    this.tweens.add({ targets: t, scale: 1, alpha: 1, delay: 220, duration: 180, ease: 'Cubic.in', onComplete: () => { sfx('especial'); this.cameras.main.shake(180, 0.012); this.tweens.add({ targets: t, alpha: 0.2, duration: 170, yoyo: true, repeat: 5 }); } });
    this.time.delayedCall(STAY, () => { this.scene.stop('victory'); this.scene.start('fight'); });
  }
}
