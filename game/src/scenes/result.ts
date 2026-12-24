import { GRADES, SECRET } from '../core/config';
import Phaser from 'phaser';
import { getStyle, heroFace, image } from '../art';
import { CONFIRM, passes } from '../input';
import { hero } from '../heroes';
import { casualAward } from '../phrases';
import { BONUS, CARD, canCopyImage, canShareImage, copyImage, copyText, drawCard, num, pngFile, saveImage, shareImage, shareLink } from '../share';
import { music, sfx } from '../sfx';
import { G, winsLeft } from '../state';
import { GREEN, H, W, htmlButton, txt } from '../ui';
const TEX = 'tarjeta';
/** Se resuelve la porra y aparece la tarjeta de la partida, que es la misma imagen que se comparte. */
export class Result extends Phaser.Scene {
  private choices: HTMLButtonElement[] = []; private cur = 0;
  constructor() { super('result'); }
  create() {
    const r = G.run, before = r.score, hit = r.betHit, link = shareLink(r, before); r.settle(); music('resultado');
    image(this, 'f_abella', W / 2, H / 2, W).setTint(0x3a3a48);
    const st = getStyle(), face = this.textures.get(`${st}_${r.gala?.won ? hero().faces.award : heroFace(!r.over)}`).getSourceImage() as HTMLImageElement;
    const canvas = drawCard(r, before, face, st === 'px'), file = pngFile(canvas);
    this.textures.addCanvas(TEX, canvas); this.events.once('shutdown', () => this.textures.remove(TEX));

    const parts: (Phaser.GameObjects.Image | Phaser.GameObjects.Text)[] = [image(this, 'sobre', W / 2, 70, 90)];
    const drop = (y: number, t: string, size: number, color?: string) => { const o = txt(this, W / 2, y, t, size, color, W - 80).setScale(2).setAlpha(0); parts.push(o); this.tweens.add({ targets: o, scale: 1, alpha: 1, duration: 160, ease: 'Cubic.in' }); };
    const color = hit ? '#9be89b' : '#ff7b6b';
    drop(150, r.over ? casualAward() : 'Y EL GOTY ES PARA...', 34, '#cfd6e6');
    const timers = [
      this.time.delayedCall(1000, () => { sfx('segment'); drop(220, r.over ? hero().name : r.winner, 64, '#ffd54a'); }),
      this.time.delayedCall(1900, () => { sfx(hit ? 'goty' : 'error'); drop(340, hit ? `PORRA ACERTADA ${BONUS}` : 'PORRA FALLADA', 54, color); drop(410, hit ? `${num(before)} → ${num(r.score)}` : r.over ? `EL GOTY ERA ${r.winner}` : `${r.bet}, AGUANTE. SERÁ GOTY DE ${new Date().getFullYear() + 1}`, 34); }),
      this.time.delayedCall(4400, () => show()),
    ];
    let shown = false; this.choices = [];
    const show = () => {
      if (shown) return;
      shown = true; for (const t of timers) t.remove(); for (const p of parts) { this.tweens.killTweensOf(p); p.destroy(); }
      const w = 820, card = this.add.image(W / 2, 226, TEX).setDisplaySize(w, (w * CARD.h) / CARD.w), scale = card.scale; card.setScale(scale * 1.2).setAngle(-5);
      this.tweens.add({ targets: card, scale, angle: 0, duration: 220, ease: 'Cubic.out' }); this.cameras.main.flash(220); sfx('foto');
      // Quien gana sin ver la fase secreta se entera de que existe.
      const n = winsLeft(); if (!r.over && !r.gala) txt(this, W / 2, 531, `FALTA UN RIVAL. SACA UN ${GRADES[SECRET.grade]}, O UN ${GRADES[SECRET.bet]} CON LA PORRA ACERTADA, O GANA ${n === 1 ? 'UNA VEZ' : `${n} VECES`} MÁS`, 17, '#ffd54a');
      void file.then((f) => { if (this.sys.isActive() && G.run === r) this.buttons(f, link); });
    };
    // Margen para que la pulsación que cierra la pantalla anterior no salte esta.
    this.time.delayedCall(500, () => {
      this.input.on('pointerdown', show);
      this.input.keyboard!.on('keydown', (e: KeyboardEvent) => {
        // La tecla que enseña la tarjeta, o que sigue apretada, no debe pulsar también el botón que acaba de coger el foco.
        if (!shown || e.repeat) e.preventDefault();
        if (!passes(e)) return;
        if (!shown) show(); else this.steer(e);
      });
    });
  }
  /** Las flechas recorren los botones y Enter, Espacio o Q pulsan el elegido. */
  private steer(e: KeyboardEvent) {
    const n = this.choices.length, step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.code]; if (!n) return;
    if (step) { this.cur = (this.cur + step + n) % n; this.choices[this.cur]!.focus(); sfx('move'); return; }
    // Con un botón enfocado, el navegador ya lo pulsa con Enter y Espacio.
    if (CONFIRM.includes(e.code) && (e.code === 'KeyQ' || !(document.activeElement instanceof HTMLButtonElement))) this.choices[this.cur]!.click();
  }
  private again() { this.scene.start('porra'); }
  private buttons(file: File | undefined, link: string) {
    const list: [string, number, (b: HTMLButtonElement) => unknown][] = [];
    if (file && canShareImage(file)) list.push(['COMPARTIR', 0xc0392b, async (b) => { try { await shareImage(file); } catch (e) { if ((e as Error).name !== 'AbortError') b.textContent = 'NO SE PUDO'; } }]);
    if (file && canCopyImage()) list.push(['COPIAR IMAGEN', 0xc0392b, async (b) => { try { await copyImage(file); b.textContent = 'IMAGEN COPIADA'; } catch { b.textContent = 'NO SE PUDO'; } }]);
    if (file) list.push(['GUARDAR IMAGEN', 0x2b3550, () => saveImage(file)]);
    list.push(['COPIAR PARA DISCORD', 0x5865f2, async (b) => { if (await copyText(link)) b.textContent = 'ENLACE COPIADO'; }], ['OTRA VEZ', GREEN, () => this.again()]);
    // Con los cinco botones se estrechan para caber en la fila.
    const step = Math.min(228, (W - 16) / list.length);
    this.choices = list.map(([label, color, fn], i) => htmlButton(this, W / 2 + (i - (list.length - 1) / 2) * step, 482, step - 16, 60, label, (b) => { b.blur(); sfx('ok'); void fn(b); }, color).node as HTMLButtonElement);
    this.cur = list.length - 1; this.choices[this.cur]!.focus();
  }
}
