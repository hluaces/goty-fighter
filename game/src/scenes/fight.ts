import Phaser from 'phaser';
import { COACH, FIELD, GRADES, HALF, PICKUPS, explain, RULES as R, type PickupId } from '../core/config';
import { Clock, STEP } from '../core/clock';
import { padLabels } from '../mando';
import { Motion } from '../core/motion';
import { Combat, Run, isGuest, type Ev, type Foe, type Hero, type Move } from '../core/run';
import { image, play, playing, sprite } from '../art';
import { Pad, passes } from '../input';
import { draw, hero } from '../heroes';
import { HOST, SHOUTS } from '../phrases';
import { duckMusic, music, quote, sfx, swellMusic } from '../sfx';
import { G, setTrained } from '../state';
import { FONT, GRADE_COLORS } from '../theme';
import { GROUND, H, W, lightning, live, sunburst, txt } from '../ui';
type Text = Phaser.GameObjects.Text;
type Img = Phaser.GameObjects.Image;
const BOSS_X = 832, HOST_X = 905, SPEED = 330, JUMP = 660, GRAVITY = 1900;
/** Último paso del entrenamiento, que solo despide. */
const LAST = 8;
/** Alto en pantalla de los objetos que caen. */
const DROP = 56;
const FISTS = ['jab', 'cross', 'hook'], SPECIALS = ['orbe', 'shoryu'], ATTACKS = [...FISTS, ...SPECIALS, 'slap', 'golpebajo'];
/** Qué texto puede sustituir a otro. Uno de menos rango no tapa a otro que aún se lee. */
const RANK = { shout: 0, phrase: 1, pickup: 2, sasel: 3 };

/** Altura extra de lo que vuela en arco hasta el objetivo desde `from`. */
const arc = (x: number, from: number) => 130 * Math.sin(Math.PI * Math.min(1, (x - from) / (FIELD.front - from)));

/** Parpadeo de los avisos. */
const blink = (now: number) => (Math.sin(now / 45) > -0.3 ? 1 : 0.25);
const erase = (art: Map<number, { destroy(): void }>, id: number) => { art.get(id)?.destroy(); art.delete(id); };

export class Fight extends Phaser.Scene {
  c!: Combat; hero!: Phaser.GameObjects.Sprite; h: Hero = { x: 180, y: 0, facing: 1 };
  mode: 'intro' | 'play' | 'freeze' | 'pause' | 'lesson' | 'end' = 'intro'; step = 0; pad!: Pad;
  /** Cielo oscuro mientras dura la tormenta de Sasel. */
  private sky!: Phaser.GameObjects.Rectangle;
  private motion!: Motion; private vy = 0; private hold = 0; private clock = new Clock();
  private hud!: { time: Text; score: Text; hp: Phaser.GameObjects.Rectangle; power: Phaser.GameObjects.Rectangle[]; keys: Phaser.GameObjects.Container[]; combo: Text; stamp: Text };
  private bossArt!: Phaser.GameObjects.Sprite; private grade = 0; private sob = 0; private warning?: Img; private shield?: Phaser.GameObjects.Ellipse; private alert!: Img; private chip!: Img; private glint!: Phaser.GameObjects.Star;
  private foeArt = new Map<number, Phaser.GameObjects.Sprite>(); private shotArt = new Map<number, Phaser.GameObjects.Container>(); private orbArt = new Map<number, Img>(); private dropArt = new Map<number, Img>(); private effectArt = new Map<PickupId, { icon: Img; left: Text }>();
  /** Presentador de la gala, hasta cuándo pone cara de sorpresa y lo que está diciendo. */
  private host?: Phaser.GameObjects.Sprite; private gasp = 0; private line?: Text; private loud = false; private turns = { premiere: 0, finale: 0 };
  private lastPhrase = -9; private bubble?: Phaser.GameObjects.Container; private rank = 0; private lit = 0; private ghost = 0; private debug?: Phaser.GameObjects.Graphics; private pauseUi?: Phaser.GameObjects.Container;
  private coachKey!: Text; private coachText!: Text; private arrow!: Text;
  /** Entre un paso del entrenamiento y el siguiente, mientras se ve cómo ha salido. */
  private passing = false; private fromTitle = false; private fresh = [0, 0];
  constructor() { super('fight'); }

  /** Con `title` el entrenamiento se ha pedido desde el título y vuelve allí. */
  create(data: { title?: boolean } = {}) {
    this.fromTitle = !!data.title;
    this.c = G.tutorial ? new Combat(new Run(1, COACH), true) : new Combat(G.run); this.step = 0; this.passing = false; this.fresh = [0, 0]; this.motion = new Motion();
    this.h = { x: 180, y: 0, facing: 1 }; this.vy = this.hold = 0; this.clock.reset(); this.mode = 'intro'; this.lastPhrase = -9;
    this.bubble = this.pauseUi = this.shield = this.warning = this.host = this.line = undefined; this.gasp = 0; this.loud = false; this.turns = { premiere: 0, finale: 0 }; this.grade = this.sob = this.lit = this.ghost = 0; this.foeArt.clear(); this.shotArt.clear(); this.orbArt.clear(); this.dropArt.clear(); this.effectArt.clear();
    const id = this.c.run.stage.id; music(id); duckMusic(false);
    this.backdrop(); this.boss();
    this.hero = sprite(this, hero().sheet, this.h.x, GROUND).setDepth(20); play(this.hero, 'reposo');
    this.pad = new Pad(this.events); this.makeHud();
    const blur = () => this.pause(); this.game.events.on('blur', blur); this.game.events.on('hidden', blur);
    this.events.on('resume', this.afterSummon, this);
    this.events.once('shutdown', () => { this.game.events.off('blur', blur); this.game.events.off('hidden', blur); this.events.off('resume', this.afterSummon, this); });
    if (new URLSearchParams(location.search).has('debug')) {
      this.input.keyboard!.on('keydown-NINE', () => { this.c.run.power = R.power.max * R.power.charge; });
      this.debug = this.add.graphics().setDepth(90).setVisible(false); this.input.keyboard!.on('keydown-EIGHT', () => this.debug!.setVisible(!this.debug!.visible));
    }
    if (G.tutorial) { this.makeCoach(); this.lesson(); return; }
    // El título del bonus baja para no tapar el rótulo del taller.
    const y = id === 'bonus' ? 285 : 190, a = txt(this, W / 2, y, G.run.stage.name, 54, '#ffd54a').setDepth(80);
    const b = txt(this, W / 2, y + 40, G.run.stage.goal, 26 * this.zoom(), '#fff', 900).setOrigin(0.5, 0).setDepth(80);
    this.time.delayedCall(2300, () => { a.destroy(); b.destroy(); if (this.mode === 'intro') this.mode = 'play'; });
  }

  private backdrop() {
    this.sky = this.add.rectangle(W / 2, H / 2, W, H, 0x1a0010, 0.5).setDepth(3).setVisible(false);
    const id = this.c.run.stage.id;
    if (id !== 'prensa') { image(this, `f_${id}`, W / 2, H / 2, H); return; }
    for (const x of [0, H]) image(this, 'f_abella', x, 0, H).setOrigin(0, 0);
  }
  private boss() {
    this.bossArt = sprite(this, `b_${this.c.run.stage.id === 'bonus' ? 'pc' : this.c.run.stage.id}`, BOSS_X, GROUND + 6).setDepth(5);
    this.alert = image(this, 'aviso', 0, 0, 46).setDepth(40).setVisible(false);
    this.glint = this.add.star(0, 0, 8, 10, 34, 0xfff3b0).setStrokeStyle(3, 0xffd54a).setDepth(40).setVisible(false);
    this.chip = image(this, 'chip', 0, 0, 40).setDepth(40).setVisible(false);
    if (this.c.run.stage.id === 'gala') this.host = sprite(this, 'pochos', HOST_X, GROUND + 6).setDepth(8);
    if (this.c.shielded) this.shield = this.add.ellipse(BOSS_X, GROUND - 170, 290, 380, 0x66ccff, 0.16).setStrokeStyle(5, 0x9fe0ff, 0.9).setDepth(7);
  }
  private makeHud() {
    const bar = (x: number, y: number, w: number, h: number, c: number) => {
      this.add.rectangle(x - 3, y, w + 6, h + 6, 0x000000).setStrokeStyle(2, 0xffffff).setOrigin(0, 0.5).setDepth(70); this.add.rectangle(x, y, w, h, 0x5a1010).setOrigin(0, 0.5).setDepth(70);
      return this.add.rectangle(x, y, w, h, c).setOrigin(0, 0.5).setDepth(71);
    };
    this.hud = {
      hp: bar(560, 26, 380, 20, 0xffd21f), power: Array.from({ length: R.power.max }, (_, i) => bar(20 + i * 82, 66, 74, 16, 0x2ecc71)),
      // Una tecla por especial. Apagada si no hay cargas para pagarlo.
      keys: [1, 2].map((n, i) => this.add.container(40 + R.power.max * 82 + i * 38, 66, [this.add.rectangle(0, 2, 30, 28, 0x8a8f9c).setStrokeStyle(2, 0x000000), this.add.rectangle(0, -1, 30, 24, 0xf4f4f8).setStrokeStyle(2, 0x000000), this.add.text(0, -1, `${n}`, { fontFamily: FONT, fontSize: 18, color: '#101018' }).setOrigin(0.5)]).setDepth(72).setAlpha(0.3)),
      time: txt(this, W / 2, 34, '', 50, '#ffd54a').setDepth(72), score: txt(this, 20, 26, '0', 30).setOrigin(0, 0.5).setDepth(72), combo: txt(this, 20, 112, '', 20 * this.zoom()).setOrigin(0, 0.5).setDepth(72), stamp: txt(this, 20, 144, GRADES[0], 30, GRADE_COLORS[0]).setOrigin(0, 0.5).setDepth(72),
    };
    txt(this, 940, 52, G.tutorial ? 'ENTRENAMIENTO' : G.run.stage.name, 19 * this.zoom()).setOrigin(1, 0.5).setDepth(72);
  }

  private makeCoach() {
    const y = this.pad.touch ? 200 : 510;
    this.add.rectangle(W / 2, y, 700, 46, 0x000000, 0.75).setStrokeStyle(2, 0xffd54a).setDepth(85);
    this.coachKey = txt(this, W / 2 - 305, y, '', 28, '#ffd54a').setDepth(86); this.coachText = txt(this, W / 2 + 35, y, '', 21 * Math.min(1.2, this.zoom()), '#fff', 600).setDepth(86);
    this.arrow = txt(this, 0, 0, '▼', 54, '#ffd54a').setDepth(84).setVisible(false);
    const b = this.add.rectangle(W - 90, 100, 150, 40, 0x333333).setStrokeStyle(2, 0xffffff).setDepth(95).setInteractive({ useHandCursor: true });
    live(txt(this, W - 90, 100, '', 16), () => { const p = padLabels(); return p ? `SALTAR (${p.back})` : this.pad.touch ? 'SALTAR' : 'SALTAR (ESC)'; }).setDepth(96); b.on('pointerdown', () => this.endTutorial());
    this.input.keyboard!.once('keydown-ESC', () => this.endTutorial());
  }
  private endTutorial() { if (!G.tutorial) return; G.tutorial = false; setTrained(); sfx('ok'); if (this.fromTitle) this.scene.start('intro', { titulo: true }); else this.scene.restart({}); }
  /** Devuelve la tecla, la instrucción, el detalle de la tarjeta y el punto señalado del paso actual. Con `card` la instrucción no depende de dónde esté el héroe. */
  private guide(card = false): [string, string, string, [number, number] | undefined] {
    const c = this.c, p = padLabels(), touch = this.pad.touch && !p, near = card || FIELD.front - this.h.x <= R.reach, foe = c.foes.find((f) => f.state !== 'flung'), shot = c.shots.find((s) => !s.mine), rise = hero().moves.shoryu.name;
    const K = touch ? { go: '▶', punch: 'GOLPE', orb: 'ESPECIAL', down: '▼', low: '▼ GOLPE', shoryu: '▼ ESPECIAL', phil: 'ULTRA 1', sasel: 'ULTRA 2' } : p ? { go: '→', punch: p.x, orb: p.y, down: '↓', low: `↓ + ${p.x}`, shoryu: `↓ + ${p.y}`, phil: p.l, sasel: p.r }
      : { go: '→', punch: 'Q', orb: 'W', down: '↓', low: '↓ + Q', shoryu: 'E', phil: '1', sasel: '2' };
    const boss: [number, number] = [FIELD.front, touch ? 280 : 210], meters: [number, number] = [475, 90];
    return ([
      [K.go, `Eres ${hero().name}. Camina hasta el edificio`, 'Aquí no hay reloj. Tómate tu tiempo.', boss],
      [K.punch, near ? `Golpea. Tu nota sube arriba a la izquierda${card ? '' : ` (${Math.min(3, c.marks)}/3)`}` : 'Acércate al edificio y golpéalo', 'Pégale tres veces seguidas.', boss],
      [K.orb, `Lanza el ${hero().moves.orb.name} y revienta la nota`, touch ? 'Cuanto más alta la nota, más daño.\nCon gesto pega más: gira el pulgar de ▼ a ▶ y pulsa ESPECIAL.' : `Cuanto más alta la nota, más daño.\nCon gesto pega más: ↓, después ↓ y → a la vez, después solo → y ${p ? `pulsa ${K.orb}` : K.punch}.`, boss],
      [K.punch, '¡Un PIPERO por detrás! Gírate y pégale', 'Saldrá volando contra el edificio.', foe && [foe.x, 230]],
      [K.down, '¡Un GRITO por lo alto! Mantén abajo', 'Si no te levantas, te pasará por encima.', shot && [Math.max(30, shot.x), 240]],
      [K.low, '¡Un MALETÍN por el suelo! Devuélvelo de una patada', touch ? 'Gírate hacia él, mantén ▼ y pulsa GOLPE cuando llegue.' : `Gírate hacia él, mantén ↓ y pulsa ${K.punch} cuando llegue.`, shot && [Math.max(30, shot.x), 330]],
      [K.shoryu, near && !card && this.h.facing < 0 ? 'Gírate hacia el edificio' : near ? `¡${rise}! ${touch ? 'Mantén ▼ y pulsa ESPECIAL' : p ? `Mantén ↓ y pulsa ${K.orb}` : `Pulsa ${K.shoryu}, o haz → ↓ → y ${K.punch}`}` : `Acércate al edificio para el ${rise}`, touch ? 'Mantén ▼ abajo y, sin soltar, pulsa ESPECIAL. Solo llega de cerca.' : p ? `Solo llega de cerca. El botón ${p.b} también lo saca.\nCon gesto pega más: toca →, después pulsa ABAJO ↓, después → y pulsa ${K.orb}.` : `Solo llega de cerca. La ${K.shoryu} lo saca sin más.\nCon gesto pega más: toca →, después pulsa ABAJO ↓, después → y ${K.punch}.`, boss],
      [K.phil, 'ULTRA 1: gasta una carga y llama a TITO PHIL', 'La barra se llena al golpear y se vacía en cada fase.\nYa tienes una carga.', meters],
      ['¡LISTO!', touch ? 'El ULTRA 2 es más poderoso aún' : `El ULTRA 2 (${p ? 'botón' : 'tecla'} ${K.sasel}) es más poderoso aún`, `Pero gasta ${R.power.sasel} cargas de la barra. Descúbrelo tú.`, undefined],
    ] as [string, string, string, [number, number] | undefined][])[this.step]!;
  }
  /** Para el combate y explica el paso con calma. Al pulsar empieza, y `start` lanza lo que haga falta. */
  private lesson(start?: () => void) {
    if (this.mode !== 'play' && this.mode !== 'intro') { this.time.delayedCall(200, () => this.lesson(start)); return; }
    this.mode = 'lesson'; this.passing = false; this.pad.reset(); this.motion.clear(); this.hush();
    const [key] = this.guide(true), say = (t: Text, i: 0 | 1 | 2) => live(t, () => this.guide(true)[i]), last = this.step === LAST, size = key.length > 8 ? 34 : key.length > 2 ? 44 : 64;
    const card = this.add.container(0, 0, [
      this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6), this.add.rectangle(W / 2, 275, 780, 270, 0x10182c, 0.97).setStrokeStyle(4, 0xffd54a),
      txt(this, W / 2, 164, last ? 'ENTRENAMIENTO SUPERADO' : `PASO ${this.step + 1} DE ${LAST}`, 18, '#cfd6e6'), say(txt(this, W / 2, 210, '', size, '#ffd54a'), 0), say(txt(this, W / 2, 268, '', 30, '#fff', 740), 1), say(txt(this, W / 2, 330, '', 21 * Math.min(1.25, this.zoom()), '#cfd6e6', 740), 2),
    ]).setDepth(90);
    // Margen para que los golpes que aún se están pulsando no cierren la tarjeta.
    this.time.delayedCall(500, () => {
      card.add(txt(this, W / 2, 388, last ? (this.fromTitle ? 'PULSA PARA VOLVER AL TÍTULO' : 'PULSA PARA EMPEZAR') : 'PULSA PARA PROBAR', 18, '#9be89b'));
      const go = () => {
        this.input.off('pointerdown', go); this.input.keyboard!.off('keydown', press); if (this.mode !== 'lesson') return;
        card.destroy(); sfx('ok'); if (last) { this.endTutorial(); return; }
        // Un respiro para que la tecla que cierra la tarjeta no salte ni golpee.
        this.time.delayedCall(60, () => { this.pad.reset(); this.mode = 'play'; start?.(); });
      };
      const press = (e: KeyboardEvent) => { if (passes(e) && e.code !== 'Escape') go(); };
      this.input.on('pointerdown', go); this.input.keyboard!.on('keydown', press);
    });
  }
  /** Da por bueno el paso, deja ver el resultado y explica el siguiente. */
  private pass(start?: () => void, wait = 1100) {
    if (this.passing) return;
    this.passing = true; sfx('medalla'); this.time.delayedCall(wait, () => { if (G.tutorial) { this.step++; this.lesson(start); } });
  }
  /** Recuerda abajo el paso actual mientras se practica. */
  private coach() {
    if (this.mode === 'play' && this.step === 0 && FIELD.front - this.h.x <= R.reach) this.pass(undefined, 300);
    if (this.mode === 'play' && this.step === 1 && this.c.marks >= 3) this.pass(undefined, 500);
    const [key, text, , at] = this.guide(); this.coachKey.setText(key).setFontSize(key.length > 8 ? 16 : key.length > 2 ? 20 : 30); this.coachText.setText(this.passing ? '¡BIEN!' : text);
    // La barra se señala de lado, para no tapar la nota.
    const side = this.step === 7, sway = Math.sin(this.time.now / 120) * 10;
    this.arrow.setVisible(!!at && !this.passing && this.mode === 'play').setAngle(side ? 90 : 0); if (at) this.arrow.setPosition(at[0] + (side ? sway : 0), at[1] + (side ? 0 : sway));
  }
  private tutorialEvent(e: Ev) {
    if (this.passing) return;
    const later = (fn: () => void) => { const n = this.step; this.time.delayedCall(900, () => { if (G.tutorial && this.step === n && !this.passing) fn(); }); };
    if (this.step === 2 && e.t === 'burst') this.pass(() => this.c.addFoe(-40));
    else if (this.step === 3 && (e.t === 'foeHit' || (e.t === 'foeOrb' && e.down) || (e.t === 'shoryu' && e.foe !== undefined))) this.pass(() => this.shoutHigh());
    // Si el grito llega al edificio sin que nadie lo devuelva, es que ha pasado por encima.
    else if (this.step === 4 && e.t === 'shotGone') { if (e.dmg === R.stray) this.pass(() => this.c.aimShot(), 500); else later(() => this.shoutHigh()); }
    else if (this.step === 5 && e.t === 'returned') this.pass();
    else if (this.step === 5 && e.t === 'shotGone') later(() => { if (!this.c.shots.length && this.c.aiming <= 0) this.c.aimShot(); });
    else if (this.step === 6 && e.t === 'shoryu') { this.pass(); this.c.run.power = Math.max(this.c.run.power, R.power.charge); }
    else if (this.step === 7 && e.t === 'super') this.pass(undefined, 3200);
  }

  private shoutHigh() { this.c.addShot('grito', R.ranged.ofendido!.high); }

  /** Único hueco para texto durante el combate. Cada mensaje sustituye al anterior. */
  private announce(rank: keyof typeof RANK, t: string, size: number, color = '#fff', detail = '') {
    if (this.bubble && this.rank > RANK[rank]) return;
    this.bubble?.destroy(); this.rank = RANK[rank]; const big = this.zoom(), title = txt(this, 0, 0, t, size * big, color, 380 * big);
    const b = this.bubble = this.add.container(500, 140, detail ? [title, txt(this, 0, title.height / 2 + 6, detail, 22 * big, '#fff', 440 * big).setOrigin(0.5, 0)] : [title]).setDepth(60).setAngle(-3).setScale(0.4);
    this.tweens.add({ targets: b, scale: 1, duration: 120, ease: 'Back.out' });
    this.tweens.add({ targets: b, alpha: 0, delay: detail ? 2600 : 1400, duration: 300, onComplete: () => { b.destroy(); if (this.bubble === b) this.bubble = undefined; } });
  }
  /** Aumento de los textos de combate. En un móvil el lienzo se ve mucho más pequeño. */
  private zoom() { return this.pad.touch ? 1.4 : 1; }
  private hush() { this.bubble?.destroy(); this.bubble = undefined; }
  private say() {
    const now = this.time.now / 1000; if ((this.bubble && this.rank > RANK.shout) || now - this.lastPhrase < 5) return;
    this.lastPhrase = now; const t = draw(hero().phrases[Math.random() < 0.05 ? 'rare' : 'segment']); this.announce('phrase', t, t.length > 40 ? 22 : 32);
  }
  private spark(x: number, y: number, h: number) { const s = image(this, 'impacto', x, y, h).setDepth(40).setAngle(Math.random() * 360), k = s.scale; s.setScale(k * 0.4); this.tweens.add({ targets: s, scale: k, duration: 70 }); this.tweens.add({ targets: s, alpha: 0, delay: 80, duration: 90, onComplete: () => s.destroy() }); }
  private tear(x: number, y: number, dir: number) {
    const d = this.add.ellipse(x, y, 6, 9, 0x7fdcff).setStrokeStyle(1, 0x1b6fa8).setDepth(17), side = Math.random() < 0.5 ? dir : -dir;
    this.tweens.add({ targets: d, x: x + side * (12 + Math.random() * 22), duration: 420 }); this.tweens.add({ targets: d, y: y + 62, alpha: 0.2, duration: 420, ease: 'Back.in', onComplete: () => d.destroy() });
  }
  private rubble(n: number) {
    const cols = { prensa: [0xa5452f, 0x7a2f20, 0xd8d0c0], consola: [0xf0f0f5, 0x20242e, 0x3a8bff], bonus: [0xd9c9a0, 0x6b6250, 0x96ff14], remake: [0x9aa3b5, 0x20242e, 0x2f7bff], gala: [0xffd54a, 0xb8860b, 0x6b2d7b] }[this.c.run.stage.id];
    for (let i = 0; i < n; i++) {
      const s = 6 + Math.random() * 16, b = this.add.rectangle(BOSS_X - 90 + Math.random() * 170, 190 + Math.random() * 180, s, s * 0.7, cols[i % 3]).setStrokeStyle(2, 0x111111).setDepth(35), x = b.x - 40 - Math.random() * 210;
      // Cada cascote vuela a la izquierda, rebota en el suelo y se desvanece.
      this.tweens.add({ targets: b, x, angle: 500, duration: 700 }); this.tweens.add({ targets: b, y: b.y - 50, duration: 180, ease: 'Quad.out', onComplete: () => this.tweens.add({ targets: b, y: GROUND + 8, duration: 420, ease: 'Bounce.out', onComplete: () => this.tweens.add({ targets: b, alpha: 0, delay: 200, duration: 200, onComplete: () => b.destroy() }) }) });
    }
  }
  private jolt(px: number) { this.tweens.killTweensOf(this.bossArt); this.bossArt.x = BOSS_X + px; this.tweens.add({ targets: this.bossArt, x: BOSS_X, duration: 160, ease: 'Elastic.out' }); }

  private pause() {
    this.pad.reset(); this.motion.clear();
    if (this.mode !== 'play') return;
    this.mode = 'pause'; music(); this.hero.anims.pause();
    this.pauseUi = this.add.container(0, 0, [this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.7), live(txt(this, W / 2, H / 2, '', 40), () => `PAUSA\n${padLabels() ? 'Pulsa un botón' : 'Toca o pulsa una tecla'}`)]).setDepth(200);
    const go = () => { if (this.mode !== 'pause') return; this.pauseUi?.destroy(); this.mode = 'play'; this.pad.reset(); this.hero.anims.resume(); music(this.c.run.stage.id, true); this.input.off('pointerdown', go); this.input.keyboard!.off('keydown', go); };
    this.input.on('pointerdown', go); this.input.keyboard!.on('keydown', go);
  }
  private summon() { this.mode = 'pause'; this.pad.reset(); this.motion.clear(); this.pad.show(false); music(); this.scene.launch('summon'); this.scene.pause(); }
  private afterSummon() {
    this.pad.reset(); this.mode = 'play'; music(this.c.run.stage.id, true); this.c.invoke(); this.cameras.main.flash(500);
    // Si remata, el daño se lee antes de dar la victoria.
    if (this.c.done) { this.mode = 'freeze'; this.time.delayedCall(1300, () => this.finish(true)); }
    this.handle();
  }
  private phil(): boolean {
    if ((G.tutorial && this.step !== 7) || !this.c.useSuper()) return false;
    this.mode = 'freeze'; this.hush(); sfx('super'); duckMusic(true); quote('phil-aleluya'); play(this.hero, 'poder');
    const dark = this.add.rectangle(W / 2, H / 2, W, H, 0x001a00, 0.6).setDepth(18);
    const rays = sunburst(this, 440, 300, 700, 0x3cff3c, 0.22).setDepth(18);
    this.tweens.add({ targets: rays, angle: 40, duration: 2900 });
    const art = image(this, 'phil', 440, H + 420, 400).setDepth(75), st = txt(this, BOSS_X - 10, 270, 'COMPRADO POR\nMICROSOFT', 42, '#7CFC00').setAngle(-12).setDepth(76).setScale(3).setAlpha(0);
    this.tweens.add({ targets: art, y: H - 196, duration: 260, ease: 'Back.out' });
    this.tweens.add({ targets: st, scale: 1, alpha: 1, delay: 1600, duration: 160, onComplete: () => { sfx('segment'); this.cameras.main.shake(260, 0.015); this.rubble(14); } });
    this.time.delayedCall(2900, () => { for (const o of [art, st, dark, rays]) o.destroy(); duckMusic(false); if (this.c.done) this.finish(true); else { this.mode = 'play'; play(this.hero, 'reposo'); } this.handle(); });
    return true;
  }

  override update(_t: number, ms: number) {
    this.pad.poll();
    if (this.mode === 'play') this.clock.advance(ms, () => this.tick(STEP)); else { this.clock.reset(); this.pad.end(); }
    this.paint();
  }
  /** Un paso de combate. Devuelve si el siguiente puede ir detrás. */
  private tick(dt: number): boolean {
    const c = this.c, h = this.h; this.clock.mark([h, ...c.foes, ...c.shots, ...c.orbs, ...c.pickups]);
    // Pausa breve en cada impacto para que el golpe pese. Las pulsaciones se guardan para después.
    if (this.hold > 0) { this.hold -= dt; if (this.hold <= 0) this.hero.anims.resume(); return true; }
    const x = c.free ? (this.pad.down('right') ? 1 : 0) - (this.pad.down('left') ? 1 : 0) : 0, air = h.y > 0, hitting = playing(this.hero);
    if (x && (air || !ATTACKS.includes(hitting))) h.facing = x;
    // Agacharse corta un puñetazo, pero no un especial. Al caer de un gancho fallado se queda encogido.
    h.low = !air && c.stun <= 0 && (c.lag > 0 || hitting === 'golpebajo' || (this.pad.down('down') && !SPECIALS.includes(hitting)));
    h.x = Phaser.Math.Clamp(h.x + (h.low ? 0 : x) * SPEED * (!air && ATTACKS.includes(hitting) ? 0.35 : 1) * dt, FIELD.left, FIELD.right);
    this.motion.push(x, this.pad.down('down'), h.facing, this.time.now);
    if (this.pad.hit('jump') && !air && c.free) this.leap(JUMP);
    if (h.y > 0) { h.y = Math.max(0, h.y + this.vy * dt); this.vy -= GRAVITY * dt; if (h.y === 0 && ['slap', 'shoryu'].includes(playing(this.hero))) this.hero.stop(); }
    if (this.pad.hit('sasel') && c.canInvoke && !G.tutorial) { this.summon(); return false; }
    const orb = this.pad.hit('special'), rise = this.pad.hit('shoryu'), real = this.pad.gesture ? this.motion.take(this.time.now) : undefined;
    // Un botón propio manda sobre el movimiento. Si el especial aún se recarga, el golpe pulsado a la vez no se pierde.
    const special = () => (rise || (real === 'shoryu' && (!orb || this.pad.simple)) ? this.shoryu(real === 'shoryu') : (orb || real === 'orb') && this.orb(real === 'orb'));
    // Una sola acción por paso.
    if (!(this.pad.hit('phil') && this.phil()) && !special() && (this.pad.hit('punch') || this.pad.down('punch')) && c.canPunch) this.punch();
    if (this.mode === 'play') { c.tick(dt, h); this.pose(x); }
    this.handle();
    // Cada pulsación cuenta en un solo paso.
    this.pad.end(); return this.mode === 'play';
  }
  /** Elige la animación. Un ataque en curso manda sobre todo menos sobre recibir un golpe. */
  private pose(x: number) {
    const b = this.hero, now = playing(b);
    if (this.c.stun > 0) { if (now !== 'dolor') play(b, 'dolor'); return; }
    if (ATTACKS.includes(now) && !(this.h.low && FISTS.includes(now))) return;
    // Tras la patada ya está agachado y se salta el fotograma de bajar.
    if (this.h.low) play(b, 'agachado', true, b.anims.getName().endsWith('golpebajo') ? 1 : 0); else if (this.h.y > 0) play(b, this.vy > -60 ? 'subir' : 'caer', true); else play(b, x ? 'andar' : 'reposo', true);
  }
  private punch() {
    const m = this.c.punch(this.h); if (!m) return;
    play(this.hero, m === 'low' ? 'golpebajo' : m); sfx('whiff');
  }
  private orb(motion: boolean): boolean {
    if (!this.c.special(this.h, motion)) return false;
    play(this.hero, 'orbe'); sfx(hero().moves.orb.sound); this.announce('shout', `¡${hero().moves.orb.name}!`, 30, '#8fd8ff');
    return true;
  }
  private leap(speed: number) { this.vy = speed; this.h.y = 0.01; this.h.low = false; }
  private shoryu(motion: boolean): boolean {
    if (!this.c.shoryu(this.h, motion)) return false;
    play(this.hero, 'shoryu'); this.leap(R.shoryu.speed);
    return true;
  }
  /** Estela dorada que deja el héroe mientras sube. */
  private trail() {
    const b = this.hero, now = this.time.now; if (this.mode !== 'play' || this.c.rise <= 0 || now < this.ghost) return;
    this.ghost = now + 35;
    const g = this.add.sprite(b.x, b.y, b.texture.key, b.frame.name).setOrigin(b.originX, b.originY).setScale(b.scaleX, b.scaleY).setTint(0xffc21f).setAlpha(0.75).setBlendMode(Phaser.BlendModes.ADD).setDepth(18);
    this.tweens.add({ targets: g, alpha: 0, duration: 320, onComplete: () => g.destroy() });
  }

  /** Traduce los sucesos de las reglas a dibujos, sonido y frases. */
  private handle() { for (const e of this.c.drain()) { if (G.tutorial) this.tutorialEvent(e); this.show(e); } }
  /** Adelanta la animación hasta el fotograma extendido, para que el contacto no se congele con el golpe a medio salir. */
  private extend(a: string, i: number) { const s = this.hero.anims; if (playing(this.hero) === a && s.currentFrame!.index <= i) s.setCurrentFrame(s.currentAnim!.frames[i]!); }
  /** Con `?debug`, la tecla 8 dibuja en rojo el golpe activo, en verde el cuerpo del héroe y en azul lo que se puede golpear. */
  private boxes() {
    const g = this.debug; if (!g?.visible) return;
    g.clear();
    const { c, h } = this, b = c.swingBox, rect = (color: number, x0: number, x1: number, y: number, tall: number) => g.lineStyle(3, color).strokeRect(Math.min(x0, x1), GROUND - y - tall, Math.abs(x1 - x0), tall);
    rect(0x3dff7c, h.x - R.shot.width, h.x + R.shot.width, h.y, h.low ? R.body.crouch : R.body.stand);
    for (const s of c.shots) rect(0x4aa8ff, s.x - HALF[s.art]!, s.x + HALF[s.art]!, s.y - 28, 56);
    for (const f of c.foes) rect(0x4aa8ff, f.x - R.body.half, f.x + R.body.half, 0, R.foeHeight);
    if (b) rect(0xff3b30, h.x + b.from * h.facing, h.x + b.to * h.facing, b.low ? 0 : h.y + R.body.fist, b.low ? R.body.crouch : 100);
  }
  /** Pausa breve de un impacto. El golpe que remata no la tiene, porque ya se ve la victoria. */
  private freeze(s: number) { if (this.mode === 'play') { this.hold = s; this.hero.anims.pause(); } }
  /** Cuantos más sellos lleva, más retumba el golpe. */
  private impact(m: Move, x: number, y: number) {
    this.extend(m === 'low' ? 'golpebajo' : m, 1); sfx(m === 'low' ? 'jab' : m, 1, this.c.marks / R.maxMarks); const big = m === 'hook' || m === 'slap'; this.spark(x, y, big ? 130 : 80);
    this.freeze({ jab: 0.03, cross: 0.045, hook: 0.09, slap: 0.09, low: 0.03 }[m]); if (big) this.cameras.main.shake(110, 0.006);
  }
  private show(e: Ev) {
    const h = this.h, hand = GROUND - h.y - (h.low ? 60 : 130);
    switch (e.t) {
      case 'hit':
        this.impact(e.move, FIELD.front + 16, e.move === 'hook' ? hand - 40 : hand); this.jolt(e.move === 'hook' ? 14 : 7); break;
      case 'blocked': sfx('clang'); break;
      case 'premiere': this.hostSays(HOST.premiere[this.turns.premiere++ % HOST.premiere.length]!); sfx('especial'); break;
      case 'finale': {
        const n = this.turns.finale++; this.announce('sasel', 'VAYA TERMINANDO', 36, '#ffd54a', n ? HOST.finale[n % HOST.finale.length] : 'SALTA LAS NOTAS BAJAS, AGÁCHATE CON LAS ALTAS'); sfx('choir'); break;
      }
      case 'shieldBroken': this.gasp = this.time.now + 800; sfx('segment'); this.cameras.main.flash(120); break;
      case 'grade': this.stampGrade(e.n, e.extra); break;
      case 'orb': { const o = this.c.orbs.find((k) => k.id === e.id); if (o) this.orbArt.set(e.id, image(this, 'orbe', o.x, 0, 66).setDepth(30).setVisible(false)); break; }
      case 'orbGone': erase(this.orbArt, e.id); break;
      case 'rise': {
        sfx(hero().moves.shoryu.sound); this.announce('shout', `¡${hero().moves.shoryu.name}!`, 34, '#ffd54a');
        const flame = image(this, 'estela', h.x + 20 * h.facing, GROUND, 400).setOrigin(0.5, 1).setFlipX(h.facing < 0).setDepth(17), full = flame.scaleY; flame.scaleY = full * 0.2;
        this.tweens.add({ targets: flame, scaleY: full, duration: 130, ease: 'Cubic.out' }); this.tweens.add({ targets: flame, alpha: 0, delay: 200, duration: 260, onComplete: () => flame.destroy() }); break;
      }
      case 'shoryu': {
        const n = e.marks; sfx('hook', 1, n / R.maxMarks); if (n) sfx('burst', 1, n / R.maxMarks);
        // El golpe se congela con el puño ya en alto.
        this.spark(e.x + (e.foe ? 0 : 20), GROUND - 150, 150 + n * 22); this.extend('shoryu', 2); this.freeze(0.12); this.cameras.main.shake(160 + 40 * n, 0.008 + 0.0015 * n); this.cameras.main.flash(80, 255, 220, 120);
        if (!e.foe) { this.jolt(16 + n * 4); this.rubble(4 + n * 3); } break;
      }
      case 'foeOrb': { const f = this.c.foes.find((k) => k.id === e.id); sfx('orbhit'); if (f) this.spark(f.x, GROUND - 100, e.down ? 130 : 90); break; }
      case 'burst': {
        if (!e.marks) { sfx('orbhit'); this.spark(FIELD.front + 24, GROUND - 120, 80); this.jolt(5); break; }
        const n = e.marks; sfx('burst', 1, n / R.maxMarks); this.spark(BOSS_X - 60, 330, 90 + n * 32); this.jolt(10 + n * 4); this.rubble(n * 3); this.cameras.main.shake(70 * n, 0.003 * n); break;
      }
      case 'segment': sfx('segment'); if (e.left || !this.host) this.bossArt.setFrame(3 - e.left); this.cameras.main.shake(320, 0.014); this.cameras.main.flash(90); this.rubble(24); if (e.left) this.say(); break;
      case 'foe': { const f = this.c.foes.find((k) => k.id === e.id); if (f) this.foeArt.set(e.id, play(sprite(this, f.kind, f.x, GROUND).setDepth(16), f.kind)); break; }
      case 'foeHit': { const f = this.c.foes.find((k) => k.id === e.id); this.impact(e.move, f?.x ?? h.x, hand + 20); break; }
      case 'foeBlock': sfx('clang'); break;
      case 'guest': sfx('especial'); break;
      case 'pose': sfx('warn', 1.5); break;
      case 'flash': sfx('clang', 1.7); this.cameras.main.flash(220); break;
      case 'stolen': sfx('error'); this.motion.clear(); this.cameras.main.shake(160, 0.008); this.announce('pickup', '¡TE ROBA LA CARGA!', 28, '#ff7b6b', 'PÉGALE ANTES DE QUE ESCAPE'); break;
      case 'recovered': {
        sfx('recoger'); this.announce('pickup', 'CARGA RECUPERADA', 26, '#9be89b');
        const k = image(this, 'chip', this.chip.x, this.chip.y, 40).setDepth(73); this.tweens.add({ targets: k, x: 140, y: 66, duration: 380, ease: 'Cubic.in', onComplete: () => k.destroy() }); break;
      }
      case 'pickup': { const p = this.c.pickups.find((k) => k.id === e.id); if (p) this.dropArt.set(e.id, image(this, `p_${p.kind}`, p.x, 0, DROP).setDepth(19)); break; }
      case 'pickupTaken': sfx('recoger', e.kind === 'pobre' ? 0.6 : 1); this.announce('pickup', PICKUPS[e.kind].name, 26, e.kind === 'pobre' ? '#ff7b6b' : '#9be89b', explain(e.kind)); break;
      case 'pickupGone': erase(this.dropArt, e.id); break;
      case 'thrown': sfx('thrown'); this.jolt(6 + e.dmg / 3); this.spark(FIELD.front + 20, GROUND - 110, 60 + 2 * e.dmg); this.rubble(Math.ceil(e.dmg / 5)); break;
      case 'foeGone': erase(this.foeArt, e.id); break;
      case 'aim': sfx('warn'); this.warning?.destroy(); this.warning = image(this, 'aviso', 46, GROUND - e.y - 42, 84).setDepth(40); break;
      case 'shot': {
        const s = this.c.shots.find((k) => k.id === e.id); if (!s) break;
        const shout = s.art === 'grito', art = s.art === 'beso' ? txt(this, 0, 0, '♥\uFE0E', 54, '#ff5fa2') : image(this, s.art, 0, 0, shout ? 82 * this.zoom() : s.art === 'mando' ? 42 : s.art === 'nota' ? 52 : 58);
        this.shotArt.set(e.id, this.add.container(s.x, GROUND - s.y, shout ? [art, txt(this, 0, -2, draw(SHOUTS), 20 * this.zoom(), '#fff')] : [art]).setDepth(17));
        if (s.art === 'av_remake') this.announce('shout', 'REMAKE DEL REMASTER', 28, '#6fe9ff');
        if (s.owner !== undefined) sfx(shout ? 'shout' : 'mando'); break;
      }
      case 'returned': {
        // La chispa sale en el borde del proyectil que mira al héroe.
        const s = this.c.shots.find((k) => k.id === e.id), x = s ? s.x - HALF[s.art]! * h.facing : h.x + 60 * h.facing;
        this.impact(h.low ? 'low' : 'cross', x, GROUND - (s?.y ?? 70)); break;
      }
      case 'shotGone': erase(this.shotArt, e.id); if (e.dmg) { sfx('thrown'); this.jolt(14); this.spark(FIELD.front + 20, GROUND - 60, 110); } break;
      case 'hurt': this.motion.clear(); sfx('hurt'); this.cameras.main.shake(180, 0.01); this.tweens.add({ targets: this.hud.time, scale: { from: 1.7, to: 1 }, duration: 350 }); break;
      case 'hype': sfx('choir', 1.6); this.rise(`HYPE +${e.hp}`); break;
      case 'charged': sfx('listo'); this.lit = this.time.now + 900; break;
      case 'sasel': this.announce('sasel', `-${e.dmg}`, 100, '#ffd54a'); break;
      case 'bolt': {
        sfx('thunder', 0.9 + Math.random() * 0.4); this.jolt(10); this.cameras.main.shake(90, 0.004); this.spark(BOSS_X - 40, GROUND - 190, 130);
        const g = this.add.graphics().setDepth(38); lightning(g, BOSS_X - 40, GROUND - 190); if (e.x !== undefined) { lightning(g, e.x, GROUND - 60); this.spark(e.x, GROUND - 70, 130); }
        this.tweens.add({ targets: g, alpha: 0, duration: 260, onComplete: () => g.destroy() }); break;
      }
      // Phil y Sasel congelan el combate y dan la victoria al acabar su escena.
      case 'destroyed': if (this.mode !== 'freeze') this.finish(true); break;
      case 'timeout': this.finish(false); break;
    }
  }
  /** Texto que sube desde el objetivo. */
  private rise(t: string) { const o = txt(this, BOSS_X - 20, 250, t, 34, '#6fe9ff').setDepth(60); this.tweens.add({ targets: o, y: 170, alpha: 0, duration: 1100, ease: 'Quad.in', onComplete: () => o.destroy() }); }
  /** Estampa la nota nueva sobre la anterior. El sonido lo pone el golpe. */
  private stampGrade(n: number, extra: number) {
    const t = this.hud.stamp, top = n === R.maxMarks, big = n >= R.maxMarks - 1; this.grade = n; this.tweens.killTweensOf(t);
    t.setText(extra ? `${GRADES[n]} x${extra}` : GRADES[n]!).setColor(GRADE_COLORS[n]!).setFontSize(big ? 42 : 30).setScale(extra ? 1.4 : 2.2).setAlpha(0.3);
    this.tweens.add({ targets: t, scale: 1, alpha: 1, duration: 110, ease: 'Cubic.in' });
    if (extra) return;
    // Anillo que se abre desde el sello.
    const ring = this.add.ellipse(t.x + t.width / 2, t.y, 90, 48).setStrokeStyle(6, Phaser.Display.Color.HexStringToColor(GRADE_COLORS[n]!).color).setDepth(71);
    this.tweens.add({ targets: ring, scale: 1.4 + n * 0.25, alpha: 0, delay: 90, duration: 300, onComplete: () => ring.destroy() });
    if (big) { const glow = this.add.rectangle(W / 2, H / 2, W, H, 0xffe68c, top ? 0.35 : 0.2).setDepth(4); this.tweens.add({ targets: glow, alpha: 0, duration: 260, onComplete: () => glow.destroy() }); }
  }
  private hostSays(t: string) {
    this.line?.destroy(); const l = this.line = txt(this, HOST_X - 45, GROUND - 235, t, 24 * this.zoom(), '#fff', 190 * this.zoom()).setDepth(60);
    this.tweens.add({ targets: l, alpha: 0, delay: 1500, duration: 250, onComplete: () => l.destroy() });
  }
  /** El GOTY se entrega entero, entre aplausos. */
  private award() {
    const p = this.host!; sfx('goty'); this.shield?.setVisible(false); this.gasp = 0;
    this.bossArt.setFrame(3); play(p, 'aplauso');
    // Al cogerlo, el pedestal se queda abierto y vacío.
    this.time.delayedCall(1800, () => { this.bossArt.setFrame(2); p.stop().setFrame(8).setDepth(21); this.tweens.add({ targets: p, x: BOSS_X - 90, duration: 500, ease: 'Quad.out' }); });
    for (let i = 0; i < 70; i++) {
      const b = this.add.rectangle(Math.random() * W, -20 - Math.random() * 260, 8, 14, [0xffd54a, 0xfff3b0, 0x9b4dca][i % 3]).setAngle(Math.random() * 360).setDepth(35);
      this.tweens.add({ targets: b, y: GROUND + 40, angle: b.angle + 540, duration: 1700 + Math.random() * 1500 });
    }
  }
  private unwarn() { this.warning?.destroy(); this.warning = undefined; }
  private finish(win: boolean) {
    // El bonus no se pierde. Si se acaba el tiempo, se cuenta lo hecho.
    const bonus = this.c.run.stage.id === 'bonus', happy = win || bonus;
    this.mode = 'end'; this.unwarn(); this.hero.anims.resume(); this.h.y = 0; this.h.low = false; this.hush(); music(); play(this.hero, happy ? 'gana' : 'pierde');
    for (const s of [...this.foeArt.values(), ...this.shotArt.values(), ...this.orbArt.values(), ...this.dropArt.values()]) this.tweens.add({ targets: s, alpha: 0, duration: 300 });
    if (win && this.host) this.award(); else if (win) { this.bossArt.setFrame(3); this.rubble(30); sfx('ko'); } else sfx(bonus ? 'ok' : 'error');
    const t = txt(this, W / 2, 170, win ? 'GG EZ' : bonus ? 'TIEMPO' : 'ROFLSTOMPED', 110, happy ? '#9be89b' : '#ff7b6b', 820).setDepth(80).setScale(3).setAlpha(0); this.tweens.add({ targets: t, scale: 1, alpha: 1, duration: 200, delay: 250 });
    this.time.delayedCall(win && this.host ? 3800 : happy ? 2400 : 2900, () => this.scene.start('victory', { win }));
  }

  private foeFrame(f: Foe, s: Phaser.GameObjects.Sprite) {
    // Lanzado desde atrás, describe un arco por encima del héroe.
    const at = this.clock.at(f), lift = f.over && f.state === 'flung' ? arc(at.x, f.from) : 0;
    // El signo de la escala horizontal voltea el sprite.
    s.setPosition(at.x + (f.state === 'dazed' ? Math.sin(this.time.now / 18) * 4 : 0), GROUND - lift).setScale(Math.abs(s.scaleX) * (f.state === 'flung' ? -f.dir : f.dir), s.scaleY);
    // Mientras suena la música de cierre, hasta los enemigos se paran a escuchar.
    if (f.state === 'walk' && this.c.act?.kind === 'finale') { s.stop().setFrame(0).setTint(0xffffff); return; }
    if (f.state === 'walk' || (f.state === 'flee' && f.left <= 0)) { play(s, f.kind, true).setTint(0xffffff).anims.timeScale = this.c.run.difficulty.tempo; return; }
    s.stop(); const rest = isGuest(f.kind) ? R.guests[f.kind].rest : R.ranged[f.kind]?.rest ?? R.foe.rest, hit = f.state === 'rest' && f.kind !== 'envidioso' && f.left > rest - 0.3;
    s.setFrame({ windup: 4, rest: hit ? 5 : 0, block: 8, guard: 8, pose: 4, flee: 5, dazed: f.left > R.foe.dazed ? 7 : 0, flung: 6 }[f.state]).setTint(f.state === 'dazed' ? 0x8fd8ff : f.state === 'windup' && Math.sin(this.time.now / 40) > 0 ? 0xff8a80 : 0xffffff);
  }
  private paint() {
    if (G.tutorial) this.coach();
    const c = this.c, u = this.hud, h = this.h, b = this.hero, now = this.time.now;
    const spot = this.clock.at(h); b.setPosition(spot.x, GROUND - spot.y).setScale(Math.abs(b.scaleX) * h.facing, b.scaleY);
    for (const f of c.foes) { const s = this.foeArt.get(f.id); if (s) this.foeFrame(f, s); }
    if (now > this.sob) {
      // Las lágrimas del dibujo se ven poco a este tamaño. Se añaden gotas que saltan de la cara.
      this.sob = now + 110; for (const f of c.foes) if (f.kind === 'pipero' || f.kind === 'pipera') this.tear(f.x + 14 * f.dir, GROUND - 138, f.dir);
    }
    for (const s of c.shots) { const { x, y } = this.clock.at(s), boss = s.owner === undefined, lift = s.over === undefined ? 0 : arc(x, s.over); this.shotArt.get(s.id)?.setPosition(x, GROUND - y - lift).setAngle(s.mine || s.art === 'mando' ? now : boss ? Math.sin(now / 90) * 8 : Math.sin(now / 60) * 5); }
    // El tamaño del orbe enseña la fuerza que le queda.
    for (const o of c.orbs) this.orbArt.get(o.id)?.setPosition(this.clock.at(o).x, GROUND - o.y - 38).setDisplaySize(54 + 12 * (o.base + o.marks), 54 + 12 * (o.base + o.marks)).setAngle(now).setVisible(o.wait <= 0 && Math.abs(o.x - h.x) > 45);
    this.paintGuest(); this.paintHost(); this.paintPickups(); this.trail(); this.boxes();
    if (this.warning) { if (c.aiming > 0) this.warning.setAlpha(blink(now)); else this.unwarn(); }
    // Al perder o gastar los golpes, el sello vuelve a 0/10.
    if (c.marks !== this.grade) { if (c.marks < this.grade) { this.tweens.killTweensOf(u.stamp); u.stamp.setText(GRADES[c.marks]!).setColor(GRADE_COLORS[c.marks]!).setFontSize(30).setScale(1).setAlpha(1); } this.grade = c.marks; }
    u.time.setText(c.practice ? '∞' : `${Math.ceil(c.time)}`).setColor(c.time < 10 || c.stun > 0 ? '#ff5a4d' : '#ffd54a'); u.score.setText(c.run.score.toLocaleString('es-ES'));
    u.hp.scaleX = c.hp / c.maxHp; u.combo.setText(c.combo > 1 ? `${c.combo} GOLPES` : '');
    // Una carga a medias se ve apagada. Al completarse parpadea un momento.
    u.power.forEach((r, i) => { const full = i < c.charges, flash = i === c.charges - 1 && now < this.lit && Math.sin(now / 40) > 0; r.setScale(Phaser.Math.Clamp(c.run.power / R.power.charge - i, 0, 1), 1).setFillStyle(flash ? 0xffffff : full ? 0x3dff7c : 0x2a7a48); });
    const pads = padLabels();
    [R.power.phil, R.power.sasel].forEach((price, i) => {
      const k = u.keys[i]!, ready = c.charges >= price; (k.list[2] as Text).setText(pads ? [pads.l, pads.r][i]! : `${this.pad.touch ? 'U' : ''}${i + 1}`);
      // Al poder pagarlo da un salto y parpadea tres veces. Después se queda encendida.
      if (!ready) this.fresh[i] = 0; else if (!this.fresh[i]) { this.fresh[i] = now; this.tweens.add({ targets: k, scale: { from: 1.6, to: 1 }, duration: 220, ease: 'Back.out' }); }
      const age = now - this.fresh[i]!; k.setAlpha(!ready ? 0.3 : age < 2000 && age % 667 > 333 ? 0.4 : 1);
    });
    this.pad.ready('phil', c.charges >= R.power.phil); this.pad.ready('sasel', c.charges >= R.power.sasel); this.pad.show(!['pause', 'lesson', 'end'].includes(this.mode));
    b.setAlpha(c.safe > 0 && c.stun <= 0 && Math.sin(now / 30) > 0 ? 0.4 : 1);
    u.stamp.setAngle(c.marks >= R.maxMarks - 1 ? Math.sin(now / 70) * 2 : 0);
    this.sky.setVisible(c.storm > 0 && this.mode !== 'end');
    // Parpadea cuando está a punto de volver a cerrarse.
    this.shield?.setVisible(this.mode !== 'end' && (c.shielded || (c.openLeft < 1 && Math.sin(now / 40) > 0)));
  }
  /** El especial avisa con una señal sobre la cabeza y el destello del galán con una estrella que crece. La envidiosa enseña el chip robado. */
  private paintGuest() {
    const f = this.mode === 'end' ? undefined : this.c.foes.find((k) => isGuest(k.kind)), x = f ? this.clock.at(f).x : 0, now = this.time.now;
    this.alert.setVisible(f?.state === 'windup').setPosition(x, GROUND - 205).setAlpha(blink(now));
    this.chip.setVisible(!!f?.loot).setPosition(x, GROUND - 215 + Math.sin(now / 80) * 4);
    this.glint.setVisible(f?.state === 'pose').setPosition(x, GROUND - 170).setAngle(now / 4).setScale(0.6 + 1.6 * (1 - (f?.left ?? 0) / R.guests.galan.windup));
  }
  private paintHost() {
    const p = this.host, a = this.c.act?.kind, now = this.time.now, loud = a === 'finale' && this.mode !== 'end'; if (!p) return;
    if (loud !== this.loud) { this.loud = loud; swellMusic(loud); }
    if (this.mode === 'end') return;
    const pose = now < this.gasp ? 5 : a === 'finale' ? 4 : a === 'premiere' ? 3 : this.c.shots.some((s) => !s.mine && s.owner === undefined) ? 2 : 0;
    if (pose) p.stop().setFrame(pose); else play(p, 'pochos', true);
  }
  private paintPickups() {
    const c = this.c, now = this.time.now;
    for (const p of c.pickups) this.dropArt.get(p.id)?.setPosition(p.x, GROUND - this.clock.at(p).y - DROP / 2).setAlpha(p.left < 2 && Math.sin(now / 45) < 0 ? 0.25 : 1);
    for (const [k, a] of this.effectArt) if (!c.effects.some((e) => e.kind === k)) { a.icon.destroy(); a.left.destroy(); this.effectArt.delete(k); }
    c.effects.forEach((e, i) => {
      let a = this.effectArt.get(e.kind);
      if (!a) this.effectArt.set(e.kind, (a = { icon: image(this, `p_${e.kind}`, 0, 70, 34).setDepth(72), left: txt(this, 0, 100, '', 17 * this.zoom()).setDepth(72) }));
      a.icon.x = a.left.x = 365 + i * 36; a.left.setText(`${Math.ceil(e.left)}`);
    });
  }
}
