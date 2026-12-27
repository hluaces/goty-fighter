import { useThumb } from './core/motion';
import { onDevice, padLabels } from './mando';
import { Stick, type Dir } from './core/stick';
type Btn = 'left' | 'right' | 'down' | 'jump' | 'punch' | 'special' | 'shoryu' | 'phil' | 'sasel';
// A y S hacen lo mismo que 1 y 2, por si una extensión del navegador se queda con los números.
const KEYS: Record<string, Btn> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'down', ArrowUp: 'jump', Space: 'jump', KeyQ: 'punch', KeyW: 'special', KeyE: 'shoryu', Digit1: 'phil', KeyA: 'phil', Numpad1: 'phil', Digit2: 'sasel', KeyS: 'sasel', Numpad2: 'sasel' };
/** Teclas que confirman en los menús. */
export const CONFIRM = ['Enter', 'Space', 'KeyQ'];
/** Cualquier tecla de juego pasa una pantalla de espera. La M queda fuera porque cambia el sonido. */
export const passes = (e: KeyboardEvent) => !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey && /^(Key(?!M)|Digit|Numpad|Arrow|Enter|Space|Escape)/.test(e.code);
/** Cuatro botones que valen para cualquier protagonista. Se salta con el joystick y ↓ + ESPECIAL es el gancho. */
const BUTTONS: [Btn, string][] = [['phil', 'ULTRA 1'], ['sasel', 'ULTRA 2'], ['special', 'ESPECIAL'], ['punch', 'GOLPE']];
/** Recorrido del joystick en píxeles. */
const REACH = 52;
/** Milisegundos que ESPECIAL espera a que el pulgar acabe de girar o de bajar, y los que se recuerda un salto pedido antes de tocar el suelo. */
const WAIT = 80, JUMP = 130;
/** Teclado y mandos táctiles con la misma interfaz. Los táctiles van en HTML para aprovechar las bandas negras de los lados. */
export class Pad {
  private keys = new Set<Btn>(); private fresh = new Set<Btn>(); private pressed = new Set<Btn>(); private dirs = new Set<Dir>(); private held = new Set<Btn>();
  private root = document.createElement('div'); private knob!: HTMLElement; private on = true;
  /** Campo invisible con el foco durante el combate. Vimium usa los números como contador, salvo cuando se escribe en un campo. */
  private field = Object.assign(document.createElement('input'), { id: 'teclas', readOnly: true, tabIndex: -1, ariaLabel: 'Combate' });
  private stick = new Stick(REACH); private jumped = -Infinity;
  /** ESPECIAL que espera, con el momento en que se pulsó y si ya se estaba abajo. */
  private waiting?: { at: number; low: boolean };
  /** Si hay un dedo en el joystick. */
  private steering = false;
  private thumb = false;
  /** Si se juega con cuatro botones, en la pantalla o en un mando. Los gestos y ↓ van con ESPECIAL, y GOLPE nunca saca un especial. */
  get simple() { return this.thumb || !!padLabels(); }
  /** Olvida los dedos apoyados. Para volver a contar hay que levantarlos y pulsar de nuevo. */
  private release: (() => void)[] = [];
  touch = matchMedia('(pointer: coarse)').matches;
  constructor(events: { once(e: string, f: () => void): unknown }) {
    const dn = (e: KeyboardEvent) => { const b = KEYS[e.code]; if (!b) return; e.preventDefault(); this.thumb = false; useThumb(false); if (e.repeat || this.keys.has(b)) return; this.keys.add(b); if (b === 'special' && padLabels()) this.waiting = { at: performance.now(), low: this.keys.has('down') }; else this.fresh.add(b); };
    const up = (e: KeyboardEvent) => { const b = KEYS[e.code]; if (b) this.keys.delete(b); };
    // Un portátil con pantalla táctil enseña los mandos al primer toque.
    const first = (e: PointerEvent) => { if (e.pointerType === 'touch' && !this.touch) { this.touch = true; this.show(this.on); } };
    useThumb(this.touch); document.body.append(this.field); this.build(); this.show(true);
    // Con un mando sobran los botones de la pantalla.
    const device = onDevice(() => { if (padLabels()) this.lift(); this.show(this.on); });
    window.addEventListener('keydown', dn); window.addEventListener('keyup', up); window.addEventListener('pointerdown', first);
    events.once('shutdown', () => { device(); window.removeEventListener('keydown', dn); window.removeEventListener('keyup', up); window.removeEventListener('pointerdown', first); this.root.remove(); this.field.remove(); });
  }
  private build() {
    this.root.id = 'pad'; this.root.innerHTML = `<div class="zone"><div class="base"><div class="knob"></div></div></div><div class="btns">${BUTTONS.map(([b, t]) => `<button type="button" data-b="${b}">${t}</button>`).join('')}</div>`;
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    this.knob = this.root.querySelector('.knob')!;
    for (const el of this.root.querySelectorAll<HTMLElement>('button')) {
      const b = el.dataset.b as Btn, fingers = new Set<number>(), made = new Set<Btn>();
      const off = (e: PointerEvent) => { fingers.delete(e.pointerId); if (!fingers.size) { for (const k of made) this.pressed.delete(k); made.clear(); el.classList.remove('on'); } };
      this.release.push(() => { fingers.clear(); made.clear(); });
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault(); el.setPointerCapture(e.pointerId); fingers.add(e.pointerId); el.classList.add('on');
        this.thumb = true; useThumb(true);
        if (b === 'special') { this.waiting = { at: performance.now(), low: this.dirs.has('down') }; return; }
        made.add(b); this.pressed.add(b); this.fresh.add(b);
      });
      for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(k, off);
    }
    this.joystick(this.root.querySelector('.zone')!, this.root.querySelector('.base')!); document.body.append(this.root);
  }
  /** El centro del joystick es el punto donde se apoya el dedo. */
  private joystick(zone: HTMLElement, base: HTMLElement) {
    const { stick, knob } = this; let id = -1, home = [0, 0];
    const draw = () => { const [x, y] = stick.origin; knob.style.transform = `translate(${stick.x}px, ${stick.y}px)`; base.style.transform = id < 0 ? '' : `translate(${x - home[0]!}px, ${y - home[1]!}px)`; };
    const read = () => {
      const now = new Set(stick.dirs); for (const d of now) if (!this.dirs.has(d)) { this.fresh.add(d); if (d === 'jump') this.jumped = performance.now(); }
      this.dirs = now; draw();
    };
    const stop = () => { id = -1; this.steering = false; stick.stop(); this.dirs.clear(); draw(); };
    this.release.push(stop);
    zone.addEventListener('pointerdown', (e) => {
      if (id !== -1) return;
      e.preventDefault(); this.thumb = this.steering = true; useThumb(true); const r = base.getBoundingClientRect(); home = [r.left + r.width / 2, r.top + r.height / 2];
      id = e.pointerId; zone.setPointerCapture(id); stick.start(e.clientX, e.clientY); draw();
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      // Un giro rápido trae varios puntos en un solo aviso.
      for (const p of e.getCoalescedEvents?.() ?? []) { stick.move(p.clientX, p.clientY, performance.now()); read(); }
      stick.move(e.clientX, e.clientY, performance.now()); read();
    });
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) zone.addEventListener(k, (e) => { if (e.pointerId === id) stop(); });
  }
  show(on: boolean) { this.on = on; this.root.style.display = on && this.touch && !padLabels() ? '' : 'none'; }
  /** Enciende el botón de un especial que ya se puede pagar. Al encenderse parpadea tres veces. */
  ready(b: 'phil' | 'sasel', on: boolean) { this.root.querySelector(`[data-b=${b}]`)!.classList.toggle('ready', on); }
  poll() {
    if (!this.touch && document.activeElement === document.body) this.field.focus({ preventScroll: true });
    const now = performance.now(), w = this.waiting, dirs = new Set([...this.dirs, ...this.keys].filter((b) => b === 'left' || b === 'right' || b === 'down'));
    /** Con el mando en diagonal, ESPECIAL espera porque el giro aún puede acabar en →. */
    const turning = this.keys.has('down') && dirs.size > 1;
    // En el centro también espera, por si ESPECIAL llega un instante antes que ↓.
    if (w && !(now < w.at + WAIT && (turning || this.stick.rolling(w.at, now) || (this.steering && !this.dirs.size)))) {
      this.waiting = undefined; this.fresh.add(dirs.has('down') || (w.low && !dirs.size) ? 'shoryu' : 'special');
    }
    if (now - this.jumped < JUMP) this.fresh.add('jump');
    this.held = new Set([...this.keys, ...this.pressed, ...this.dirs]);
  }
  /** Si se acaba de pulsar un botón que remata un gesto. */
  get gesture() { return this.hit('special') || this.hit('shoryu') || (this.hit('punch') && !this.simple); }
  down(b: Btn) { return this.held.has(b) || this.fresh.has(b); }
  hit(b: Btn) { return this.fresh.has(b); }
  end() { this.fresh.clear(); }
  /** Olvida solo lo que se toca en la pantalla. */
  private lift() { for (const f of this.release) f(); this.waiting = undefined; this.jumped = -Infinity; this.pressed.clear(); for (const b of this.root.querySelectorAll('.on')) b.classList.remove('on'); }
  reset() { this.lift(); this.keys.clear(); this.fresh.clear(); this.held.clear(); }
}
