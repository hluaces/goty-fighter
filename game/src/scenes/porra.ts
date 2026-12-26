import { padLabels } from '../mando';
import Phaser from 'phaser';
import { DIFFICULTIES } from '../core/config';
import { Run } from '../core/run';
import { image } from '../art';
import { hero } from '../heroes';
import { BONUS } from '../share';
import { music, sfx } from '../sfx';
import { G, newSeed, trained } from '../state';
import { CONFIRM } from '../input';
import { GREEN, H, W, button, live, txt } from '../ui';
const IDLE = 0x2b3550, GOLD = 0xffd54a;
/** Dos pasos, el GOTY y la dificultad. Solo responde la fila del paso actual. */
export class Porra extends Phaser.Scene {
  constructor() { super('porra'); }
  create() {
    G.run = new Run(newSeed(), G.difficulty); music('porra'); image(this, 'f_gala', W / 2, H / 2, H).setTint(0x777777);
    txt(this, W / 2, 46, 'LA PORRA', 46, '#ffd54a');
    /** 0 elige el GOTY, 1 la dificultad y 2 ya ha empezado el combate. */
    let step = 0;
    const row = (title: Phaser.GameObjects.Text, names: readonly string[], y: number, h: number, sel: number, i: number) => ({
      title, sel, cells: names.map((name, k) => button(this, 200 + (k % 3) * 280, y + Math.floor(k / 3) * (h + 14), 250, h, name, () => { if (step === i) choose(k); else goTo(i); }, IDLE)),
    });
    const rows = [
      row(txt(this, W / 2, 92, `¿Quién se lleva el GOTY? Si aciertas, tu puntuación final ${BONUS}`, 22), G.run.candidates, 152, 60, 0, 0),
      row(txt(this, W / 2, 284, 'DIFICULTAD', 24, '#ffd54a'), DIFFICULTIES.map((d) => d.name), 334, 60, DIFFICULTIES.indexOf(G.difficulty), 1),
    ];
    const paint = () => {
      rows.forEach(({ title, sel, cells }, i) => {
        const on = i === step; title.setAlpha(on ? 1 : 0.45);
        // En la fila apagada, lo elegido se sigue leyendo.
        cells.forEach(({ r, t }, k) => { const mine = k === sel, a = on ? 1 : mine ? 0.7 : 0.25; r.setFillStyle(mine ? GREEN : IDLE).setStrokeStyle(on && mine ? 6 : 3, on && mine ? GOLD : 0xffffff).setAlpha(a); t.setAlpha(a); });
      });
      next.t.setText(step ? 'A LA ABELLA' : 'ELEGIR DIFICULTAD');
    };
    const choose = (k: number) => { rows[step]!.sel = k; sfx('move'); paint(); };
    const goTo = (i: number) => { if (step === 2) return; step = i; sfx('ok'); paint(); };
    const confirm = () => { if (step === 0) goTo(1); else if (step === 1) go(); };
    const go = () => {
      step = 2; G.tutorial = !trained(); G.difficulty = DIFFICULTIES[rows[1]!.sel]!;
      const { seed, candidates } = G.run; G.run = new Run(seed, G.difficulty); G.run.bet = candidates[rows[0]!.sel]!; sfx('ok');
      // Atajo de pruebas. Con `?debug=gala` se va directo a la fase secreta.
      if (new URLSearchParams(location.search).get('debug') === 'gala') { G.tutorial = false; G.run.addGala(); G.run.stageIndex = G.run.stages.length - 1; G.run.power = 200; }
      this.scene.start('fight');
    };
    const next = button(this, W / 2, 440, 340, 70, '', confirm, 0xc0392b);
    const orb = hero().moves.orb.name.toLowerCase(), rise = hero().moves.shoryu.name.toLowerCase();
    live(txt(this, W / 2, 506, '', 17, '#aab'), () => {
      const p = padLabels(); if (p) return `Cruceta o palanca moverse   ${p.a} saltar   ${p.x} golpe   ${p.y} ${orb}   ↓ + ${p.y} ${rise}   ${p.l} Ultra 1   ${p.r} Ultra 2`;
      // `tactil` lo pone `pantalla.ts` al primer toque.
      if (matchMedia('(pointer: coarse)').matches || document.body.classList.contains('tactil')) return '';
      return `← → moverse   ↑ saltar   ↓ agacharse   Q golpe   W ${orb}   E ${rise}   1 Ultra 1   2 Ultra 2`;
    });
    this.input.keyboard!.on('keydown', (e: KeyboardEvent) => {
      if (e.repeat || step === 2) return;
      const { sel, cells } = rows[step]!, d = { ArrowLeft: -1, ArrowRight: 1 }[e.code], jump = { ArrowUp: -3, ArrowDown: 3 }[e.code];
      if (d) choose((sel + d + cells.length) % cells.length);
      else if (jump && cells[sel + jump]) choose(sel + jump);
      else if (step === 1 && ['ArrowUp', 'Escape'].includes(e.code)) goTo(0);
      else if (CONFIRM.includes(e.code)) confirm();
    });
    paint();
  }
}
