import Phaser from 'phaser';
import { RULES, type PhaseId } from '../core/config';
import { METRICS, type Metric } from '../core/score';
import { bust, heroFace, image, sprite } from '../art';
import { fanfare, stamp, tick } from '../grades';
import { draw, hero } from '../heroes';
import { PC, VILLAINS } from '../phrases';
import { num } from '../share';
import { music, sfx } from '../sfx';
import { passes } from '../input';
import { G, countWin } from '../state';
import { H, W, sunburst, txt } from '../ui';
/** Fotogramas de cada rival, derrotado y victorioso. Son de la hoja `jefes`. */
const RIVALS: Record<PhaseId, [number, number]> = { prensa: [0, 3], consola: [1, 4], remake: [6, 7], gala: [8, 9] };
const secs = (v: number) => `${v.toLocaleString('es-ES', { maximumFractionDigits: 1 })} s`;
const SHOW: Record<Metric, (v: number) => string> = { time: secs, maxCombo: num, dealt: num, hurt: num };
/** Milisegundos que se ven las notas tras saltarse la animación. */
const SKIP = 2500;
/** Tras cada fase, el ganador habla en grande y el perdedor sale magullado al lado, como en Street Fighter 2. Después el perdedor deja sitio a las notas. El bonus no se pierde. Su rival es el PC y en vez de notas hay un recuento. */
export class Victory extends Phaser.Scene {
  constructor() { super('victory'); }
  create(data: { win: boolean }) {
    const id = G.run.stage.id, extra = id === 'bonus' ? G.run.bonus! : undefined, prize = id === 'gala' ? G.run.gala! : undefined, p = G.run.phases.at(-1)!, win = data.win || !!extra;
    const text = id === 'bonus' ? (extra!.perfect ? PC.smashed : PC.standing) : draw(win ? hero().wins[id] : VILLAINS[id].lose); music(win ? 'victoria' : 'derrota');
    // Se apunta al llegar, para que recargar durante la carta no pierda la partida ganada.
    const completed = win && !prize && G.run.stageIndex === G.run.stages.length - 1 ? countWin() : 0;
    this.add.rectangle(W / 2, H / 2, W, H, win ? 0x0b2a5c : 0x4a0d14);
    const rays = sunburst(this, 270, 210, 900, 0xffffff, 0.07);
    this.tweens.add({ targets: rays, angle: 360, duration: 40000, repeat: -1 });
    const boss = (x: number, h: number) => {
      if (id !== 'bonus') return bust(this, RIVALS[id][win ? 0 : 1], x, 372, h);
      const pc = sprite(this, 'b_pc', x, 372, extra!.perfect ? 3 : Math.min(2, Math.floor(extra!.broken * RULES.segments))); return pc.setScale((h * 1.3) / pc.height);
    };
    const champ = (x: number, h: number) => image(this, heroFace(win), x, 372, h).setOrigin(0.5, 1);
    const [w, l] = win ? [champ(270, 330), boss(715, 230)] : [boss(270, 330), champ(715, 230)];
    const x = w.x; w.x = -300; this.tweens.add({ targets: w, x, duration: 260, ease: 'Cubic.out' }); l.setAlpha(0); this.tweens.add({ targets: l, alpha: 1, delay: 260, duration: 200 });
    const title = txt(this, 715, 60, prize ? (win ? `EL GOTY ES PARA ${hero().name}` : 'OTRO AÑO SERÁ') : `GANA ${win || id === 'bonus' ? hero().name : VILLAINS[id].name}`, 38, '#ffd54a', 420);
    const sigh = win || prize ? undefined : txt(this, 715, 116, draw(hero().phrases.lose), 24, '#cfd6e6', 420).setAlpha(0); if (sigh) this.tweens.add({ targets: sigh, alpha: 1, delay: 700, duration: 200 });
    this.add.rectangle(W / 2, 452, W - 60, 140, 0x000000, 0.88).setStrokeStyle(4, 0xffffff);
    const say = txt(this, W / 2, 442, '', 32, '#fff', W - 130), hint = txt(this, W / 2, 506, '', 16, '#aab');
    let done = 0, over = false;
    const open = () => {
      const out = sigh ? [l, sigh] : [l]; this.tweens.killTweensOf(out); this.tweens.add({ targets: out, alpha: 0, duration: 120 }); title.setY(36);
      const panel = this.add.rectangle(715, 217, 450, 306, 0x000000, 0.72).setStrokeStyle(3, 0xffffff).setAlpha(0); this.tweens.add({ targets: panel, alpha: 1, duration: 120 });
    };
    const row = (y: number, name: string, value: string, right: number) => { txt(this, 505, y, name, 22, '#cfd6e6').setOrigin(0, 0.5); txt(this, right, y, value, 24).setOrigin(1, 0.5); };
    // Desglose de la fase, un paso por nota o dato del bonus. `last` indica si es el último de los que se dan de golpe, para que solo suene ese.
    const steps: ((last: boolean) => void)[] = extra ? [
      open,
      () => { row(100, 'DESTRUIDO', `${Math.floor(extra.broken * 100)} %`, 925); sfx('move'); },
      () => { row(142, 'TIEMPO DE SOBRA', secs(extra.left), 925); sfx('move'); },
      () => {
        this.add.rectangle(715, 172, 420, 2, 0xffffff, 0.4); if (extra.perfect) txt(this, 715, 206, '¡PERFECT!', 46, '#ffd700');
        txt(this, 715, 250, 'PUNTOS EXTRA', 20, '#cfd6e6'); txt(this, 715, 306, `+${num(extra.points)}`, 66, extra.perfect ? '#ffd700' : '#fff'); sfx(extra.perfect ? 'goty' : 'medalla'); this.cameras.main.shake(140, 0.008);
        this.time.delayedCall(9000, go);
      },
    ] : prize ? [() => {
      if (prize.points) txt(this, 715, 104, `+${num(prize.points)} PUNTOS EXTRA`, 30, '#9be89b'); if (win) sfx('goty');
      this.time.delayedCall(9000, go);
    }] : [
      open,
      ...METRICS.map(({ id: m, name }, i) => (last: boolean) => {
        const y = 92 + i * 42, n = p.grades[m]; row(y, name, SHOW[m](p.stats[m]), 768);
        stamp(this, 857, y, n, 30); if (last) tick(n);
      }),
      () => {
        this.add.rectangle(715, 252, 420, 2, 0xffffff, 0.4); stamp(this, 610, 311, p.grade, 76 - 4 * p.grade); fanfare(p.grade);
        txt(this, 835, 292, 'PUNTOS', 20, '#cfd6e6'); txt(this, 835, 328, num(p.points), 44); this.cameras.main.shake(140, 0.008);
        this.time.delayedCall(9000, go);
      },
    ];
    const advance = () => { steps[done++]!(true); if (done < steps.length) timer = this.time.delayedCall(done === 1 ? 200 : done === steps.length - 1 ? 550 : 330, advance); };
    let n = 0, timer: Phaser.Time.TimerEvent | undefined;
    const type = this.time.addEvent({ delay: 28, repeat: text.length - 1, callback: () => { say.setText(text.slice(0, ++n)); if (n % 3 === 1) sfx('move', 0.7); if (n === text.length) timer = this.time.delayedCall(900, advance); } });
    const go = () => {
      if (over) return;
      over = true; sfx('ok'); const r = G.run;
      if (r.advance()) { this.scene.start('fight'); return; }
      if (!prize && win && r.deserves(completed)) { r.addGala(); r.advance(); this.scene.launch('rival'); this.scene.pause(); return; }
      this.scene.start('result');
    };
    // La primera pulsación completa la frase y el desglose. La segunda sigue, y si no llega se sigue solo.
    const next = () => {
      if (done === steps.length) { go(); return; }
      type.remove(); timer?.remove(); say.setText(text); while (done < steps.length) steps[done++]!(done === steps.length);
      this.time.delayedCall(SKIP, go);
    };
    // Margen para que los golpes que aún se están pulsando no la salten.
    this.time.delayedCall(500, () => { hint.setText('PULSA PARA SEGUIR'); this.input.on('pointerdown', next); this.input.keyboard!.on('keydown', (e: KeyboardEvent) => { if (passes(e)) next(); }); });
  }
}
