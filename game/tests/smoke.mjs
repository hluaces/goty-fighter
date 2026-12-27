import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
rmSync('shots', { recursive: true, force: true }); mkdirSync('shots', { recursive: true });
const PORT = Number(process.env.PORT ?? 4199);
const srv = await preview({ preview: { port: PORT, strictPort: true }, logLevel: 'error' });
// Con la gráfica real, por OpenGL. Con Vulkan, Chrome sin ventana pierde el contexto WebGL al arrancar. Varias páginas pintadas por software bajan a 1 o 2 fps y agotan las esperas.
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--enable-gpu', '--use-angle=gl'] });
const check = (ok, m) => { if (!ok) throw new Error('FALLO: ' + m); console.log('ok', m); };
async function open(name, opts) {
  const p = await (await br.newContext(opts)).newPage(); const errs = []; await p.addInitScript(quiet);
  p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => m.type() === 'error' && !/favicon|404/.test(m.text()) && errs.push(m.text())); p.on('response', (r) => r.status() >= 400 && !/favicon/.test(r.url()) && errs.push(`${r.status()} ${r.url()}`));
  await p.goto(`http://localhost:${PORT}/?debug=1`); await p.waitForFunction(() => window.bonus?.game.scene.isActive('intro'), null, { timeout: 20000 });
  const on = (s) => p.waitForFunction((k) => window.bonus.game.scene.isActive(k), s, { timeout: 12000 });
  const shot = (n) => p.screenshot({ path: `shots/${name}-${n}.png` });
  const ev = (f, a) => p.evaluate(f, a);
  return { p, errs, on, shot, ev, playing: () => p.waitForFunction(() => window.bonus.game.scene.getScene('fight').mode === 'play', null, { timeout: 12000 }) };
}
/** Sin enemigos, objetos ni especiales automáticos. Se instala en la página. */
const quiet = () => { window.quiet = () => Object.assign(window.bonus.game.scene.getScene('fight').c, { nextFoe: 999, nextShot: 999, drops: [], guestCame: true, finales: [] });
  // Golpea cuando el primer proyectil está a `dist` del héroe y para el dibujo `hold` segundos al devolverlo. La espera no depende de la carga de la máquina.
  window.strikeAt = (dist, hold) => { const f = window.bonus.game.scene.getScene('fight'); let hit = false; const go = () => { const s = f.c.shots[0]; if (s && !hit && s.x > f.h.x - dist) { hit = true; f.pad.fresh.add('punch'); } if (s?.mine) { f.events.off('postupdate', go); f.hold = hold; } }; f.events.on('postupdate', go); };
};
const PC = { viewport: { width: 1280, height: 720 } }, MOVIL = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const state = (ev) => () => ev(() => { const f = window.bonus.game.scene.getScene('fight'), c = f.c, r = window.bonus.G.run; return { hp: c.hp, max: c.maxHp, time: c.time, marks: c.marks, power: c.run.power, score: r.score, stage: r.stageIndex, x: f.h.x, mode: f.mode, destroyed: r.destroyed }; });
/** Entra directo al combate para no depender de los otros recorridos. */
const jump = (g, to, tutorial = false) => g.ev(([k, t]) => { window.bonus.G.tutorial = t; window.bonus.game.scene.getScene('intro').scene.start(k); }, [to, tutorial]);
async function toFight(g) { await jump(g, 'fight'); await g.on('fight'); await g.playing(); }
async function guard(name, opts, fn) { const g = await open(name, opts); try { await fn(g); check(!g.errs.length, `${name} sin errores de consola`); } catch (e) { await g.shot('FALLO'); const at = String(e.stack).match(/smoke\.mjs:\d+:\d+/g)?.[0], f = await g.ev(() => { const f = window.bonus.game.scene.getScene('fight'); return f.c && JSON.stringify({ x: f.h.x, y: f.h.y, mode: f.mode, step: f.step, stun: f.c.stun, foes: f.c.foes, shots: f.c.shots, seen: window.seen }); }); throw new Error(`[${name}] ${at} ${f} ${String(e).slice(0, 300)} | consola: ${g.errs.join(' | ').slice(0, 600)}`); } }
// La condición viaja como texto y se evalúa en el navegador sobre la escena `fight`.
const inFight = (p, fn, arg) => p.waitForFunction(`(${fn})(window.bonus.game.scene.getScene('fight'), ${JSON.stringify(arg ?? null)})`, null, { timeout: 12000 });
/** Espera `n` fotogramas del juego. Una pulsación más corta que un fotograma se pierde si la máquina va cargada. */
const frames = (p, n = 3) => p.evaluate((n) => new Promise((ok) => { const { loop } = window.bonus.game, end = loop.frame + n, go = () => (loop.frame >= end ? ok() : requestAnimationFrame(go)); go(); }), n);
const walk = async (p, key, to) => { await p.keyboard.down(key); await inFight(p, key === 'ArrowRight' ? '(f, x) => f.h.x >= x' : '(f, x) => f.h.x <= x', to); await p.keyboard.up(key); };
/** Punto de la página donde cae un punto del juego. */
const spot = (ev, x, y) => ev(([x, y]) => { const r = document.querySelector('canvas').getBoundingClientRect(); return [r.left + (x * r.width) / 960, r.top + (y * r.height) / 540]; }, [x, y]);
const menus = () => guard('menus', PC, async ({ p, on, shot, ev }) => {
  await shot('0-moneda'); await p.keyboard.press('Enter'); await p.waitForTimeout(550); await shot('1-logo-a'); await p.waitForTimeout(1300); await shot('1-logo-b');
  await p.waitForFunction(() => window.bonus.game.scene.getScene('intro').stage === 3, null, { timeout: 12000 }); await p.waitForTimeout(250); await shot('2-titulo'); check(await ev(() => window.bonus.game.textures.exists('hd_heroe') && !window.bonus.game.textures.exists('px_heroe')), 'la primera visita sale con los gráficos del remake'); await p.keyboard.press('Enter');
  await on('select'); await p.waitForTimeout(300); await shot('3-seleccion');
  for (let i = 0; i < 6; i++) await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await p.waitForTimeout(350); await shot('4-eduardo');
  check(await ev(() => window.bonus.game.scene.isActive('select')), 'un interrogante no se puede elegir');
  await p.keyboard.press('KeyV'); await p.waitForFunction(() => window.bonus.game.textures.exists('px_heroe') && window.bonus.game.scene.isActive('select')); await p.waitForTimeout(400); await shot('5-pixel');
  const sign = () => ev(() => window.bonus.game.scene.getScene('select').children.list.some((o) => o.text === 'ABELLA (LA MALA)'));
  await p.keyboard.press('Enter'); await p.waitForTimeout(1300); check(!(await sign()), 'el rótulo no sale durante el vuelo'); await shot('6-avion');
  await p.waitForFunction(() => window.bonus.game.scene.getScene('select').children.list.some((o) => o.text === 'ABELLA (LA MALA)'), null, { timeout: 12000 }); await p.waitForTimeout(400); await shot('6b-destino'); await on('porra'); await p.waitForTimeout(300); await shot('7-porra');
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await p.waitForTimeout(150); await shot('7b-dificultad'); await p.keyboard.press('Enter'); await on('fight'); check(await ev(() => window.bonus.G.tutorial), 'la primera vez empieza el entrenamiento'); await p.waitForTimeout(400); await shot('8-tuto-pixel');
  await ev(() => window.bonus.game.scene.getScene('fight').endTutorial()); await p.waitForFunction(() => !window.bonus.G.tutorial); await p.waitForTimeout(300);
  await ev(() => window.bonus.game.scene.getScene('fight').scene.start('porra')); await on('porra'); await p.waitForTimeout(200); await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); await on('fight'); check(await ev(() => !window.bonus.G.tutorial), 'las siguientes fases ya no son entrenamiento');
});
/** Créditos de mentira, largos y con enlaces distintos. Apuntan al servidor local para no salir a internet. */
const CREDITOS = Array.from({ length: 25 }, (_, i) => ({ uso: `Música de la fase ${i + 1}`, titulo: `The Ultimate 16 Bit Championship Mini Pack, Extended Arcade Version ${i + 1}`, autor: `Compositora Imaginaria ${i + 1} (adaptado por otra_persona_con_nombre_larguisimo_${i + 1})`, licencia: i % 2 ? 'CC-BY 4.0' : 'CC-BY-SA 3.0', licenciaUrl: `http://localhost:${PORT}/?licencia=${i + 1}`, url: `http://localhost:${PORT}/?fuente=${i + 1}`, cambios: 'Recorte, volumen, bucle y conversión de formato' }));
const creditos = () => Promise.all([['creditos', { viewport: { width: 960, height: 540 } }], ['creditos-movil', MOVIL]].map(([name, opts]) => guard(name, opts, async (g) => {
  const { p, on, shot, ev } = g, touch = !!opts.hasTouch, scene = (k) => ev((s) => window.bonus.game.scene.isActive(s), k), top = () => ev(() => document.querySelector('.creditos').scrollTop);
  const title = async () => { await on('intro'); await p.waitForFunction(() => window.bonus.game.scene.getScene('intro').stage === 3, null, { timeout: 12000 }); await p.waitForTimeout(300); };
  const tap = async (x, y) => { const q = await spot(ev, x, y); await (touch ? p.touchscreen.tap(...q) : p.mouse.click(...q)); };
  const volver = async () => { const b = p.locator('#g button', { hasText: 'VOLVER' }); await (touch ? b.tap() : b.click()); await title(); check(await ev(() => !document.querySelector('.creditos, #g button')), 'volver al título no deja HTML'); };
  await ev(() => window.bonus.game.scene.getScene('intro').scene.start('intro', { titulo: true })); await p.waitForTimeout(100); await title(); await shot('0-titulo');
  await tap(150, 490); await on('credits'); await p.waitForTimeout(300); await shot('1-reales'); await volver();
  if (!touch) for (const k of ['Escape', 'Enter']) { await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await on('credits'); await p.waitForTimeout(100); await p.keyboard.press(k); await title(); check(true, `${k} vuelve al título`); }
  for (const st of ['hd', 'px']) {
    await ev((l) => window.bonus.game.scene.getScene('intro').scene.start('credits', { lista: l }), CREDITOS); await on('credits'); await p.waitForTimeout(300); await shot(`2-${st}`);
    if (st === 'hd') {
      await p.waitForFunction(() => document.querySelector('.creditos').scrollTop > 20); check(true, 'la lista avanza sola');
      const [x, y] = await spot(ev, 300, 380), [, y2] = await spot(ev, 300, 200), a = await top();
      if (touch) { const cdp = await p.context().newCDPSession(p), send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts }); await send('touchStart', [{ x, y }]); for (let i = 1; i <= 10; i++) { await send('touchMove', [{ x, y: y + ((y2 - y) * i) / 10 }]); await p.waitForTimeout(16); } await send('touchEnd', []); }
      else { await p.mouse.move(x, y); await p.mouse.wheel(0, 200); }
      await p.waitForFunction((n) => document.querySelector('.creditos').scrollTop > n + 100, a); check(true, touch ? 'el dedo arrastra la lista' : 'la rueda mueve la lista');
      await p.waitForTimeout(1500); const b = await top(); await p.waitForTimeout(500); check((await top()) === b, 'tras un gesto deja de moverse sola');
      await ev(() => { document.querySelector('.creditos').scrollTop = 0; });
      // Baja con la flecha y apunta las filas que se han visto enteras.
      const seen = new Set(); for (let i = 0; i < 90; i++) { for (const n of await ev(() => { const l = document.querySelector('.creditos'), q = l.getBoundingClientRect(); return [...l.children].flatMap((f, n) => { const r = f.getBoundingClientRect(); return r.top >= q.top - 1 && r.bottom <= q.bottom + 1 ? [n] : []; }); })) seen.add(n); await p.keyboard.press('ArrowDown'); }
      check(seen.size === 26, 'se llega a las 25 entradas y a Phaser'); await shot('3-final');
      const bad = await ev((l) => [...document.querySelectorAll('.fila')].slice(0, 25).filter((f, i) => { const [s, c] = f.querySelectorAll('a'), e = l[i]; return s.href !== e.url || c.href !== e.licenciaUrl || [s, c].some((a) => a.target !== '_blank' || a.rel !== 'noopener') || ![e.titulo, e.autor, e.licencia, e.cambios].every((t) => f.textContent.includes(t)); }).length, CREDITOS); check(bad === 0, 'cada entrada lleva sus textos y sus enlaces');
      for (const [cls, url] of [['fuente', CREDITOS[24].url], ['licencia', CREDITOS[24].licenciaUrl]]) { const wait = p.context().waitForEvent('page'), a = p.locator(`.fila:nth-child(25) .${cls}`); await (touch ? a.tap() : a.click()); const q = await wait; await q.waitForURL(url); check(await q.evaluate(() => window.opener === null), `el enlace de ${cls} abre otra pestaña`); await q.close(); }
      check(await scene('credits'), 'abrir un enlace no sale de los créditos'); await volver();
      await ev(() => window.bonus.game.scene.getScene('intro').scene.start('select')); await on('select'); await p.keyboard.press('KeyV'); await p.waitForFunction(() => window.bonus.game.textures.exists('px_heroe') && window.bonus.game.scene.isActive('select')); await ev(() => window.bonus.game.scene.getScene('select').scene.start('intro', { titulo: true })); await title(); await shot('4-titulo-px');
    } else { await volver(); await tap(130, 438); await on('select'); check(true, 'JUGAR empieza la partida'); }
  }
})));
/** La tecla M, el menú y el altavoz comparten estado. El de 667x375 no tiene bandas negras a los lados. */
const sonido = () => Promise.all([['sonido', PC], ...[[844, 390], [667, 375]].map(([width, height]) => [`sonido-${width}`, { viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }])].map(([name, opts]) => guard(name, opts, async (g) => {
  const { p, on, shot, ev } = g, touch = !!opts.hasTouch, b = p.locator('#altavoz'), press = () => (touch ? b.tap() : b.click()), stage = () => ev(() => window.bonus.game.scene.getScene('intro').stage);
  const is = async (v, m) => { await p.waitForTimeout(80); check((await b.getAttribute('aria-pressed')) === String(v) && (await ev(() => localStorage.getItem('bonus-sonido'))) === (v ? 'si' : 'no'), m); };
  const title = async () => { await ev(() => window.bonus.game.scene.getScene('intro').scene.start('intro', { titulo: true })); await p.waitForTimeout(100); await p.waitForFunction(() => window.bonus.game.scene.getScene('intro').stage === 3, null, { timeout: 12000 }); await p.waitForTimeout(300); };
  const label = () => ev(() => window.bonus.game.scene.getScene('intro').items[3].text);
  await p.keyboard.press('KeyM'); await is(false, 'la M silencia'); await press(); await is(true, 'el altavoz devuelve el sonido'); check((await stage()) === 0, 'ni la M ni el altavoz pasan de la moneda');
  await title(); await p.keyboard.press('KeyA'); await is(true, 'las letras antiguas no hacen nada'); await p.keyboard.press('KeyM'); await is(false, 'la M silencia en el título'); check(/NO/.test(await label()), 'el menú se entera de la M');
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await is(true, 'la opción SONIDO lo cambia'); await press(); await is(false, 'el altavoz silencia'); check(/NO/.test(await label()) && (await stage()) === 3, 'el menú se entera del altavoz'); await shot('1-titulo');
  await p.reload(); await p.waitForFunction(() => window.bonus?.game.scene.isActive('intro')); await is(false, 'el silencio sigue al recargar'); await title(); check(/NO/.test(await label()), 'el menú lo recuerda');
  await toFight(g); await ev(() => window.quiet()); await p.waitForTimeout(200); await shot('2-combate');
  const hits = await ev(() => {
    const q = document.querySelector('#altavoz').getBoundingClientRect(), c = document.querySelector('canvas').getBoundingClientRect(), k = c.width / 960;
    // Notas y barras, reloj y barra del objetivo, en x, y, ancho y alto del juego.
    const hud = [[10, 0, 330, 165], [430, 0, 100, 64], [550, 0, 400, 64]].map(([x, y, w, h]) => new DOMRect(c.left + x * k, y * k + c.top, w * k, h * k)), pad = [...document.querySelectorAll('#pad .zone, #pad button')].map((e) => e.getBoundingClientRect()).filter((r) => r.width);
    return [...hud, ...pad].filter((r) => q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top).length + Number(q.left < 0 || q.bottom > innerHeight);
  }); check(hits === 0, 'el altavoz no tapa el marcador ni los mandos');
  await press(); await is(true, 'el altavoz funciona en combate'); check(await ev(() => document.activeElement.id !== 'altavoz' && window.bonus.game.scene.getScene('fight').mode === 'play'), 'el altavoz no se queda el foco'); await p.keyboard.press('Space'); await inFight(p, '(f) => f.h.y > 0'); await is(true, 'Espacio salta y no toca el sonido');
  await p.keyboard.down('ArrowDown'); await b.focus(); await p.keyboard.up('ArrowDown'); await inFight(p, '(f) => !f.pad.down("down")'); check(true, 'con el foco en el altavoz las teclas se sueltan'); await ev(() => document.activeElement.blur());
  await ev(() => window.dispatchEvent(new Event('blur'))); await p.waitForTimeout(150); await press(); await p.keyboard.press('KeyM'); await is(true, 'en pausa también se cambia'); check(await ev(() => window.bonus.game.scene.getScene('fight').mode === 'pause'), 'cambiar el sonido no quita la pausa');
  await p.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('privado'); } })); await p.reload(); await p.waitForFunction(() => window.bonus?.game.scene.isActive('intro')); await p.keyboard.press('KeyM'); check((await b.getAttribute('aria-pressed')) === 'false', 'sin localStorage la M funciona');
})));
/** Mando simulado de principio a fin, y lo que enseña el enlace al compartirse. */
const mando = () => guard('mando', PC, async (g) => {
  const { p, on, shot, ev } = g, hold = async (n, down) => { await ev(([n, down]) => { window.mando.buttons[n].pressed = down; }, [n, down]); await frames(p); }, tap = async (n) => { await hold(n, true); await hold(n, false); };
  const metas = await ev(() => Object.fromEntries([...document.querySelectorAll('meta[property^="og:"]')].map((m) => [m.getAttribute('property'), m.content])));
  const img = await ev(async (u) => { const i = new Image(); i.src = new URL(u).pathname; await i.decode(); return `${i.naturalWidth}x${i.naturalHeight}`; }, metas['og:image']); check(img === `${metas['og:image:width']}x${metas['og:image:height']}`, `la portada existe y mide lo que dice (${img})`);
  await ev(() => { window.mando = { id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', connected: true, axes: [0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) }; navigator.getGamepads = () => [window.mando, null]; window.dispatchEvent(new Event('gamepadconnected')); });
  await tap(0); await p.waitForTimeout(400); await tap(0); await p.waitForFunction(() => window.bonus.game.scene.getScene('intro').stage === 3, null, { timeout: 12000 }); await p.waitForTimeout(300);
  await tap(15); check(await ev(() => window.bonus.game.scene.getScene('intro').cur === 1), 'mando: la cruceta mueve el menú'); await tap(13); await tap(15); check(await ev(() => window.bonus.game.scene.getScene('intro').cur === 4), 'mando: se llega a GRÁFICOS'); await shot('0-titulo');
  const look = (st) => p.waitForFunction((st) => { const s = window.bonus.game.scene.getScene('intro'); return s.stage === 3 && s.cur === 4 && window.bonus.game.textures.exists(`${st}_heroe`) && s.items[4].text.includes(st === 'px' ? 'GRÁFICOS REMASTER DEL REMAKE' : 'GRÁFICOS RETRO'); }, st, { timeout: 12000 });
  await tap(0); await look('px'); await shot('0-titulo-original'); await tap(0); await look('hd'); check(true, 'el título cambia los gráficos y vuelve'); await tap(12); await tap(14); await tap(0); await on('select'); await p.waitForTimeout(300);
  const said = (scene, t) => ev(([k, t]) => { const all = (l) => l.flatMap((o) => (o.list ? all(o.list) : [o])); return all(window.bonus.game.scene.getScene(k).children.list).some((o) => o.type === 'Text' && o.text.includes(t)); }, [scene, t]), says = async (scene, t, m) => { await p.waitForTimeout(120); check(await said(scene, t), m); };
  const brand = async (id) => { await ev((id) => { window.mando.id = id; }, id); await tap(4); };
  await says('select', 'A: ELEGIR   Y: GRÁFICOS', 'mando: el selector nombra sus botones'); await shot('1-selector'); await tap(0); await on('porra'); await p.waitForTimeout(400); await says('porra', '↓ + Y luengoryuken   LB Ultra 1   RB Ultra 2', 'mando: la porra enseña el esquema'); await shot('1-porra');
  for (const [id, text] of [['DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', '☐ golpe   △ luenguken   ↓ + △ luengoryuken   L1 Ultra 1   R1 Ultra 2'], ['Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', 'Y golpe   X luenguken   ↓ + X luengoryuken   L Ultra 1   R Ultra 2']]) { await brand(id); await says('porra', text, `mando: rótulos de ${id.split(' (')[0]}`); await shot(`1-porra-${id.slice(0, 4)}`); }
  await p.keyboard.press('KeyM'); await p.keyboard.press('KeyM'); await says('porra', 'Q golpe', 'al tocar el teclado vuelven sus teclas'); await brand('Xbox 360 Controller (XInput STANDARD GAMEPAD)'); await says('porra', 'X golpe', 'y al volver al mando, sus botones');
  await tap(0); await p.waitForTimeout(200); await tap(0); await on('fight'); await inFight(p, '(f) => f.mode === "lesson"'); await p.waitForTimeout(700); await shot('2-tutorial'); await says('fight', 'SALTAR (VIEW)', 'mando: el entrenamiento dice cómo saltarlo'); await ev(() => { const f = window.bonus.game.scene.getScene('fight'); f.step = 6; f.mode = 'play'; f.lesson(); }); await says('fight', 'Mantén ↓ y pulsa Y', 'mando: el entrenamiento explica el gancho'); await shot('2-tutorial-gancho'); await tap(8); await p.waitForFunction(() => !window.bonus.G.tutorial); await g.playing(); await ev(() => window.quiet());
  await ev(() => { window.mando.axes = [1, 0]; }); await inFight(p, '(f) => f.h.x > 260'); await ev(() => { window.mando.axes = [0, 0]; }); check(true, 'mando: la palanca mueve');
  /** Mira desde antes de pulsar. Con la máquina cargada, un salto o un orbe acaban antes de soltar el botón. */
  const seen = (n, fn) => Promise.all([inFight(p, fn), tap(n)]);
  await seen(0, '(f) => f.h.y > 20'); await inFight(p, '(f) => f.h.y === 0'); check(true, 'mando: A salta'); await seen(3, '(f) => f.c.orbs.length > 0'); check(true, 'mando: Y lanza el orbe');
  await ev(() => { window.mando.axes = [0, 1]; }); await inFight(p, '(f) => f.h.low'); await ev(() => { window.mando.axes = [0, 0]; }); check(true, 'mando: abajo agacha'); await p.waitForTimeout(500); await seen(1, '(f) => f.h.y > 20 && f.c.rise >= 0'); await inFight(p, '(f) => f.h.y === 0 && f.c.free'); check(true, 'mando: B saca el gancho');
  // Apunta cada golpe y cada especial, y si salió con gesto.
  await ev(() => { const f = window.bonus.game.scene.getScene('fight'); window.done = []; for (const k of ['orb', 'shoryu', 'punch']) { const old = f[k]; f[k] = function (m) { const r = old.call(this, m); if (r !== false) window.done.push(k === 'punch' ? k : `${k}:${m}`); return r; }; } });
  /** Hace un gesto con la palanca, pulsa el botón y devuelve lo que sale. */
  const move = async (axes, n) => { await p.waitForTimeout(700); await inFight(p, '(f) => f.h.y === 0 && f.c.free && f.c.lag <= 0'); await ev(() => { window.done = []; const f = window.bonus.game.scene.getScene('fight'); f.c.specialCd = f.c.shoryuCd = f.c.punchCd = 0; f.h.facing = 1; f.motion.clear(); }); for (const a of axes) { await ev((a) => { window.mando.axes = a; }, a); await p.waitForTimeout(60); } await tap(n); await p.waitForTimeout(200); await ev(() => { window.mando.axes = [0, 0]; }); await p.waitForTimeout(50); return ev(() => window.done.join()); };
  const D = [0, 1], X = [0.7, 0.7], F = [1, 0];
  for (const [axes, n, want, m] of [[[D], 3, 'shoryu:false', '↓ + Y saca el gancho'], [[D, X, F], 3, 'orb:true', 'el giro con Y saca el orbe con gesto'], [[F, D, X], 3, 'shoryu:true', '→ ↓ ↘ con Y saca el gancho con gesto'], [[D, X, F], 2, 'punch', 'X solo pega, también tras un giro']]) { const got = await move(axes, n); check(got === want, `mando: ${m} (${got})`); }
  // Los tiempos se cuentan dentro del navegador, para que → llegue siempre dentro de la espera de Y.
  await p.waitForTimeout(700); await inFight(p, '(f) => f.h.y === 0 && f.c.free && f.c.lag <= 0');
  await ev(async () => { window.done = []; const f = window.bonus.game.scene.getScene('fight'), m = window.mando, wait = (ms) => new Promise((r) => setTimeout(r, ms)); f.c.specialCd = f.c.shoryuCd = 0; f.h.facing = 1; f.motion.clear(); m.axes = [0, 1]; await wait(60); m.axes = [0.7, 0.7]; await wait(50); m.buttons[3].pressed = true; await wait(35); m.axes = [1, 0]; await wait(200); m.buttons[3].pressed = false; m.axes = [0, 0]; });
  const early = await ev(() => window.done.join()); check(early === 'orb:true', `mando: Y un instante antes de acabar el giro también saca el orbe (${early})`);
  await hold(15, true); await ev(() => { window.mando.axes = [1, 0]; }); await frames(p); await ev(() => { window.mando.axes = [0, 0]; }); await frames(p); check(await ev(() => window.bonus.game.scene.getScene('fight').pad.keys.has('right')), 'mando: soltar la palanca no suelta la cruceta'); await hold(15, false); check(await ev(() => !window.bonus.game.scene.getScene('fight').pad.keys.size), 'mando: al soltar todo no queda nada pulsado');
  await ev(() => { window.bonus.G.run.power = 100; }); await shot('3-combate'); await seen(4, '(f) => f.mode === "freeze"'); check(true, 'mando: LB llama al ULTRA 1'); await g.playing(); await ev(() => { window.bonus.G.run.power = 200; }); await tap(5); await on('summon'); check(true, 'mando: RB llama al ULTRA 2');
});
/** Con un mando en un móvil sobran los botones de la pantalla, y vuelven al tocarla. */
const mandoMovil = () => guard('mando-movil', MOVIL, async (g) => {
  const { p, ev, shot } = g, shown = () => ev(() => document.querySelector('#pad').style.display !== 'none'), press = async () => { for (const down of [true, false]) { await ev((d) => { window.mando.buttons[2].pressed = d; }, down); await frames(p); } };
  await toFight(g); await ev(() => window.quiet()); check(await shown(), 'mando-movil: se empieza con los botones táctiles');
  await ev(() => { window.mando = { id: 'Wireless Controller', connected: true, axes: [0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) }; navigator.getGamepads = () => [window.mando]; window.dispatchEvent(new Event('gamepadconnected')); });
  await press(); check(!(await shown()), 'mando-movil: con el mando se ocultan'); check(await ev(() => window.bonus.game.scene.getScene('fight').hud.keys[0].list[2].text === 'L1'), 'mando-movil: el marcador enseña L1'); await shot('0-mando');
  await p.touchscreen.tap(...(await spot(ev, 480, 300))); await frames(p); check(await shown(), 'mando-movil: al tocar la pantalla vuelven');
  await press(); check(!(await shown()), 'mando-movil: y se ocultan otra vez'); await ev(() => { window.mando.connected = false; }); await frames(p); check(await shown(), 'mando-movil: al desconectar el mando vuelven');
});
/** La porra va por pasos, con teclado, ratón y dedo. */
const porra = () => Promise.all([['porra', PC], ['porra-movil', MOVIL]].map(([name, opts]) => guard(name, opts, async (g) => {
  const { p, on, shot, ev } = g, touch = !!opts.hasTouch, X = [200, 480, 760], GOTY = 152, DIF = 334;
  // Lee la pantalla: brillo de cada opción por fila, cuál está en verde y el texto del botón rojo.
  const see = () => ev(() => { const l = window.bonus.game.scene.getScene('porra').children.list, row = (y) => l.filter((o) => o.type === 'Rectangle' && y.includes(o.y)), info = (y) => ({ sel: row(y).findIndex((o) => o.fillColor === 0x107c10), a: row(y).map((o) => o.alpha) }), next = l.find((o) => o.type === 'Text' && o.y === 440).text; return { goty: info([152, 226]), dif: info([334]), next, keys: l.some((o) => /Ultra 2/.test(o.text)) }; });
  const is = async (step, goty, dif, m) => { await p.waitForTimeout(80); const s = await see(), [on, off] = step ? [s.dif, s.goty] : [s.goty, s.dif]; check(s.goty.sel === goty && s.dif.sel === dif && on.a.every((a) => a === 1) && off.a.every((a, i) => (i === off.sel ? a > 0.6 && a < 1 : a < 0.4)) && s.next === (step ? 'A LA ABELLA' : 'ELEGIR DIFICULTAD'), m); };
  const key = (k) => p.keyboard.press(k), hit = async (x, y) => { const q = await spot(ev, x, y); await (touch ? p.touchscreen.tap(...q) : p.mouse.click(...q)); };
  const enter = async () => { await jump(g, 'porra'); await on('porra'); await p.waitForTimeout(250); }, fight = async (goty, dif, m) => { await on('fight'); check(await ev(([a, b]) => { const r = window.bonus.G.run; return r.bet === r.candidates[a] && r.difficulty.id === b; }, [goty, dif]), m); };
  await enter(); await is(0, 0, 1, 'empieza por el GOTY'); check((await see()).keys === !touch, touch ? 'en táctil no salen las teclas' : 'salen las teclas'); await shot('1-goty');
  await hit(X[2], GOTY); await is(0, 2, 1, 'tocar una opción la elige'); await hit(X[0], DIF); await is(1, 2, 1, 'tocar la otra fila solo pasa a ella'); await hit(X[0], DIF); await is(1, 2, 0, 'la dificultad se elige en su paso'); await shot('2-dificultad');
  await hit(X[1], GOTY); await is(0, 2, 0, 'tocar el GOTY vuelve sin cambiarlo'); await hit(480, 440); await is(1, 2, 0, 'el botón rojo pasa a la dificultad'); await hit(480, 440); await fight(2, 'pipero', 'el botón rojo empieza con lo elegido');
  if (touch) return;
  await ev(() => window.bonus.game.scene.getScene('fight').scene.start('porra')); await on('porra'); await p.waitForTimeout(250);
  await key('ArrowDown'); await key('ArrowUp'); await key('Escape'); await is(0, 0, 0, '↑, ↓ y Esc no hacen nada en el primer paso'); await key('ArrowRight'); await is(0, 1, 0, '→ mueve el GOTY'); await key('ArrowLeft'); await key('ArrowLeft'); await is(0, 5, 0, '← da la vuelta'); await key('ArrowUp'); await is(0, 2, 0, '↑ cambia de fila en el GOTY'); await key('ArrowDown'); await is(0, 5, 0, '↓ vuelve a la fila de abajo');
  // `down` repetido sin soltar llega con `repeat`, como una tecla mantenida.
  await p.keyboard.down('Enter'); for (let i = 0; i < 5; i++) { await p.waitForTimeout(40); await p.keyboard.down('Enter'); } await is(1, 5, 0, 'mantener Enter solo avanza un paso'); await p.keyboard.up('Enter');
  await p.keyboard.down('ArrowRight'); for (let i = 0; i < 5; i++) await p.keyboard.down('ArrowRight'); await p.keyboard.up('ArrowRight'); await is(1, 5, 1, 'mantener la flecha mueve una vez');
  await key('ArrowDown'); await is(1, 5, 1, '↓ no hace nada en la dificultad'); await key('ArrowUp'); await is(0, 5, 1, '↑ vuelve al GOTY'); await key('Enter'); await key('Escape'); await is(0, 5, 1, 'Esc vuelve al GOTY'); await key('Enter'); await key('ArrowRight'); await is(1, 5, 2, '→ mueve la dificultad'); await key('Enter'); await fight(5, 'dios', 'Enter empieza con lo elegido');
})));
const tutorial = () => guard('tutorial', PC, async (g) => {
  const { p, on, shot } = g, still = () => p.evaluate(() => { const f = window.bonus.game.scene.getScene('fight'); return JSON.stringify([f.h.x, f.c.foes.map((k) => k.x), f.c.shots.map((k) => k.x)]); });
  // Cada paso espera parado en su tarjeta hasta que se pulsa.
  const step = async (n) => { await inFight(p, '(f, n) => f.step === n && f.mode === "lesson"', n); await p.waitForTimeout(700); await shot(`tarjeta-${n}`); if (n < 8) { await p.keyboard.press('Space'); await inFight(p, '(f) => f.mode === "play"'); } };
  await jump(g, 'fight', true); await on('fight'); await inFight(p, '(f) => f.mode === "lesson"'); await p.keyboard.press('ArrowUp'); await p.waitForTimeout(150); check(await p.evaluate(() => window.bonus.game.scene.getScene('fight').mode === 'lesson'), 'una pulsación muy temprana no cierra la tarjeta'); const at = await still(); await p.waitForTimeout(500); check(at === await still(), 'el combate espera a que se lea la tarjeta'); await step(0);
  await walk(p, 'ArrowRight', 648); await step(1); await p.keyboard.down('KeyQ'); await inFight(p, '(f) => f.passing'); await p.keyboard.up('KeyQ'); await step(2); await shot('1-sellos'); await p.keyboard.press('KeyW'); await step(3);
  await inFight(p, '(f) => f.c.foes.some((k) => Math.abs(k.x - f.h.x) < 95)'); await shot('2-pipero'); await p.keyboard.down('ArrowLeft'); await frames(p); await p.keyboard.up('ArrowLeft');
  for (let i = 0; i < 12 && !(await p.evaluate(() => window.bonus.game.scene.getScene('fight').passing)); i++) { const side = await p.evaluate(() => { const { c, h } = window.bonus.game.scene.getScene('fight'), d = (c.foes[0]?.x ?? h.x) - h.x; return d * h.facing < 0 ? (d < 0 ? 'ArrowLeft' : 'ArrowRight') : ''; }); if (side) await p.keyboard.press(side, { delay: 40 }); await p.keyboard.press('KeyQ'); await p.waitForTimeout(150); } await step(4);
  await p.keyboard.down('ArrowDown'); await p.evaluate(() => { window.bonus.game.scene.getScene('fight').c.stats.hurt = 0; }); await inFight(p, '(f) => f.c.shots.some((s) => s.x > f.h.x - 130)'); await shot('3-grito'); await inFight(p, '(f) => f.passing'); await p.keyboard.up('ArrowDown'); await step(5); await p.keyboard.press('ArrowLeft', { delay: 40 }); await p.keyboard.down('ArrowDown'); check(await p.evaluate(() => window.bonus.game.scene.getScene('fight').c.stats.hurt === 0), 'agachado el grito pasa por encima');
  await inFight(p, '(f) => f.c.shots.some((s) => s.x > f.h.x - 130)'); await shot('3b-maletin');
  await p.keyboard.down('KeyQ'); await inFight(p, '(f) => f.passing'); await p.keyboard.up('KeyQ'); await p.keyboard.up('ArrowDown'); await step(6); await walk(p, 'ArrowRight', 648); await p.keyboard.press('ArrowRight', { delay: 40 }); await p.waitForTimeout(400); await shot('3c-ryuken'); await p.keyboard.press('KeyE'); await step(7); await p.waitForTimeout(200); await p.keyboard.press('Digit1'); await p.waitForTimeout(900); await shot('4-phil'); await step(8); await shot('5-final'); await p.waitForTimeout(100); await p.keyboard.press('KeyQ');
  await p.waitForFunction(() => !window.bonus.G.tutorial); check(true, 'el entrenamiento se completa siguiendo las instrucciones');
  await p.evaluate(() => window.bonus.game.scene.getScene('fight').scene.start('intro', { titulo: true })); const title = () => p.waitForFunction(() => window.bonus.game.scene.isActive('intro') && window.bonus.game.scene.getScene('intro').stage === 3, null, { timeout: 12000 }); await p.waitForTimeout(200); await title(); await p.keyboard.press('ArrowRight'); await shot('6-titulo'); await p.keyboard.press('Enter');
  await on('fight'); await inFight(p, '(f) => f.mode === "lesson"'); check(true, 'el entrenamiento se repite desde el título'); await p.keyboard.press('Escape'); await p.waitForTimeout(300); await title(); check(await p.evaluate(() => !window.bonus.G.tutorial), 'al saltarlo vuelve al título');
});
const combate = () => guard('pc', PC, async (g) => {
  const { p, shot, ev, playing } = g, st = () => state(ev)(), anim = async (n) => { await p.waitForFunction((k) => window.seen.includes(k), n, { timeout: 12000 }); await ev((k) => window.seen.splice(0, window.seen.indexOf(k) + 1), n); };
  await jump(g, 'fight'); await g.on('fight'); await p.waitForTimeout(500); await shot('1-intro');
  // Apunta cada animación nueva. Las capturas tardan más que algunas de ellas.
  await ev(() => { const f = window.bonus.game.scene.getScene('fight'); let last = ''; window.seen = []; f.events.on('postupdate', () => { const n = f.hero.anims.getName().slice(3); if (n !== last) window.seen.push((last = n)); }); }); await playing(); await anim('reposo'); check(await ev(() => window.bonus.game.scene.getScene('fight').hero.anims.isPlaying), 'quieto respira');
  await p.keyboard.press('ArrowUp'); await anim('subir'); await shot('2-salto'); await anim('caer'); await anim('reposo'); check(true, 'el salto sube, cae y vuelve al reposo');
  // Sin enemigos automáticos para que cada comprobación sea estable.
  await ev(() => { window.quiet(); });
  await walk(p, 'ArrowRight', 645); await p.keyboard.down('KeyQ'); for (const m of ['jab', 'cross', 'hook']) { await anim(m); await shot(`3-${m}`); } check(true, 'la cadena encadena tres golpes animados');
  await inFight(p, '(f) => f.c.marks === 6'); await shot('3b-ultragoty'); await inFight(p, '(f) => f.c.extra >= 2'); await p.keyboard.up('KeyQ'); await p.waitForTimeout(150); await shot('3c-cadena'); check(await ev(() => window.bonus.game.scene.getScene('fight').hud.stamp.text === `ULTRAGOTY x${window.bonus.game.scene.getScene('fight').c.extra}`), 'la cadena sigue tras el ULTRAGOTY'); let a = await st(); await p.keyboard.press('KeyW'); await inFight(p, '(f, hp) => f.c.hp < hp', a.hp); await shot('4-orbe'); let b = await st(); check(a.hp - b.hp >= 70 && b.marks === 0, 'el orbe revienta el ULTRAGOTY');
  await p.waitForTimeout(700); await p.keyboard.press('ArrowUp'); await p.waitForTimeout(150); await p.keyboard.press('KeyQ'); await anim('slap'); await shot('5-bofeton'); check(true, 'en el aire sale el bofetón'); await p.waitForTimeout(800);
  await walk(p, 'ArrowLeft', 420); await p.keyboard.down('ArrowRight'); await frames(p); await p.keyboard.up('ArrowRight'); a = await st(); await ev(() => { const f = window.bonus.game.scene.getScene('fight'); f.c.foes = []; f.c.stun = 0; f.c.addFoe(f.h.x + 80); });
  await p.waitForTimeout(80); await inFight(p, '(f) => f.c.canPunch'); await p.keyboard.press('KeyQ'); await inFight(p, '(f) => f.c.foes.some((k) => k.state === "flung")'); await shot('6-volando'); await inFight(p, '(f) => !f.c.foes.length'); b = await st(); check(b.hp < a.hp, 'el pipero se estampa y hace daño');
  await ev(() => { const { c, h } = window.bonus.game.scene.getScene('fight'); c.foes = []; c.stun = 0; c.addFoe(h.x + 90, 'periodista'); }); await inFight(p, '(f) => f.c.canPunch && f.hold <= 0'); await p.keyboard.press('KeyQ'); await inFight(p, '(f) => f.c.foes.some((k) => k.state === "block")'); await shot('6b-bloqueo'); check(true, 'el periodista se tapa');
  await ev(() => { window.bonus.game.scene.getScene('fight').c.addFoe(100, 'revendedor'); }); await p.waitForTimeout(150); await shot('6c-revendedor'); await p.waitForTimeout(700);
  await ev(() => { const f = window.bonus.game.scene.getScene('fight'); window.seen.length = 0; f.c.foes = []; f.c.safe = f.c.stun = 0; f.c.marks = 3; f.c.addShot().x = f.h.x - 90; }); await anim('dolor'); check((await st()).marks === 0, 'un maletín en la cara quita los sellos'); await shot('7-dolor'); await p.waitForTimeout(700);
  await p.keyboard.down('KeyQ'); await p.waitForTimeout(200); await ev(() => window.dispatchEvent(new Event('blur'))); await p.waitForTimeout(200);
  a = await st(); await p.waitForTimeout(400); b = await st(); check(a.mode === 'pause' && a.time === b.time, 'perder el foco pausa el reloj'); await p.keyboard.up('KeyQ'); await p.keyboard.press('Enter'); await playing();
  await ev(() => { window.bonus.G.run.power = 100; }); await p.waitForTimeout(100); a = await st(); await p.keyboard.press('Digit1'); await p.waitForTimeout(800); await shot('8-phil'); await playing(); b = await st(); check(b.hp < a.hp, 'Tito Phil hace daño');
});
const agachado = () => guard('agachado', PC, async (g) => {
  const { p, shot, ev } = g, st = () => state(ev)(), hurt = () => ev(() => window.bonus.game.scene.getScene('fight').c.stats.hurt); await toFight(g); await ev(() => window.quiet());
  await walk(p, 'ArrowRight', 420); await p.keyboard.down('ArrowDown'); await inFight(p, '(f) => f.h.low'); await p.keyboard.down('ArrowLeft'); await p.waitForTimeout(150); await p.keyboard.up('ArrowLeft'); const s = await st();
  await shot('1-agachado'); check(await ev(() => window.bonus.game.scene.getScene('fight').h.facing === -1) && Math.abs(s.x - 420) < 25, 'agachado se gira sin andar');
  await ev(() => { const { c, h } = window.bonus.game.scene.getScene('fight'); window.strikeAt(100, 0); c.addShot().x = h.x - 230; }); await inFight(p, '(f) => f.c.shots.some((s) => s.mine)'); await shot('2-golpe-bajo'); await inFight(p, '(f) => !f.c.shots.length'); check((await st()).hp < s.hp && !(await hurt()), 'la patada baja devuelve el maletín');
  await ev(() => { window.bonus.game.scene.getScene('fight').c.addFoe(60, 'ofendido'); }); await inFight(p, '(f) => f.c.shots.some((s) => s.x > f.h.x - 75)'); await shot('3-pasa-por-encima'); await inFight(p, '(f) => !f.c.shots.length'); check(!(await hurt()), 'el grito pasa por encima');
  await ev(() => { const { c } = window.bonus.game.scene.getScene('fight'); c.foes = []; c.addFoe(60, 'pipera'); }); await inFight(p, '(f) => f.c.shots.some((s) => s.x > f.h.x - 110)'); await shot('4-mando-bajo'); await inFight(p, '(f) => f.c.stats.hurt === 1'); check(true, 'el mando sí da agachado'); await p.keyboard.up('ArrowDown');
});
/** Empieza una partida nueva en la fase pedida. También vale la secreta. */
const stage = async (g, id) => {
  await g.ev((id) => { const { G, GALA, game } = window.bonus, r = new G.run.constructor(1, G.difficulty), stages = id === 'gala' ? [...r.stages, GALA] : r.stages; Object.assign(r, { stages, stageIndex: stages.findIndex((s) => s.id === id), bet: r.candidates[0] }); G.run = r; G.tutorial = false; game.scene.getScenes(true)[0].scene.start('fight'); }, id);
  await g.p.waitForFunction((id) => { const f = window.bonus.game.scene.getScene('fight'); return window.bonus.game.scene.isActive('fight') && f.c?.run === window.bonus.G.run && f.c.run.stage.id === id; }, id); await g.p.waitForTimeout(500);
};
/** La patada contra cada obstáculo del suelo, con las cajas dibujadas. Se pulsa cuando el borde del obstáculo asoma por delante del pie. */
const cajas = () => guard('cajas', PC, async (g) => {
  const { p, shot, ev } = g;
  for (const [id, art] of [['prensa', 'maletin'], ['consola', 'fps'], ['remake', 'av_remaster'], ['gala', 'av_anuncio']]) {
    await stage(g, id); await g.playing(); await ev(() => window.quiet()); await p.keyboard.press('Digit8');
    await walk(p, 'ArrowRight', 420); await p.keyboard.down('ArrowDown'); await inFight(p, '(f) => f.h.low'); await p.keyboard.down('ArrowLeft'); await frames(p); await p.keyboard.up('ArrowLeft');
    await ev(() => { const f = window.bonus.game.scene.getScene('fight'); f.c.addShot().x = f.h.x - 300; window.strikeAt(205, 1.5); });
    await inFight(p, '(f) => f.c.shots.some((s) => s.mine)'); await shot(art); check(await ev(() => window.bonus.game.scene.getScene('fight').c.stats.hurt === 0), `la patada devuelve ${art} al tocarlo`); await p.keyboard.up('ArrowDown'); await inFight(p, '(f) => !f.c.shots.length');
  }
});
/** La fase del PC, primero reventada y después con el tiempo agotado. */
const bonus = () => guard('bonus', PC, async (g) => {
  const { p, on, shot, ev } = g, keys = () => ev(() => window.bonus.game.scene.getScene('fight').hud.keys.map((k) => k.alpha > 0.35).join());
  const quote = async (t) => { await on('victory'); await p.waitForFunction((t) => window.bonus.game.scene.getScene('victory').children.list.some((o) => o.text === t), t, { timeout: 12000 }); check(true, `la pantalla del bonus dice «${t}»`); };
  await stage(g, 'bonus'); await shot('1-intro'); await g.playing(); check((await keys()) === 'false,false', 'sin cargas no sale ninguna tecla');
  await ev(() => { window.bonus.G.run.power = 130; }); await p.waitForTimeout(300); check((await keys()) === 'true,false', 'con una carga sale la tecla 1'); await shot('2-una'); await ev(() => { window.bonus.G.run.power = 200; }); await p.waitForTimeout(300); check((await keys()) === 'true,true', 'con dos cargas salen la 1 y la 2');
  await walk(p, 'ArrowRight', 645); await p.keyboard.down('KeyQ'); await inFight(p, '(f) => f.c.marks >= 4'); await shot('3-golpes'); await ev(() => { const { c } = window.bonus.game.scene.getScene('fight'); c.hp = Math.min(c.hp, c.segHp * 2 + 10); }); await inFight(p, '(f) => f.c.segmentsLeft < 3'); await p.keyboard.up('KeyQ');
  check(await ev(() => { const { c } = window.bonus.game.scene.getScene('fight'); return !c.foes.length && !c.shots.length && !c.pickups.length && c.run.power === 200; }), 'nadie estorba y la barra no pasa del tope'); await shot('4-roto');
  await p.keyboard.press('Digit1'); await inFight(p, '(f) => f.mode === "freeze"'); await g.playing(); check(await ev(() => window.bonus.G.run.power < 200), 'Phil se puede gastar aquí');
  await ev(() => { window.bonus.game.scene.getScene('fight').c.hp = 1; }); await p.keyboard.down('KeyQ'); await inFight(p, '(f) => f.mode === "end"'); await p.keyboard.up('KeyQ'); await p.waitForTimeout(600); await shot('5-reventado'); await quote('AHORA CORRE IGUAL.'); await shot('6-frase'); await p.keyboard.press('Enter'); await steps(p); await p.waitForTimeout(300); await shot('6b-perfect');
  check(await ev(() => window.bonus.G.run.bonus.perfect && !window.bonus.G.run.phases.length), 'reventarlo da el perfect y no cuenta como fase'); await p.keyboard.press('Enter'); await p.waitForFunction(() => window.bonus.game.scene.getScene('fight').c.run.stage.id === 'remake' && window.bonus.game.scene.isActive('fight')); check(true, 'del bonus se pasa a la presentación');
  await stage(g, 'bonus'); await g.playing(); await ev(() => { const { c } = window.bonus.game.scene.getScene('fight'); c.hp = 300; c.time = 0.05; }); await inFight(p, '(f) => f.mode === "end"'); await p.waitForTimeout(600); await shot('7-tiempo'); await quote('SIGUE A 0.5 FPS. NI SE HA NOTADO.'); await shot('8-frase'); await p.keyboard.press('Enter'); await steps(p); await p.waitForTimeout(300); await shot('8b-a-medias');
  check(await ev(() => !window.bonus.G.run.over && !window.bonus.G.run.bonus.perfect), 'agotar el tiempo no acaba la partida'); await p.keyboard.press('Enter'); await on('fight'); check(await ev(() => window.bonus.G.run.stage.id === 'remake'), 'después del bonus sigue la fase 3');
});
/** El combate con la pantalla a distintos hercios. El juego avanza a mano para que el resultado no dependa de la máquina. */
const ritmo = () => guard('ritmo', PC, async (g) => {
  const { p, ev } = g, out = [];
  for (const hz of [30, 60, 144]) {
    await stage(g, 'bonus'); await g.playing(); await walk(p, 'ArrowRight', 645);
    await ev((hz) => { const { loop } = window.bonus.game; loop.sleep(); let t = loop.time; window.turn = () => window.bonus.game.step((t += 1000 / hz), 1000 / hz); for (let n = 0; n < hz; n++) window.turn(); }, hz);
    await p.keyboard.press('KeyW'); await p.keyboard.down('ArrowLeft');
    const walked = await ev(() => { const f = window.bonus.game.scene.getScene('fight'), { tick } = f, xs = []; let edges = 0; f.tick = (dt) => { if (f.pad.hit('special')) edges++; return tick.call(f, dt); }; for (let n = 0; n < 60; n++) { window.turn(); if (f.hold <= 0) xs.push(f.hero.x); } delete f.tick; const d = xs.slice(30).map((x, i) => xs[i + 29] - x); return { edges, jitter: Math.max(...d) - Math.min(...d) }; });
    check(walked.edges === 1, `a ${hz} Hz una pulsación cuenta una vez`); check(walked.jitter < 0.2, `a ${hz} Hz el héroe anda sin tirones`);
    await p.keyboard.up('ArrowLeft'); await p.keyboard.down('ArrowRight'); await ev(() => { const f = window.bonus.game.scene.getScene('fight'); while (f.h.x < 645) window.turn(); }); await p.keyboard.up('ArrowRight'); await p.keyboard.down('KeyQ');
    out.push(await ev(() => {
      const { game, G } = window.bonus, f = game.scene.getScene('fight'), { c } = f; Object.assign(c, { time: 20, hp: 300, lowest: 300, marks: 0, combo: 0, punchCd: 0, chain: 0 }); f.hold = 0; f.clock.reset(); G.run.score = 0;
      while (!c.done) window.turn();
      game.loop.wake(); return { hp: c.hp, points: G.run.score };
    })); await p.keyboard.up('KeyQ');
  }
  check(out.every((o) => o.hp === out[0].hp && o.points === out[0].points), `el golpe mantenido rinde igual a 30, 60 y 144 Hz ${JSON.stringify(out)}`);
});
/** Los anuncios de la presentación, bajos y altos, y la secuela del remaster. */
const remake = () => guard('remake', PC, async (g) => {
  const { p, on, shot, ev } = g, hurt = () => ev(() => window.bonus.game.scene.getScene('fight').c.stats.hurt); await stage(g, 'remake'); await shot('1-intro'); await g.playing(); await ev(() => window.quiet());
  await walk(p, 'ArrowRight', 420); await p.keyboard.down('ArrowLeft'); await frames(p); await p.keyboard.up('ArrowLeft'); await p.keyboard.down('ArrowDown');
  await ev(() => window.bonus.game.scene.getScene('fight').c.aimShot('av_10')); await p.waitForTimeout(350); await shot('2-aviso-alto'); await inFight(p, '(f) => f.c.shots.some((s) => Math.abs(s.x - f.h.x) < 25)'); await shot('3-alto'); await inFight(p, '(f) => !f.c.shots.length'); check((await hurt()) === 0, 'agachado el +10 € pasa por encima');
  await ev(() => { window.bonus.game.scene.getScene('fight').c.aimShot('av_remaster'); window.strikeAt(205, 1); }); await p.waitForTimeout(350); await shot('4-aviso-bajo'); await inFight(p, '(f) => f.c.shots.some((s) => s.mine)'); await shot('5-devuelto');
  await inFight(p, '(f) => f.c.shots.some((s) => s.art === "av_remake" && s.x > 80)'); await shot('6-secuela'); await ev(() => window.strikeAt(125, 0.5)); await p.keyboard.up('ArrowDown'); await inFight(p, '(f) => f.c.shots.some((s) => s.mine)'); check((await hurt()) === 0, 'el REMASTER vuelve como REMAKE y se devuelve de pie');
  await inFight(p, '(f) => !f.c.shots.length'); await p.waitForTimeout(2200); check(await ev(() => !window.bonus.game.scene.getScene('fight').c.shots.length), 'el REMAKE no tiene más secuelas');
  await ev(() => { const { c } = window.bonus.game.scene.getScene('fight'); c.hp = c.segHp - 60; c.aimShot('av_remaster'); }); await inFight(p, '(f) => f.c.stun > 0'); await p.waitForTimeout(250); await shot('7-hype'); check(await ev(() => { const { c } = window.bonus.game.scene.getScene('fight'); return c.hp === c.segHp - 25; }), 'comerse un anuncio sube el hype');
  await ev(() => { const { c } = window.bonus.game.scene.getScene('fight'); c.time = 0.05; }); await on('victory'); await p.waitForTimeout(700); await shot('8-derrota'); check(await ev(() => window.bonus.G.run.over), 'la presentación sí se puede perder');
  await stage(g, 'remake'); await g.playing(); await ev(() => { window.quiet(); window.bonus.game.scene.getScene('fight').c.hp = 1; }); await walk(p, 'ArrowRight', 645); await p.keyboard.down('KeyQ'); await on('victory'); await p.keyboard.up('KeyQ'); await p.waitForTimeout(700); await shot('9-victoria');
});
/** Llega a la fase secreta por el camino real. Gana la última fase con la nota que se le pida y sigue. */
const secreta = () => guard('secreta', PC, async (g) => {
  const { p, on, shot, ev } = g, fight = (fn) => ev(`(${fn})(window.bonus.game.scene.getScene('fight'))`), run = (fn) => ev(`(${fn})(window.bonus.G.run)`);
  const win = async (grade) => {
    await stage(g, 'remake'); await ev((grade) => { const r = window.bonus.G.run; r.bet = r.candidates.find((k) => k !== r.winner); r.score = 2000; for (const stage of ['prensa', 'consola']) r.phases.push({ stage, won: true, grade, points: 1000, stats: {}, grades: {} }); }, grade); await g.playing();
    await ev((n) => { const { stats } = window.bonus.game.scene.getScene('fight').c; if (n) Object.assign(stats, { maxCombo: 40, dealt: 600 }); }, grade); await ev(() => { window.quiet(); Object.assign(window.bonus.game.scene.getScene('fight').c, { hp: 1, run: Object.assign(window.bonus.G.run, { power: 150 }) }); }); await walk(p, 'ArrowRight', 645); await p.keyboard.down('KeyQ'); await on('victory'); await p.keyboard.up('KeyQ'); await p.waitForTimeout(1000); await p.keyboard.press('Enter'); await steps(p); await p.waitForTimeout(200); await p.keyboard.press('Enter');
  };
  const gala = async () => { await on('rival'); await p.waitForTimeout(1500); await shot('rival'); await inFight(p, "(f) => f.c?.run.stage.id === 'gala' && f.mode === 'intro'"); };
  const end = async () => { await on('victory'); await steps(p); await p.waitForTimeout(500); };
  const last = async (name) => { await p.keyboard.press('Enter'); await on('result'); await p.waitForTimeout(700); await p.keyboard.press('Enter'); await hasLabel(p, 'GUARDAR IMAGEN'); await p.waitForTimeout(400); await shot(`${name}-final`); check((await card(g, `secreta-${name}`)) === '1200x630', `${name}: la tarjeta se guarda`); };
  await win(0); await on('result'); check(await run('(r) => !r.gala && r.stages.length === 4'), 'con mala nota la partida acaba como siempre');
  await win(6); await gala(); const before = await run('(r) => ({ score: r.score, grade: r.grade })'); check(true, 'con buena nota aparece un nuevo rival');
  await p.waitForTimeout(500); await shot('1-intro'); check(await run('(r) => r.power === 0'), 'la barra llega vacía a la gala'); await g.playing(); await fight('(f) => { window.quiet(); }'); await walk(p, 'ArrowRight', 500);
  await fight('(f) => { f.c.nextShot = 0; }'); await inFight(p, "(f) => f.c.act?.kind === 'premiere'"); await p.waitForTimeout(250); await shot('2-premiere'); await fight('(f) => { f.c.nextShot = 999; }');
  await inFight(p, '(f) => f.c.shots.length > 1 || f.c.shots.some((s) => s.x > 300)'); await shot('3-anuncios'); await inFight(p, '(f) => !f.c.shots.length && !f.c.queue.length && f.c.aiming <= 0 && f.c.stun <= 0');
  await p.keyboard.down('ArrowLeft'); await frames(p); await p.keyboard.up('ArrowLeft'); await p.keyboard.down('ArrowDown'); await fight("(f) => { f.c.aimShot('av_anuncio'); window.strikeAt(205, 0.3); }"); await inFight(p, '(f) => !f.c.shielded'); await p.keyboard.up('ArrowDown'); await p.waitForTimeout(150); await shot('4-escudo'); check(true, 'devolver el anuncio de una patada abre el escudo');
  // Esquiva cada nota según su altura, y sigue agachado hasta que la nota lo ha pasado del todo.
  await inFight(p, '(f) => !f.c.shots.length && f.c.safe <= 0'); await fight(`(f) => { f.c.stats.hurt = 0; f.c.addFoe(200); f.c.finales = [0]; const pad = f.pad, go = () => { if (!f.c.finales.length && !f.c.act) { pad.keys.delete('down'); f.events.off('postupdate', go); return; } const n = f.c.shots.find((s) => s.art === 'nota' && f.h.x - s.x > -80 && f.h.x - s.x < 150); if (n?.y > 100) pad.keys.add('down'); else { pad.keys.delete('down'); if (n && f.h.x - n.x > 80 && f.h.y === 0) pad.fresh.add('jump'); } }; f.events.on('postupdate', go); }`);
  await inFight(p, "(f) => f.c.act?.kind === 'finale'"); await p.waitForTimeout(500); await shot('5-terminando'); await inFight(p, '(f) => f.c.shots.length > 1'); await p.waitForTimeout(500); await shot('6-notas'); await inFight(p, '(f) => !f.c.act'); check(await fight('(f) => f.c.stats.hurt === 0'), 'las notas se esquivan saltando y agachándose');
  await fight('(f) => { f.c.foes = []; f.c.hp = 1; f.c.shielded = false; f.c.openLeft = 5; }'); await walk(p, 'ArrowRight', 645); await p.keyboard.down('KeyQ'); await inFight(p, "(f) => f.mode === 'end'"); await p.keyboard.up('KeyQ'); await p.waitForTimeout(900); await shot('7-aplausos'); await p.waitForTimeout(1700); await shot('8-entrega');
  await end(); await shot('9-victoria'); check(await run(`(r) => r.gala.won && !r.over && r.grade === ${before.grade} && r.score >= ${before.score} + 1000`), 'ganar suma puntos y no toca la nota'); await last('gana');
  // Tercera partida ganada en este navegador. Sale aunque la nota sea mala.
  await win(0); await gala(); check(true, 'a la tercera sale siempre'); const kept = await run('(r) => ({ score: r.score, grade: r.grade })'); await g.playing(); await fight('(f) => { window.quiet(); f.c.run.add(12); f.c.time = 0.05; }'); await end(); await shot('a-derrota');
  check(await run(`(r) => !r.gala.won && !r.over && r.grade === ${kept.grade} && r.score === ${kept.score} + 12 && r.phases.length === 3`), 'perder no quita nada'); await last('pierde');
});
const ryuken = () => guard('ryuken', PC, async (g) => {
  const { p, shot, ev } = g, st = () => state(ev)(); await toFight(g); await ev(() => window.quiet()); await walk(p, 'ArrowRight', 645);
  await ev(() => { window.bonus.game.scene.getScene('fight').c.marks = 6; }); let a = await st(); await p.keyboard.press('KeyE'); await inFight(p, '(f) => f.h.y > 30'); await shot('1-objetivo'); let b = await st(); check(a.hp - b.hp === 101 && b.marks === 0, 'el luengoryuken cobra los sellos');
  await inFight(p, '(f) => f.h.y === 0 && f.c.lag <= 0'); await p.waitForTimeout(500);
  // Adelante, abajo, abajo-adelante y golpe.
  a = await st(); await p.keyboard.down('ArrowRight'); await frames(p); await p.keyboard.up('ArrowRight'); await p.keyboard.down('ArrowDown'); await frames(p); await p.keyboard.down('ArrowRight'); await frames(p); await p.keyboard.press('KeyQ'); await inFight(p, '(f) => f.h.y > 0'); await p.keyboard.up('ArrowRight'); await p.keyboard.up('ArrowDown'); b = await st(); check(a.hp - b.hp === 9, 'el movimiento real pega más');
  await walk(p, 'ArrowLeft', 400); await ev(() => { const { c, h } = window.bonus.game.scene.getScene('fight'); c.foes = []; const f = c.addFoe(h.x - 60, 'director'); f.state = 'guard'; f.left = 5; }); await p.waitForTimeout(100); await p.keyboard.press('KeyE'); await inFight(p, '(f) => f.h.y > 40'); await shot('2-director'); check(await ev(() => window.bonus.game.scene.getScene('fight').c.foes[0].hp === 4), 'rompe la guardia del director');
  await ev(() => { window.bonus.game.scene.getScene('fight').c.foes = []; }); await inFight(p, '(f) => f.c.canPunch'); await p.waitForTimeout(400); await p.keyboard.press('KeyE'); await inFight(p, '(f) => f.h.y === 0 && f.c.lag > 0.1 && !f.c.canPunch'); check(true, 'al fallar queda vendido al caer'); await shot('3-fallo');
  await inFight(p, '(f) => f.c.canPunch'); await p.waitForTimeout(500);
  await ev(() => { window.bonus.G.run.power = 200; }); await p.keyboard.press('KeyE'); await inFight(p, '(f) => f.h.y === 0 && f.c.lag > 0'); await ev(() => { window.bonus.game.scene.getScene('fight').c.lag = 9; }); await p.keyboard.press('Digit2'); await p.keyboard.press('Digit1'); await p.waitForTimeout(250); check(await ev(() => window.bonus.G.run.power === 200 && window.bonus.game.scene.getScene('fight').mode === 'play'), 'tras fallar no salen ni Phil ni Sasel'); await ev(() => { window.bonus.game.scene.getScene('fight').c.lag = 0; }); await inFight(p, '(f) => f.c.canPunch'); await p.waitForTimeout(400);
  await p.keyboard.down('ArrowDown'); await frames(p); await p.keyboard.down('ArrowRight'); await frames(p); await p.keyboard.up('ArrowDown'); await frames(p); await p.keyboard.press('KeyQ'); await inFight(p, '(f) => f.c.orbs.some((o) => o.motion)'); await p.keyboard.up('ArrowRight'); await shot('4-luenguken'); check(true, 'el orbe sale después de agacharse');
  await walk(p, 'ArrowRight', 645); await inFight(p, '(f) => f.c.canPunch'); await p.waitForTimeout(900); await ev(() => { window.bonus.game.scene.getScene('fight').c.hp = 1; }); await p.keyboard.press('KeyE'); await inFight(p, '(f) => f.mode === "end"'); await p.waitForTimeout(400); await shot('5-remate');
  check(await ev(() => { const a = window.bonus.game.scene.getScene('fight').hero.anims; return a.getName().endsWith('gana') && !a.isPaused; }), 'rematar con el gancho no congela la victoria');
});
const especiales = () => guard('especiales', PC, async (g) => {
  const { p, shot, ev } = g;
  for (const [id, kind] of [['prensa', 'director'], ['consola', 'comercial'], ['remake', 'envidioso'], ['gala', 'galan']]) {
    await stage(g, id); await shot(`${kind}-0-intro`); await g.playing(); await ev(() => window.quiet());
    await walk(p, 'ArrowRight', 400); await ev(() => { const c = window.bonus.game.scene.getScene('fight').c; c.guestCame = false; c.shielded = false; c.hp = c.segHp * 2 + 5; c.hurtBoss(10); c.foes[0].x = 80; });
    check(await ev(() => window.bonus.game.scene.getScene('fight').c.foes[0].kind) === kind, `entra ${kind} al romper el primer tramo`);
    if (kind === 'director') { await inFight(p, '(f) => f.c.foes[0].state === "guard"'); await shot('director-1-guardia'); }
    if (kind === 'galan') { await inFight(p, '(f) => f.c.foes[0].state === "pose" && f.c.foes[0].left < 0.4'); await shot('galan-1-pose'); await inFight(p, '(f) => f.c.foes[0].state === "rest"'); check(await ev(() => window.bonus.game.scene.getScene('fight').c.stats.hurt === 0), 'de espaldas el destello no aturde'); }
    await inFight(p, '(f) => f.c.foes[0].state === "windup"'); await p.waitForTimeout(300); await shot(`${kind}-2-aviso`);
    if (kind === 'envidioso') {
      // Primero se le deja robar y se le alcanza con un orbe. Después escapa.
      const power = () => ev(() => window.bonus.G.run.power), rob = async () => { await ev(() => { const { c, h } = window.bonus.game.scene.getScene('fight'); window.bonus.G.run.power = 190; Object.assign(c.foes[0], { x: h.x - 60, state: 'windup', left: 0.3, dir: 1 }); }); await inFight(p, '(f) => f.c.foes[0]?.state === "flee"'); };
      await rob(); await p.waitForTimeout(120); await shot('envidioso-3-robo'); check((await power()) === 130, 'la envidiosa roba parte de una carga'); await inFight(p, '(f) => f.c.stun <= 0 && f.c.foes[0].left <= 0 && f.c.foes[0].x < f.h.x - 90'); await shot('envidioso-4-huye');
      await p.keyboard.down('ArrowLeft'); await frames(p); await p.keyboard.up('ArrowLeft'); await p.keyboard.press('KeyW'); await inFight(p, '(f) => f.c.foes[0]?.state !== "flee"'); check((await power()) >= 190, 'darle devuelve la carga'); await p.waitForTimeout(150); await shot('envidioso-5-recuperada');
      await ev(() => { const { c } = window.bonus.game.scene.getScene('fight'); c.foes = []; c.addFoe(300, 'envidioso'); }); await inFight(p, '(f) => f.c.stun <= 0 && f.c.safe <= 0'); await rob(); await inFight(p, '(f) => !f.c.foes.length'); check((await power()) === 130, 'si escapa se la lleva'); continue;
    }
    if (kind !== 'director') { await inFight(p, '(f) => f.c.shots.length > 0'); await p.waitForTimeout(450); await shot(`${kind}-3-disparo`); }
  }
});
const objetos = () => guard('objetos', PC, async (g) => {
  const { p, shot, ev } = g; await toFight(g); await ev(() => { window.quiet(); const { c, h } = window.bonus.game.scene.getScene('fight'); ['dia1', 'pro', 'pobre', 'sanfroilan', 'chusma'].forEach((k, i) => c.drop(k, h.x + 80 + i * 75)); }); await p.waitForTimeout(700); await shot('1-caen');
  await inFight(p, '(f) => f.c.pickups.every((k) => k.y === 0)'); await walk(p, 'ArrowRight', 235); await p.waitForTimeout(200); await shot('2a-explica'); check(await ev(() => window.bonus.game.scene.getScene('fight').bubble?.list[1]?.text === 'LA BARRA CARGA X3 (8 s)'), 'al coger un objeto se explica lo que hace'); await walk(p, 'ArrowRight', 300); await p.waitForTimeout(200); await shot('2-efectos'); check(await ev(() => window.bonus.game.scene.getScene('fight').c.effects.length >= 2), 'coger objetos activa sus efectos');
  await ev(() => { const { c } = window.bonus.game.scene.getScene('fight'); c.addFoe(100); c.addFoe(180, 'periodista'); }); await walk(p, 'ArrowRight', 530); await p.waitForTimeout(150); await shot('3-chusma'); check(await ev(() => window.bonus.game.scene.getScene('fight').c.foes.some((f) => f.state === 'dazed')), 'SIN CHUSMA aturde a los enemigos');
  for (const n of [0, 1, 2]) { await ev((k) => { window.bonus.G.run.power = Math.min(200, k * 100 + 45); }, n); await p.waitForTimeout(150); await shot(`4-barra-${n}`); } await ev(() => { const { c } = window.bonus.game.scene.getScene('fight'); c.time = 0.1; }); await p.waitForTimeout(600); await shot('5-derrota'); check(await ev(() => window.bonus.G.run.over && window.bonus.G.run.phases.length === 1), 'agotar el tiempo acaba la partida');
});
const tiradores = () => guard('tiradores', PC, async (g) => {
  const { p, shot, ev } = g, st = () => state(ev)(); await toFight(g); await ev(() => { window.quiet(); });
  await walk(p, 'ArrowRight', 500); await p.keyboard.down('ArrowLeft'); await frames(p); await p.keyboard.up('ArrowLeft');
  await ev(() => { window.bonus.game.scene.getScene('fight').c.addFoe(60, 'pipera'); }); await inFight(p, '(f) => f.c.shots.some((s) => Math.abs(s.x - f.h.x) < 220)'); await shot('1-pipera');
  await inFight(p, '(f) => f.c.shots.some((s) => Math.abs(s.x - f.h.x) < 95)'); await p.keyboard.press('KeyQ'); await inFight(p, '(f) => f.c.shots.some((s) => s.mine)'); await shot('2-devuelto'); await inFight(p, '(f) => !f.c.foes.length'); check((await st()).marks === 1, 'devolver el tiro tumba a la pipera y sube la nota');
  // Salta justo antes del disparo y apunta la dirección con la que sale.
  await ev(() => { const f = window.bonus.game.scene.getScene('fight'), foe = f.c.addFoe(80, 'ofendido'); let up = false; window.vy = undefined; const go = () => { if (!up && foe.state === 'windup' && foe.left < 0.35) { up = true; f.pad.fresh.add('jump'); } const s = f.c.shots[0]; if (s) { window.vy = s.vy; f.events.off('postupdate', go); } }; f.events.on('postupdate', go); });
  await p.waitForFunction(() => window.vy !== undefined); await shot('3-diagonal'); check(await ev(() => window.vy > 0), 'si estás en el aire disparan en diagonal'); await inFight(p, '(f) => !f.c.shots.length && f.h.y === 0 && f.c.stun <= 0');
  await ev(() => { window.bonus.game.scene.getScene('fight').c.marks = 0; });
  await p.keyboard.press('KeyW'); await inFight(p, '(f) => f.c.foes[0]?.state === "dazed"'); await shot('4-orbe-toca'); check(true, 'el orbe básico aturde'); await p.waitForTimeout(650); await inFight(p, '(f) => f.c.stun <= 0'); await p.keyboard.press('KeyW'); await inFight(p, '(f) => !f.c.foes.length || f.c.foes[0].state === "flung"'); check(true, 'el segundo tumba');
  await ev(() => { window.bonus.game.scene.getScene('fight').c.aimShot(); }); await p.waitForTimeout(250); await shot('5-aviso'); await inFight(p, '(f) => f.c.shots.length > 0'); check(true, 'el objetivo avisa antes de lanzar');
  await inFight(p, '(f) => !f.c.shots.length && f.c.stun <= 0'); await ev(() => { const { c, h } = window.bonus.game.scene.getScene('fight'); c.addFoe(h.x - 70); }); await p.waitForTimeout(60); let a = await st(); await p.keyboard.press('KeyQ'); await p.waitForTimeout(150); await shot('6-por-encima'); await inFight(p, '(f) => !f.c.foes.length'); check((await st()).hp < a.hp, 'por detrás vuela por encima y llega al objetivo');
});
const invocacion = () => guard('sasel', PC, async (g) => {
  const { p, on, shot, ev } = g, st = () => state(ev)(); let a, b; await toFight(g);
  await ev(() => { window.bonus.G.run.power = 200; }); await p.waitForTimeout(60); a = await st(); await p.keyboard.press('Digit2'); await on('summon');

  await p.waitForFunction(() => window.bonus.game.scene.getScene('summon').t > 7.2, null, { timeout: 32000 }); await shot('7-invoca-zoom');
  await p.waitForFunction(() => window.bonus.game.scene.getScene('summon').t > 16.5, null, { timeout: 32000 }); await shot('8-invoca-sasel');
  await p.waitForFunction(() => window.bonus.G.run.power < 100, null, { timeout: 32000 }); b = await st(); await shot('9-tras-sasel');
  check(a.time - b.time < 0.5, 'la invocación completa no gasta reloj'); check(b.power < 100 && a.hp - b.hp >= 180, 'Sasel cuesta dos cargas y pega 180');
  await inFight(p, '(f) => f.c.storm > 0 && f.c.storm < 3.9'); await shot('9-tormenta'); check((await st()).hp <= b.hp - 10, 'los rayos siguen pegando tras la invocación');
});
/** Phil y Sasel rematan una fase cada uno. */
const remates = () => guard('remates', PC, async (g) => {
  const { p, on, shot, ev } = g, bar = () => ev(() => { const f = window.bonus.game.scene.getScene('fight'); return ['phil', 'sasel'].map((b) => document.querySelector(`[data-b=${b}]`).classList.contains('ready')).concat(f.hero.isTinted).join(); });
  await toFight(g); await ev(() => { window.quiet(); const { c } = window.bonus.game.scene.getScene('fight'); c.run.power = 100; c.hp = 5; }); await p.waitForTimeout(200); await shot('0-lista'); check((await bar()) === 'true,false,false', 'con una carga se enciende PHIL y no SASEL');
  await p.keyboard.press('Numpad1'); await inFight(p, '(f) => f.c.done'); await p.waitForTimeout(1800); check(await ev(() => window.bonus.game.scene.getScene('fight').mode === 'freeze'), 'Phil termina su escena antes de la victoria'); await shot('1-phil');
  await inFight(p, '(f) => f.mode === "end"'); await p.waitForTimeout(700); await shot('2-phil-victoria'); await on('victory');
  await ev(() => { window.bonus.G.run.stageIndex = 1; window.bonus.game.scene.getScene('victory').scene.start('fight'); }); await on('fight'); await g.playing();
  await ev(() => { window.quiet(); window.bonus.G.run.power = 200; window.bonus.game.scene.getScene('fight').c.hp = 5; }); await p.waitForTimeout(100); await p.keyboard.press('Digit2'); await on('summon'); await p.waitForTimeout(500); await p.keyboard.press('Enter'); await p.waitForTimeout(250); check(await ev(() => { const s = window.bonus.game.scene.getScene('summon'); return window.bonus.game.scene.isActive('summon') && s.t > 14.5 && !s.world.visible && s.sasel.y > 200; }), 'saltar la invocación lleva directo a Sasel'); await shot('3-salto'); await p.waitForTimeout(200); await p.keyboard.press('Enter');
  await inFight(p, '(f) => f.c.done'); check(await ev(() => { const f = window.bonus.game.scene.getScene('fight'); return f.mode === 'freeze' && f.bubble?.list[0].text === '-5'; }), 'el daño de Sasel se ve antes de la victoria'); await p.waitForTimeout(300); await shot('3-sasel');
  await inFight(p, '(f) => f.mode === "end"'); await on('victory'); check(await ev(() => window.bonus.G.run.phases.length === 2), 'cada remate apunta una sola fase');
});
/** Pulsa un botón de la pantalla final por el principio de su texto. */
const press = ({ p }, label, touch = false) => { const b = p.locator('#g button', { hasText: new RegExp(`^${label}`) }); return touch ? b.tap() : b.click(); };
const labels = (p) => p.locator('#g button').allTextContents();
const hasLabel = (p, label) => p.waitForFunction((l) => [...document.querySelectorAll('#g button')].some((b) => b.textContent === l), label, { timeout: 12000 });
const steps = (p) => p.waitForFunction(() => window.bonus.game.scene.getScene('victory').children.list.some((o) => /PUNTOS/.test(o.text)), null, { timeout: 12000 });
/** Guarda la tarjeta y devuelve su ancho y su alto, que en un PNG están en los bytes 16 a 23. */
const card = async (g, name) => { const wait = g.p.waitForEvent('download'); await press(g, 'GUARDAR'); const path = `shots/${name}-tarjeta.png`; await (await wait).saveAs(path); const b = readFileSync(path); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };
const ganar = () => guard('fases', { ...PC, permissions: ['clipboard-read', 'clipboard-write'] }, async (g) => {
  const { p, on, shot, ev } = g; await jump(g, 'fight'); await ev(() => { const r = window.bonus.G.run; r.bet = r.winner; }); await on('fight'); await g.playing();
  for (let s = 0; s < 4; s++) {
    await p.waitForFunction((k) => window.bonus.G.run.stageIndex === k && ['play', 'end'].includes(window.bonus.game.scene.getScene('fight').mode), s, { timeout: 12000 });
    await p.waitForTimeout(150); await shot(`${s + 1}`); { await p.keyboard.down('ArrowRight'); await p.waitForFunction(() => window.bonus.game.scene.getScene('fight').h.x > 645); await p.keyboard.up('ArrowRight'); }
    // Con nota baja no sale la fase secreta, que tiene su recorrido.
    await ev(() => { const { c } = window.bonus.game.scene.getScene('fight'); if (!c.done) c.hp = 4; window.bonus.G.run.phases.forEach((q) => { q.grade = 0; }); }); await p.keyboard.down('KeyQ'); await p.waitForFunction((k) => window.bonus.G.run.destroyed === k + 1, s); await p.keyboard.up('KeyQ');
    if (s === 2) { await on('victory'); await p.waitForTimeout(1000); await p.keyboard.press('Enter'); await steps(p); await p.waitForTimeout(250); await shot('bonus'); await p.keyboard.press('Enter'); continue; }
    await on('victory');
    // La primera fase se deja correr entera y las demás se completan con una pulsación.
    if (!s) { await p.waitForTimeout(900); await shot('victoria-frase'); await steps(p); } else { await p.waitForTimeout(1000); await p.keyboard.press('Enter'); await steps(p); }
    await p.waitForTimeout(250); check(await ev(() => window.bonus.game.scene.isActive('victory')), `fase ${s + 1}: completar el desglose no salta la pantalla`); await shot(`victoria-${s + 1}`); await p.keyboard.press('KeyM'); await p.waitForTimeout(100); check(await ev(() => window.bonus.game.scene.isActive('victory')), 'la M solo cambia el sonido'); await p.keyboard.press('KeyM'); await p.keyboard.press('ArrowRight');
  }
  const base = await ev(() => window.bonus.G.run.phases.reduce((a, q) => a + q.points, window.bonus.G.run.bonus.points)); await on('result'); await p.waitForTimeout(2300); await shot('porra');
  const r = await ev(() => ({ score: window.bonus.G.run.score, n: window.bonus.G.run.phases.length })); check(r.n === 3 && Math.abs(r.score - base * 1.25) < 1, 'tres fases y el bonus llegan al final y la porra acertada multiplica');
  await hasLabel(p, 'GUARDAR IMAGEN'); await p.waitForTimeout(400); await shot('final'); check((await card(g, 'fases')) === '1200x630', 'la tarjeta se guarda a 1200x630');
  await press(g, 'COPIAR IMAGEN'); await hasLabel(p, 'IMAGEN COPIADA'); check(await ev(async () => (await navigator.clipboard.read())[0].types.includes('image/png')), 'la imagen llega al portapapeles');
  await press(g, 'COPIAR PARA'); await hasLabel(p, 'ENLACE COPIADO'); const link = await ev(() => navigator.clipboard.readText()), run = await ev(() => ({ grade: window.bonus.G.run.grade, score: window.bonus.G.run.score }));
  check(new RegExp(`/r/${run.grade}/\\?c=[A-Za-z0-9]+$`).test(link), 'para Discord se copia un enlace con la nota y el código');
  for (const [size, viewport] of [['pc', { width: 1280, height: 720 }], ['movil', { width: 390, height: 844 }]]) {
    const q = await (await br.newContext({ viewport })).newPage(), bad = []; q.on('pageerror', (e) => bad.push(String(e))); q.on('response', (r) => r.status() >= 400 && bad.push(r.url()));
    await q.goto(link); const label = await q.locator('#tarjeta canvas').getAttribute('aria-label'); await q.screenshot({ path: `shots/fases-enlace-${size}.png` });
    check(label.includes(`${run.score.toLocaleString('es-ES', { useGrouping: true })} puntos`) && !bad.length, `el enlace enseña la misma partida en ${size}`);
    check(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `la tarjeta del enlace cabe en ${size}`);
    if (size === 'pc') { check(/^\d+\/10: /.test(await q.locator('meta[property="og:title"]').getAttribute('content')), 'la página de la nota lleva su título'); const im = await q.request.get(new URL(`../${run.grade}.jpg`, link.split('?')[0]).href); check(im.ok() && im.headers()['content-type'] === 'image/jpeg', 'la imagen de la nota existe'); await q.goto(link.split('?')[0]); check(/falta un trozo/.test(await q.locator('#tarjeta').textContent()), 'un enlace sin código lo dice'); await q.locator('a').click(); await q.waitForSelector('#g canvas'); check(true, 'desde el enlace se llega al juego'); }
    await q.context().close();
  }
  await p.keyboard.press('Enter'); await on('porra'); check(await ev(() => window.bonus.G.run.score === 0 && window.bonus.G.run.power === 0), 'repetir empieza de cero'); check(await ev(() => !window.bonus.game.textures.exists('tarjeta')), 'la tarjeta se borra al salir');
});
const perder = () => guard('derrota', PC, async (g) => {
  const { p, on, shot, ev } = g;
  // Como en una red local por http, sin portapapeles ni compartir.
  await ev(() => { for (const k of ['clipboard', 'canShare', 'share']) Object.defineProperty(navigator, k, { value: undefined, configurable: true }); });
  await jump(g, 'fight'); await ev(() => { const r = window.bonus.G.run; r.bet = r.candidates.find((k) => k !== r.winner); }); await on('fight'); await g.playing();
  await ev(() => { window.bonus.game.scene.getScene('fight').c.time = 0.05; }); await on('victory'); await p.waitForTimeout(1000); await p.keyboard.press('Enter'); await steps(p); await p.waitForTimeout(250); await shot('1-notas'); await p.keyboard.press('KeyW');
  await on('result'); check(await ev(() => window.bonus.G.run.phases.length === 1 && window.bonus.G.run.over), 'perder la primera fase lleva al final'); await p.waitForTimeout(2300); await shot('2-porra'); await p.keyboard.press('KeyE'); await hasLabel(p, 'OTRA VEZ'); const picked = () => ev(() => document.activeElement.textContent); check((await picked()) === 'OTRA VEZ', 'la tarjeta llega con OTRA VEZ elegido'); await p.keyboard.press('ArrowLeft'); check((await picked()) === 'COPIAR PARA DISCORD', 'las flechas recorren los botones'); await p.waitForTimeout(150); await shot('2b-teclado'); await p.keyboard.press('ArrowRight');
  await hasLabel(p, 'GUARDAR IMAGEN'); await p.waitForTimeout(400); await shot('3-final'); check(!(await labels(p)).some((t) => /COMPARTIR|COPIAR IMAGEN/.test(t)), 'sin contexto seguro no se ofrece compartir la imagen');
  check((await card(g, 'derrota')) === '1200x630', 'sin contexto seguro la tarjeta se guarda igual'); await press(g, 'COPIAR PARA'); await hasLabel(p, 'ENLACE COPIADO'); check(true, 'sin contexto seguro el enlace se copia igual');
});
/** Móvil en estilo retro, con notas puestas a mano y un `navigator.share` simulado. */
const compartir = () => guard('tarjeta', MOVIL, async (g) => {
  const { p, on, shot, ev } = g; await jump(g, 'select'); await on('select'); await p.keyboard.press('KeyV'); await p.waitForFunction(() => window.bonus.game.textures.exists('px_heroe') && window.bonus.game.scene.isActive('select'));
  await ev(() => {
    window.shares = 0; navigator.canShare = () => true; navigator.share = async (d) => { window.shares++; window.shared = { type: d.files[0].type, active: navigator.userActivation.isActive }; };
    const { G, game } = window.bonus, r = G.run; r.bet = r.winner; r.score = 4321; r.phases.push(...[['prensa', 6], ['consola', 5], ['remake', 2]].map(([stage, grade]) => ({ stage, won: true, grade, points: 1400, stats: {}, grades: {} }))); r.bonus = { broken: 0.62, left: 0, perfect: false, points: 174 }; game.scene.getScene('select').scene.start('result');
  });
  await on('result'); await p.waitForTimeout(700); await p.touchscreen.tap(422, 200); await hasLabel(p, 'COMPARTIR'); await p.waitForTimeout(400); await shot('final');
  // En localhost hay portapapeles, y con el compartir simulado salen los cinco botones.
  check((await labels(p)).join() === 'COMPARTIR,COPIAR IMAGEN,GUARDAR IMAGEN,COPIAR PARA DISCORD,OTRA VEZ', 'compartir y copiar se ofrecen a la vez');
  check(await ev(() => { const c = document.querySelector('canvas').getBoundingClientRect(), r = [...document.querySelectorAll('#g button')].map((b) => b.getBoundingClientRect()); return r.every((b, i) => b.left >= (i ? r[i - 1].right : c.left) && b.right <= c.right && b.bottom <= c.bottom); }), 'los cinco botones caben sin pisarse');
  const cdp = await p.context().newCDPSession(p), b = await p.locator('#g button').first().boundingBox();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); await p.waitForTimeout(200);
  check(await ev(() => window.shares === 0), 'un toque cancelado no comparte');
  await press(g, 'COMPARTIR', true); await p.waitForFunction(() => window.shared); const s = await ev(() => window.shared); check(s.type === 'image/png' && s.active, 'en táctil se comparte el PNG dentro del gesto');
  check((await ev(async () => { const b = await createImageBitmap(window.bonus.game.textures.get('tarjeta').getSourceImage()); return `${b.width}x${b.height}`; })) === '1200x630', 'la tarjeta retro mide lo mismo');
  const url = await ev(() => window.bonus.game.textures.get('tarjeta').getSourceImage().toDataURL()); writeFileSync('shots/tarjeta-px.png', Buffer.from(url.split(',')[1], 'base64'));
});
const fases = () => Promise.all([ganar(), perder(), compartir()]);
const mobile = () => guard('movil', MOVIL, async (g) => {
  const { p, on, shot, ev, playing } = g;
  await jump(g, 'select'); await on('select'); await p.waitForTimeout(400); const k = 390 / 540, ox = (844 - 960 * k) / 2, at = (x, y) => ({ x: ox + x * k, y: y * k }), tap = (x, y) => p.touchscreen.tap(at(x, y).x, at(x, y).y);
  await tap(340, 382); await on('porra'); await p.waitForTimeout(200); await tap(610, 440); await p.waitForTimeout(150); await tap(610, 440); await on('fight'); await p.waitForTimeout(300); await shot('0-tuto'); await tap(870, 100); await p.waitForFunction(() => !window.bonus.G.tutorial); await p.waitForTimeout(300); await playing();
  await ev(() => { window.quiet(); });
  const cdp = await p.context().newCDPSession(p), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const box = (sel) => ev((q) => { const r = document.querySelector(`#pad ${q}`).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width]; }, sel), [bx, by, size] = await box('[data-b=punch]');
  check(size >= 88 && (await ev(() => [...document.querySelectorAll('#pad button')].map((b) => b.textContent).join())) === 'ULTRA 1,ULTRA 2,ESPECIAL,GOLPE', 'cuatro botones grandes y sin nombres propios');
  await touch('touchStart', [[120, 280]]); await touch('touchMove', [[175, 280]]); await touch('touchStart', [[175, 280], [bx, by]]);
  await inFight(p, '(f) => f.h.x > 600 && f.c.marks > 0'); check(true, 'táctil: joystick y golpe a la vez'); await shot('1-combate'); await touch('touchEnd', []); await p.waitForTimeout(300);
  check(await ev(() => { const { pad } = window.bonus.game.scene.getScene('fight'); return !pad.down('punch') && !pad.down('right'); }), 'táctil: soltar suelta');
  const free = '(f) => f.h.y === 0 && f.c.free && f.c.canPunch && !f.c.stun', calm = async () => { await touch('touchEnd', []).catch(() => { /* sin dedos apoyados */ }); await inFight(p, free); await ev(() => { const f = window.bonus.game.scene.getScene('fight'); f.c.foes = []; f.c.shots = []; f.c.orbs = []; f.c.marks = 0; }); await p.waitForTimeout(350); };
  // Pasa el dedo por los puntos y pulsa el botón. Con la máquina cargada el gesto puede llegar tarde, y entonces se repite.
  const roll = async (pts, ok, m, button = 'special') => {
    const [px, py] = await box(`[data-b=${button}]`);
    let done = false; for (let i = 0; i < 5 && !done; i++) {
      await calm(); await touch('touchStart', [[120, 270]]); for (const q of pts) { await touch('touchMove', [q]); await p.waitForTimeout(45); }
      await touch('touchStart', [pts.at(-1), [px, py]]); done = await p.waitForFunction(`(${ok})(window.bonus.game.scene.getScene('fight'))`, null, { timeout: 1200 }).then(() => true, () => false);
    } check(done, m); await calm();
  };
  const strong = '(f) => f.c.orbs.some((o) => o.motion)';
  await roll([[120, 320], [157, 307], [172, 270]], strong, 'táctil: el hadoken sale con el joystick');
  await ev(() => window.dispatchEvent(new Event('blur'))); await p.waitForTimeout(150); check(await ev(() => document.querySelector('#pad').style.display === 'none'), 'los mandos se ocultan en pausa'); await tap(480, 270); await playing();
  const press = async (b, ok) => { const [x, y] = await box(`[data-b=${b}]`); await touch('touchStart', [[x, y]]); await inFight(p, ok); await touch('touchEnd', []); };
  await ev(() => { const f = window.bonus.game.scene.getScene('fight'); f.c.foes = []; f.c.run.power = 200; }); await touch('touchStart', [[120, 280]]); await touch('touchMove', [[120, 330]]); await inFight(p, '(f) => f.h.low'); check(true, 'táctil: abajo agacha'); check(await ev(() => window.bonus.game.scene.getScene('fight').hud.keys.map((k) => k.alpha > 0.35 && k.list[2].text).join()) === 'U1,U2', 'táctil: la barra enseña los botones listos'); await shot('2-agachado'); await touch('touchEnd', []);
  const [sx, sy] = await box('[data-b=special]');
  // Al poder pagarlo, cada ULTRA parpadea un momento y se queda encendido. Sin barra está apagado.
  const blink = async (power, ms = 250) => { await ev((n) => { window.bonus.G.run.power = n; }, power); await p.waitForTimeout(ms); return ev(() => ['phil', 'sasel'].map((b) => { const e = document.querySelector(`[data-b=${b}]`); return `${e.getAnimations().length}${getComputedStyle(e).opacity === '1' ? 'on' : 'off'}`; }).join()); };
  check((await blink(0)) === '0off,0off' && (await blink(120)) === '1on,0off' && (await blink(120, 2200)) === '0on,0off' && (await blink(230)) === '0on,1on' && (await blink(230, 2200)) === '0on,0on', 'táctil: cada ULTRA avisa al llenarse la barra y luego queda fijo'); await shot('5-ultras');
  await p.emulateMedia({ reducedMotion: 'reduce' }); await blink(0); check((await blink(230)) === '0on,0on' && (await ev(() => document.querySelectorAll('#pad .ready').length === 2)), 'táctil: con movimiento reducido el brillo es fijo'); await p.emulateMedia({ reducedMotion: 'no-preference' });
  await calm(); await touch('touchStart', [[120, 280]]); await touch('touchMove', [[120, 330]]); await inFight(p, '(f) => f.h.low'); check(await ev(() => getComputedStyle(document.querySelector('[data-b=special]'), '::before').content === 'none'), 'táctil: ESPECIAL no lleva flecha');
  await touch('touchStart', [[120, 330], [sx, sy]]); await inFight(p, '(f) => f.h.y > 20 && !f.c.orbs.length'); check(true, 'táctil: ▼ + ESPECIAL saca el luengoryuken'); await shot('3-ryuken'); await inFight(p, '(f) => f.h.y === 0 && f.c.lag <= 0');
  await calm(); await touch('touchStart', [[120, 280]]); await touch('touchMove', [[165, 280]]); await touch('touchStart', [[165, 280], [sx, sy]]); await inFight(p, '(f) => f.h.y === 0 && f.c.orbs.some((o) => !o.motion)'); check(true, 'táctil: andando, ESPECIAL lanza el orbe');
  await calm(); await touch('touchStart', [[120, 280]]); await touch('touchMove', [[120, 235]]); await inFight(p, '(f) => f.h.y > 20'); await touch('touchMove', [[120, 275]]); await inFight(p, '(f) => f.h.y === 0'); await touch('touchMove', [[120, 235]]); await inFight(p, '(f) => f.h.y > 20'); check(true, 'táctil: arriba salta, y otra vez sin levantar el dedo');
  await calm(); const x0 = await ev(() => { const f = window.bonus.game.scene.getScene('fight'); f.h.x = 200; return f.h.x; }); await touch('touchStart', [[120, 280]]); await touch('touchMove', [[155, 240]]); await inFight(p, '(f, x) => f.h.y > 20 && f.h.x > x + 40', x0); check(true, 'táctil: en diagonal salta hacia delante');
  await roll([[172, 270], [120, 320]], '(f) => f.h.y > 20', 'táctil: → ↓ + ESPECIAL saca el luengoryuken'); await roll([[120, 320], [172, 270]], strong, 'táctil: ↓ → + ESPECIAL saca el orbe fuerte');
  // GOLPE nunca saca un especial, ni con los gestos completos.
  await ev(() => { const { c } = window.bonus.game.scene.getScene('fight'); window.calls = []; window.stick = []; const f0 = window.bonus.game.scene.getScene('fight'); for (const k of ['special', 'shoryu', 'punch']) { const f = c[k].bind(c); c[k] = (...a) => { const r = f(...a); if (r) { window.calls.push(k === 'punch' ? r : k); window.stick.push([...f0.pad.dirs].join('+') || 'centro', f0.hero.anims.getName()); } return r; }; } });
  const called = '() => window.calls.length > 0'; await roll([[172, 270], [120, 320]], called, 'táctil: → ↓ + GOLPE responde', 'punch'); await roll([[120, 320], [157, 307], [172, 270]], called, 'táctil: ↓ ↘ → + GOLPE responde', 'punch');
  const calls = await ev(() => window.calls.join()); check(/low/.test(calls) && !/special|shoryu/.test(calls), `táctil: GOLPE solo da golpes (${calls}; ${await ev(() => window.stick.join())})`);
  // ESPECIAL un instante antes que ↓ también es el gancho.
  let early = ''; for (let i = 0; i < 5 && early !== 'shoryu'; i++) { await calm(); await ev(() => { window.calls = []; }); await touch('touchStart', [[120, 280]]); await touch('touchStart', [[120, 280], [sx, sy]]); await touch('touchMove', [[120, 330], [sx, sy]]); await p.waitForFunction(() => window.calls.length > 0); early = await ev(() => window.calls[0]); }
  check(early === 'shoryu', 'táctil: ESPECIAL casi a la vez que ↓ saca el luengoryuken'); await calm();
  for (const [width, height] of [[568, 320], [667, 375], [740, 360], [844, 390], [915, 412]]) {
    await p.setViewportSize({ width, height }); await p.waitForTimeout(250); await shot(`4-${width}x${height}`);
    const bad = await ev(() => { const r = [...document.querySelectorAll('#pad button')].map((b) => { const q = b.getBoundingClientRect(); return { b: b.dataset.b, x: q.left + q.width / 2, y: q.top + q.height / 2, r: q.width / 2 }; }), out = []; r.forEach((a, i) => { if (a.r < 24 || a.x - a.r < innerWidth * 0.44 || a.r < 26 || a.x + a.r > innerWidth || a.y - a.r < 60 || a.y + a.r > innerHeight) out.push(a.b); for (const b of r.slice(i + 1)) if (Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r) out.push(`${a.b}/${b.b}`); }); return out.join(); });
    check(!bad, `los cuatro botones caben sin pisarse a ${width}x${height} ${bad}`);
  }
  await press('phil', '(f) => f.mode === "freeze"'); check(await ev(() => window.bonus.G.run.power < 200), 'táctil: PHIL gasta una carga'); await playing();
  await ev(() => { window.bonus.G.run.power = 200; }); await p.waitForTimeout(100); { const [x, y] = await box('[data-b=sasel]'); await touch('touchStart', [[x, y]]); await on('summon'); await touch('touchEnd', []); } check(true, 'táctil: SASEL tiene su botón');
});
/** Pantalla completa simulada, que se acepta, se niega o no existe. */
const pantalla = async () => {
  const opts = MOVIL;
  for (const mode of ['si', 'niega', 'falta']) await guard(`pantalla-${mode}`, opts, async (g) => {
    const { p, shot, ev } = g, coin = () => p.waitForFunction(() => window.bonus?.game.scene.isActive('intro')), stage = () => ev(() => window.bonus.game.scene.getScene('intro').stage), shown = () => p.locator('#pantalla').isVisible();
    await p.addInitScript((mode) => {
      window.calls = []; let el = null; const E = Element.prototype, set = (v) => { el = v; document.dispatchEvent(new Event('fullscreenchange')); }; if (mode === 'falta') { delete E.requestFullscreen; delete E.webkitRequestFullscreen; return; }
      Object.defineProperty(document, 'fullscreenElement', { get: () => el, configurable: true }); window.leave = () => set(null);
      E.requestFullscreen = async function () { window.calls.push(`full:${navigator.userActivation.isActive}`); if (mode === 'niega') throw new TypeError('no'); set(this); }; ScreenOrientation.prototype.lock = async (o) => { window.calls.push(o); throw new Error('no'); };
    }, mode); await p.reload(); await coin(); await p.waitForTimeout(300); await shot('1-moneda');
    const hint = () => ev(() => window.bonus.game.scene.getScene('intro').children.list.some((o) => /Añadir a pantalla/.test(o.text))); check((await hint()) === (mode === 'falta') && (await shown()) === (mode !== 'falta'), mode === 'falta' ? 'sin pantalla completa sale el aviso y no el botón' : 'con pantalla completa sale el botón y no el aviso');
    await p.touchscreen.tap(422, 200); await p.waitForTimeout(250); check((await stage()) === 1, 'el primer toque sigue pasando de la moneda'); const calls = await ev(() => window.calls.join());
    check(calls === { si: 'full:true,landscape', niega: 'full:true', falta: '' }[mode], `el primer toque pide lo que puede (${calls})`);
    if (mode === 'falta') { await p.reload(); await coin(); await p.waitForTimeout(300); check(!(await hint()), 'el aviso sale una sola vez'); return; }
    check((await shown()) === (mode === 'niega'), 'el botón solo está si no hay pantalla completa'); if (mode === 'niega') return;
    await ev(() => window.leave()); check(await p.locator('#pantalla').waitFor({ timeout: 3000 }).then(() => true), 'al salir vuelve el botón'); await jump(g, 'fight'); await g.on('fight'); await g.playing(); await ev(() => window.quiet());
    for (const [width, height] of [[568, 320], [667, 375], [740, 360], [844, 390], [915, 412]]) {
      await p.setViewportSize({ width, height }); await p.waitForTimeout(500); await shot(`2-${width}x${height}`);
      const bad = await ev(() => { const box = (e) => e.getBoundingClientRect(), all = [...document.querySelectorAll('.esquina')].map(box), c = box(document.querySelector('canvas')), k = c.width / 960, hud = [[10, 0, 330, 165], [430, 0, 100, 64], [550, 0, 400, 64]].map(([x, y, w, h]) => new DOMRect(c.left + x * k, c.top + y * k, w * k, h * k)), pad = [...document.querySelectorAll('#pad .zone, #pad button')].map(box), hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top; return Math.abs(c.width / c.height - 16 / 9) > 0.02 || c.right > innerWidth + 1 || c.bottom > innerHeight + 1 || hit(...all) || all.some((a) => a.left < 0 || a.right > innerWidth || a.bottom > innerHeight || [...hud, ...pad].some((b) => hit(a, b))); });
      check(!bad, `el juego y las dos esquinas caben a ${width}x${height}`);
    }
    await p.locator('#pantalla').tap(); await p.waitForTimeout(300); check(!(await shown()) && (await ev(() => window.calls.filter((c) => c.startsWith('full')).length)) === 2, 'el botón devuelve la pantalla completa'); check(await ev(() => window.bonus.game.scene.getScene('fight').mode === 'play'), 'y el combate sigue');
  });
  const m = JSON.parse(readFileSync('dist/manifest.webmanifest', 'utf8')), html = readFileSync('dist/index.html', 'utf8'); check(m.icons.every((i) => readFileSync(`dist/${i.src}`).length) && !m.start_url.startsWith('/') && html.includes('href="./manifest.webmanifest"') && html.includes('href="./icono-180.png"'), 'el manifiesto y los iconos usan rutas relativas');
};
/** A y S lanzan los ULTRA igual que 1 y 2. El campo `#teclas` tiene el foco para que Vimium deje pasar los números. */
const letras = () => guard('letras', PC, async (g) => {
  const { p, on, ev, playing } = g; await toFight(g); await ev(() => { window.quiet(); window.bonus.G.run.power = 100; }); await frames(p);
  const held = () => p.waitForFunction(() => document.activeElement?.id === 'teclas', null, { timeout: 3000 }); await held(); await p.mouse.click(640, 400); await held(); await ev(() => document.activeElement.blur()); await held(); check(true, 'el campo recupera el foco en combate');
  await p.keyboard.press('KeyA'); await inFight(p, '(f) => f.mode === "freeze"'); check(await ev(() => window.bonus.G.run.power < 100), 'la A lanza el ULTRA 1');
  await playing(); await ev(() => { window.quiet(); window.bonus.G.run.power = 200; }); await frames(p); await p.keyboard.press('KeyS'); await on('summon'); check(true, 'la S lanza el ULTRA 2');
});
/** Safari amplía con dos toques seguidos si nadie cancela `touchstart`. Aquí solo se comprueba que se cancela, porque Chrome no amplía. */
const zoom = () => guard('zoom', MOVIL, async (g) => {
  const { p, ev } = g; await toFight(g); await ev(() => { window.quiet(); window.stops = []; window.addEventListener('touchstart', (e) => window.stops.push(e.defaultPrevented)); });
  const tap = async (x, y) => { await ev(() => { window.stops.length = 0; }); await p.touchscreen.tap(x, y); await frames(p); return ev(() => window.stops.join()); }, mid = async (q) => { const b = await p.locator(q).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  for (const b of ['punch', 'special', 'phil', 'sasel']) check((await tap(...(await mid(`#pad [data-b=${b}]`)))) === 'true', `tocar ${b} no amplía`);
  check((await tap(...(await mid('#pad .base')))) === 'true', 'tocar el joystick no amplía'); check((await tap(840, 30)) === 'true', 'tocar la banda negra no amplía');
  check(await ev(() => document.activeElement === document.body), 'en táctil ningún campo coge el foco');
  const was = await p.locator('#altavoz').getAttribute('aria-pressed'); await p.locator('#altavoz').tap(); check((await p.locator('#altavoz').getAttribute('aria-pressed')) !== was, 'el altavoz sigue funcionando al tocarlo');
});
// Con nombres como argumento solo corre esos recorridos: node tests/smoke.mjs combate
const all = { mando, mandoMovil, menus, creditos, sonido, porra, tutorial, combate, agachado, cajas, bonus, ritmo, remake, secreta, ryuken, tiradores, especiales, objetos, invocacion, remates, fases, mobile, pantalla, letras, zoom }, only = process.argv.slice(2);
// Cuatro a la vez. Con todos juntos el juego baja de fotogramas y las pulsaciones llegan tarde.
const queue = Object.entries(all).filter(([k]) => !only.length || only.includes(k)).map(([, f]) => f), rs = [];
await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) rs.push(...(await Promise.allSettled([queue.shift()()]))); })); await br.close(); await srv.close();
for (const r of rs) if (r.status === 'rejected') console.error(String(r.reason)); process.exit(rs.some((r) => r.status === 'rejected') ? 1 : 0);
