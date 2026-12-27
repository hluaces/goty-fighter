import type Phaser from 'phaser';
/** Pantalla completa en móviles y botones redondos de las esquinas. */
type Page = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
const page = document.documentElement as Page, HINT = 'bonus-instalar', SIZE = 44, GAP = 6;
const isTouch = () => matchMedia('(pointer: coarse)').matches || document.body.classList.contains('tactil');
const supported = () => !!(page.requestFullscreen || page.webkitRequestFullscreen);
const active = () => !!(document.fullscreenElement || (document as { webkitFullscreenElement?: Element }).webkitFullscreenElement);
/** Abierta desde el icono de la pantalla de inicio. */
const installed = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || !!(navigator as { standalone?: boolean }).standalone;
/** Hay que llamarla dentro de un gesto. El navegador puede negarse a cualquiera de los dos pasos y el juego sigue igual. */
async function enter() {
  if (active() || installed()) return;
  try { await (page.requestFullscreen ? page.requestFullscreen({ navigationUI: 'hide' }) : page.webkitRequestFullscreen?.()); } catch { return; }
  try { await (screen.orientation as unknown as { lock(o: string): Promise<void> }).lock('landscape'); } catch { /* solo Android deja fijarla */ }
}
/** Si toca explicar cómo instalarla, que es la única pantalla completa del iPhone. Solo dice que sí una vez. */
export function installHint() {
  if (!isTouch() || supported() || installed()) return false;
  try { if (localStorage.getItem(HINT)) return false; localStorage.setItem(HINT, 'si'); } catch { /* modo privado */ }
  return true;
}
/** Botón redondo sobre el juego. No se queda el foco ni cuenta como pulsación de la partida. */
export function cornerButton(id: string, label: string, fn: () => void) {
  const b = document.createElement('button'); b.id = id; b.className = 'esquina'; b.type = 'button'; b.setAttribute('aria-label', label);
  // Phaser escucha en `window` y contaría la pulsación como suya. `keyup` pasa para que el mando suelte sus teclas.
  for (const k of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'keydown']) b.addEventListener(k, (e) => e.stopPropagation());
  b.addEventListener('mousedown', (e) => e.preventDefault());
  b.addEventListener('click', () => { fn(); b.blur(); });
  document.body.append(b); return b;
}
/** `fighting` dice si se está en combate, donde los botones cambian de sitio. */
export function setupScreen(game: Phaser.Game, sound: HTMLButtonElement, fighting: () => boolean) {
  const full = cornerButton('pantalla', 'Pantalla completa', () => void enter());
  full.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>';
  const place = () => {
    full.hidden = !isTouch() || !supported() || active() || installed();
    // Si las bandas negras son anchas, los botones van dentro y no tapan el juego. En una estrecha solo cabe uno.
    const band = game.canvas.getBoundingClientRect().left, fits = band >= SIZE + 4, pair = !full.hidden && band >= 2 * SIZE + GAP + 4, left = (band - (pair ? 2 * SIZE + GAP : SIZE)) / 2;
    for (const b of [sound, full]) b.classList.toggle('banda', fits);
    sound.style.left = fits ? `${left}px` : ''; full.style.left = pair ? `${left + SIZE + GAP}px` : fits ? 'auto' : ''; full.style.right = fits && !pair ? `${left}px` : '';
  };
  // Algunos móviles dan el tamaño nuevo un poco después de avisar.
  const relayout = () => { for (const ms of [0, 350]) setTimeout(() => { game.scale.refresh(); place(); }, ms); };
  for (const e of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(e, relayout);
  window.addEventListener('orientationchange', relayout); window.visualViewport?.addEventListener('resize', relayout);
  window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !document.body.classList.contains('tactil')) { document.body.classList.add('tactil'); place(); } }, true);
  // El primer toque, que suele ser el de la moneda. El permiso llega al levantar el dedo, no al apoyarlo.
  const first = (e: PointerEvent) => { if (e.pointerType !== 'touch') return; window.removeEventListener('pointerup', first, true); void enter(); };
  window.addEventListener('pointerup', first, true);
  // Safari amplía con dos toques seguidos aunque haya `touch-action: none` (WebKit 218015). Cancelar el toque lo evita, pero anula el clic y el desplazamiento.
  document.addEventListener('touchstart', (e) => { if (e.cancelable && !(e.target as Element).closest('#g button, #g a, .creditos, .esquina')) e.preventDefault(); }, { passive: false });
  game.scale.on('resize', place); game.events.once('ready', place);
  game.events.on('step', () => document.body.classList.toggle('combate', fighting()));
}
