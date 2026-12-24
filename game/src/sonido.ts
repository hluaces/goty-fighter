import { cornerButton } from './pantalla';
import { toggleMute } from './sfx';
/** Estado del sonido, compartido por la tecla M, el menú del título y el botón del altavoz. */
const KEY = 'bonus-sonido', watchers = new Set<() => void>();
let on = true;
export const soundOn = () => on;
export function toggleSound() {
  on = !toggleMute(); try { localStorage.setItem(KEY, on ? 'si' : 'no'); } catch { /* modo privado */ }
  for (const f of watchers) f();
}
/** Llama a `f` en cada cambio. Devuelve la función que deja de avisar. */
export function onSound(f: () => void) { watchers.add(f); return () => { watchers.delete(f); }; }

const ICON = (waves: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9z" fill="#fff" stroke-linejoin="round"/>${waves}</svg>`;
const ON = ICON('<path d="M15.5 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/>'), OFF = ICON('<path d="M16 9l6 6M22 9l-6 6"/>');
/** Tecla M y botón del altavoz, para todas las escenas. Devuelve el botón. */
export function setupSound() {
  try { if (localStorage.getItem(KEY) === 'no') on = !toggleMute(); } catch { /* modo privado */ }
  const b = cornerButton('altavoz', 'Sonido', toggleSound); b.title = 'Sonido (M)';
  const paint = () => { b.innerHTML = on ? ON : OFF; b.setAttribute('aria-pressed', String(on)); };
  onSound(paint); paint();
  // En la fase de captura, para que la M no quite la pausa ni pase pantallas.
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyM' || e.ctrlKey || e.metaKey || e.altKey) return;
    e.stopPropagation(); if (!e.repeat) toggleSound();
  }, true);
  return b;
}
