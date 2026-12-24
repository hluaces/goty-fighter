/** Tecla que hace cada botón en combate y en los menús, por su número en el mando estándar del navegador. Con `''` no hace nada. */
const BUTTONS: Record<number, [fight: string, menu: string]> = {
  0: ['Space', 'KeyQ'], 1: ['KeyE', 'Escape'], 2: ['KeyQ', 'KeyQ'], 3: ['KeyW', 'KeyV'], 4: ['Digit1', ''], 6: ['Digit1', ''], 5: ['Digit2', ''], 7: ['Digit2', ''],
  8: ['Escape', 'Escape'], 9: ['Enter', 'Enter'], 12: ['ArrowUp', 'ArrowUp'], 13: ['ArrowDown', 'ArrowDown'], 14: ['ArrowLeft', 'ArrowLeft'], 15: ['ArrowRight', 'ArrowRight'],
};
/** Cuánto hay que inclinar la palanca, de 0 a 1. Hacia arriba pide más, para no saltar sin querer. */
const TILT = 0.45, UP = 0.7;
/** Phaser busca las teclas por `keyCode`, su número antiguo. El de las letras sale del nombre, como la Q de `KeyQ`. */
const NUMBERS: Record<string, number> = { Space: 32, Escape: 27, Enter: 13, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Digit1: 49, Digit2: 50 };
let used = false;
/** Si lo último que se tocó fue un mando, para enseñar sus botones en vez de las teclas. */
export const onGamepad = () => used;
/** Convierte el mando en pulsaciones de teclado, que ya entienden todas las escenas. */
export function setupGamepad() {
  /** Tecla que mandó cada botón al pulsarse, para soltar la misma aunque entre medias cambie la pantalla. */
  const held = new Map<string, string>(); let running = false;
  const send = (type: 'keydown' | 'keyup', code: string) => {
    const e = new KeyboardEvent(type, { code, bubbles: true, cancelable: true });
    Object.defineProperty(e, 'keyCode', { value: NUMBERS[code] ?? code.charCodeAt(3) }); window.dispatchEvent(e);
  };
  const set = (id: string, on: boolean, code: string) => {
    const old = held.get(id); if (on === (old !== undefined)) return;
    if (on) { used = true; held.set(id, code); if (code) send('keydown', code); } else { held.delete(id); if (old) send('keyup', old); }
  };
  // El navegador no avisa de cada botón. Hay que mirar el mando en cada fotograma.
  const read = () => {
    const pads = navigator.getGamepads().filter((p) => p?.connected), menu = document.body.classList.contains('combate') ? 0 : 1;
    for (const [n, codes] of Object.entries(BUTTONS)) set(n, pads.some((p) => p!.buttons[Number(n)]?.pressed), codes[menu]);
    const x = pads.map((p) => p!.axes[0] ?? 0), y = pads.map((p) => p!.axes[1] ?? 0);
    set('left', x.some((v) => v < -TILT), 'ArrowLeft'); set('right', x.some((v) => v > TILT), 'ArrowRight'); set('up', y.some((v) => v < -UP), 'ArrowUp'); set('down', y.some((v) => v > TILT), 'ArrowDown');
    if (pads.length || held.size) requestAnimationFrame(read); else running = false;
  };
  window.addEventListener('gamepadconnected', () => { if (!running) { running = true; read(); } });
  // Con `isTrusted` se descartan las teclas que simula el propio mando.
  for (const k of ['keydown', 'pointerdown']) window.addEventListener(k, (e) => { if (e.isTrusted) used = false; }, true);
}
