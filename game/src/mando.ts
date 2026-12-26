/** Tecla que hace cada botón en combate y en los menús, por su número en el mando estándar del navegador. Con `''` no hace nada. */
const BUTTONS: Record<number, [fight: string, menu: string]> = {
  0: ['Space', 'KeyQ'], 1: ['KeyE', 'Escape'], 2: ['KeyQ', 'KeyQ'], 3: ['KeyW', 'KeyV'], 4: ['Digit1', ''], 6: ['Digit1', ''], 5: ['Digit2', ''], 7: ['Digit2', ''],
  8: ['Escape', 'Escape'], 9: ['Enter', 'Enter'], 12: ['ArrowUp', 'ArrowUp'], 13: ['ArrowDown', 'ArrowDown'], 14: ['ArrowLeft', 'ArrowLeft'], 15: ['ArrowRight', 'ArrowRight'],
};
/** Cuánto hay que inclinar la palanca, de 0 a 1. Hacia arriba pide más, para no saltar sin querer. */
const TILT = 0.45, UP = 0.7;
/** Phaser busca las teclas por `keyCode`, su número antiguo. El de las letras sale del nombre, como la Q de `KeyQ`. */
const NUMBERS: Record<string, number> = { Space: 32, Escape: 27, Enter: 13, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Digit1: 49, Digit2: 50 };
/** Rótulos de un mando. `a`, `b`, `x` e `y` nombran el botón de abajo, derecha, izquierda y arriba. */
export type Labels = { a: string; b: string; x: string; y: string; l: string; r: string; back: string };
const XBOX: Labels = { a: 'A', b: 'B', x: 'X', y: 'Y', l: 'LB', r: 'RB', back: 'VIEW' };
const PS4: Labels = { a: '✕', b: '○', x: '☐', y: '△', l: 'L1', r: 'R1', back: 'SHARE' };
const PS5: Labels = { ...PS4, back: 'CREATE' };
const NINTENDO: Labels = { a: 'B', b: 'A', x: 'Y', y: 'X', l: 'L', r: 'R', back: '−' };
/**
 * Rótulos según el `id` del navegador. Un mando desconocido se trata como de Xbox.
 * Chrome: `DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)`
 * Firefox: `054c-0ce6-DualSense Wireless Controller`
 */
export function labelsFor(id: string): Labels {
  if (/xbox|xinput|045e/i.test(id)) return XBOX;
  if (/dualsense|playstation ?5|ps5|\b0?54c\b.*\b0?(ce6|df2)\b/i.test(id)) return PS5;
  // Safari no da el fabricante, y el mando de PS4 se llama solo «Wireless Controller».
  if (/dualshock|playstation|ps[34]|\b0?54c\b|^wireless controller(?!.*vendor)/i.test(id)) return PS4;
  if (/nintendo|switch|joy-con|^pro controller|\b0?57e\b/i.test(id)) return NINTENDO;
  return XBOX;
}
let current: Labels | undefined; const watchers = new Set<() => void>();
/** Rótulos del mando en uso, o nada si lo último que se tocó fue el teclado, el ratón o la pantalla. */
export const padLabels = () => current;
/** Llama a `f` cuando cambian los rótulos o se deja el mando. Devuelve la función que deja de avisar. */
export function onDevice(f: () => void) { watchers.add(f); return () => { watchers.delete(f); }; }
function use(next?: Labels) { if (next === current) return; current = next; for (const f of [...watchers]) f(); }
/** Convierte el mando en pulsaciones de teclado, que ya entienden todas las escenas. */
export function setupGamepad() {
  /** Tecla que mandó cada botón al pulsarse, para soltar la misma aunque entre medias cambie la pantalla. */
  const held = new Map<string, string>(); let running = false;
  const send = (type: 'keydown' | 'keyup', code: string) => {
    const e = new KeyboardEvent(type, { code, bubbles: true, cancelable: true });
    Object.defineProperty(e, 'keyCode', { value: NUMBERS[code] ?? code.charCodeAt(3) }); window.dispatchEvent(e);
  };
  /** Si otro control mantiene la misma tecla, como la cruceta y la palanca a la vez. */
  const shared = (code: string) => [...held.values()].includes(code);
  const set = (id: string, by: Gamepad | null | undefined, code: string) => {
    const old = held.get(id); if (!!by === (old !== undefined)) return;
    if (by) { use(labelsFor(by.id)); const again = shared(code); held.set(id, code); if (code && !again) send('keydown', code); } else { held.delete(id); if (old && !shared(old)) send('keyup', old); }
  };
  // El navegador no avisa de cada botón. Hay que mirar el mando en cada fotograma.
  const read = () => {
    const pads = navigator.getGamepads().filter((p) => p?.connected), menu = document.body.classList.contains('combate') ? 0 : 1;
    for (const [n, codes] of Object.entries(BUTTONS)) set(n, pads.find((p) => p!.buttons[Number(n)]?.pressed), codes[menu]);
    const tilt = (axis: number, sign: number, min: number) => pads.find((p) => (p!.axes[axis] ?? 0) * sign > min);
    set('left', tilt(0, -1, TILT), 'ArrowLeft'); set('right', tilt(0, 1, TILT), 'ArrowRight'); set('up', tilt(1, -1, UP), 'ArrowUp'); set('down', tilt(1, 1, TILT), 'ArrowDown');
    if (pads.length || held.size) requestAnimationFrame(read); else { running = false; use(); }
  };
  window.addEventListener('gamepadconnected', () => { if (!running) { running = true; read(); } });
  // Con `isTrusted` se descartan las teclas que simula el propio mando.
  for (const k of ['keydown', 'pointerdown']) window.addEventListener(k, (e) => { if (e.isTrusted) use(); }, true);
}
