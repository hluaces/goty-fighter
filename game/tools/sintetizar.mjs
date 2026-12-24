// Genera los sonidos de serie en audio/fx, audio/voces y audio/musica. Uso: node tools/sintetizar.mjs [--todo]
// Sin --todo solo crea los que faltan, para no pisar los que se hayan cambiado a mano.
import { chromium } from 'playwright-core';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../audio/', import.meta.url).pathname, all = process.argv.includes('--todo');
// Node no puede importar phrases.ts, que carga otros módulos sin extensión. Se leen de su texto los `id` de las frases.
const quotes = [...readFileSync(new URL('../src/phrases.ts', import.meta.url), 'utf8').matchAll(/id: '((?:phil|sasel)-\w+)'/g)].map((m) => m[1]);
if (!existsSync(root)) throw new Error(`No existe ${root}`);

/** Corre en el navegador. Devuelve cada sonido en PCM de 16 bits codificado en base64. `wanted` trae los nombres que ya existen y se saltan, o null para generar todos. */
async function synth({ wanted, quotes }) {
  const SR = 32000; let ac, out, echo, noise;
  // Nota que se desliza de `a` a `b` hercios y se apaga en `d` segundos. Con `wet` lleva eco.
  const tone = (t, a, b, d, w, v, wet = false) => {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = w; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g).connect(out); if (wet) g.connect(echo); o.start(t); o.stop(t + d);
  };
  // Ráfaga de ruido filtrado alrededor de `f` hercios, que baja de tono mientras se apaga.
  const hiss = (t, f, d, v, q = 0.8) => {
    const s = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; s.loop = true; bp.type = 'bandpass'; bp.frequency.setValueAtTime(f, t); bp.frequency.exponentialRampToValueAtTime(Math.max(60, f / 4), t + d); bp.Q.value = q;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); s.connect(bp).connect(g).connect(out); s.start(t); s.stop(t + d);
  };
  // Soplido de ruido que barre de `a` a `b` hercios. Crece durante `rise` segundos y se apaga en `d`.
  const sweep = (t, a, b, d, v, rise, q = 1) => {
    const s = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; s.loop = true; bp.type = 'bandpass'; bp.Q.value = q; bp.frequency.setValueAtTime(a, t); bp.frequency.exponentialRampToValueAtTime(b, t + d);
    g.gain.setValueAtTime(0.01, t); g.gain.exponentialRampToValueAtTime(v, t + rise); g.gain.exponentialRampToValueAtTime(0.001, t + d); s.connect(bp).connect(g).connect(out); s.start(t); s.stop(t + d);
  };
  const FX = {
    jab: (t) => { hiss(t, 2600, 0.07, 0.5); tone(t, 210, 90, 0.08, 'square', 0.14); },
    cross: (t) => { hiss(t, 1900, 0.1, 0.6); tone(t, 170, 60, 0.12, 'square', 0.18); },
    hook: (t) => { hiss(t, 1200, 0.22, 0.8); tone(t, 150, 35, 0.25, 'square', 0.24); },
    slap: (t) => { hiss(t, 5200, 0.06, 1); hiss(t + 0.05, 2400, 0.16, 0.6); },
    whiff: (t) => hiss(t, 900, 0.09, 0.95),
    jump: (t) => tone(t, 200, 520, 0.13, 'square', 0.06),
    // Carga breve, golpe de aire al soltar y estela que se aleja.
    orb: (t) => {
      sweep(t, 300, 2600, 0.17, 0.4, 0.14, 2); tone(t, 110, 420, 0.16, 'sawtooth', 0.05);
      const go = t + 0.13; tone(go, 210, 55, 0.3, 'sine', 0.2); sweep(go, 3000, 420, 0.5, 0.75, 0.03); for (const f of [340, 347]) tone(go, f, 85, 0.42, 'sawtooth', 0.045);
    },
    // Arranque seco, soplido que sube y cola de llama con tres rachas.
    shoryu: (t) => {
      hiss(t, 2200, 0.06, 0.8); tone(t, 180, 60, 0.12, 'sine', 0.45); sweep(t, 350, 5200, 0.5, 1.4, 0.12); for (const f of [130, 133]) tone(t + 0.02, f, f * 5.5, 0.42, 'sawtooth', 0.09);
      for (const [d, v] of [[0.36, 0.6], [0.47, 0.45], [0.58, 0.3]]) sweep(t + d, 2600, 700, 0.24, v, 0.03, 0.6);
    },
    orbhit: (t) => { hiss(t, 3200, 0.14, 0.6); tone(t, 700, 90, 0.2, 'sawtooth', 0.16, true); },
    burst: (t) => { hiss(t, 900, 0.5, 1, 0.4); tone(t, 260, 30, 0.5, 'sawtooth', 0.22, true); },
    segment: (t) => { hiss(t, 500, 0.9, 1.1, 0.3); tone(t, 110, 25, 0.8, 'square', 0.26); },
    clang: (t) => { tone(t, 1300, 1250, 0.25, 'square', 0.07, true); tone(t, 1960, 1900, 0.2, 'square', 0.05, true); },
    hurt: (t) => { hiss(t, 700, 0.2, 0.7); tone(t, 320, 70, 0.3, 'sawtooth', 0.16); },
    thrown: (t) => { tone(t, 900, 220, 0.25, 'triangle', 0.16); hiss(t + 0.02, 1500, 0.2, 0.6); },
    // Tampón contra papel y una nota corta. El juego la sube de tono con cada nota del sello.
    stamp: (t) => { hiss(t, 1400, 0.05, 0.9); tone(t, 130, 55, 0.12, 'sine', 0.5); tone(t + 0.04, 523, 523, 0.13, 'square', 0.08, true); tone(t + 0.04, 262, 262, 0.13, 'triangle', 0.12); },
    goty: (t) => { hiss(t, 1400, 0.06, 0.9); [523, 659, 784, 1047].forEach((f, i) => { tone(t + i * 0.06, f, f, 0.24, 'square', 0.09, true); tone(t + i * 0.06, f / 2, f / 2, 0.24, 'triangle', 0.12); }); },
    ultragoty: (t) => { hiss(t, 900, 0.3, 1, 0.4); [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(t + i * 0.055, f, f, 0.2, 'square', 0.1, true)); for (const f of [523, 784, 1047, 1568]) tone(t + 0.36, f, f, 0.9, 'sawtooth', 0.06, true); hiss(t + 0.36, 7000, 0.7, 0.25); },
    warn: (t) => { for (const d of [0, 0.16]) tone(t + d, 1175, 1175, 0.09, 'square', 0.1); },
    // Plástico que gira en el aire, con un clic de botones al soltarlo.
    mando: (t) => { tone(t, 1900, 1500, 0.03, 'square', 0.12); for (let i = 0; i < 4; i++) hiss(t + 0.03 + i * 0.07, 1500 - i * 200, 0.06, 0.4 - i * 0.07); },
    shout: (t) => { tone(t, 330, 480, 0.09, 'sawtooth', 0.14); tone(t + 0.08, 480, 250, 0.2, 'sawtooth', 0.14, true); hiss(t, 2600, 0.12, 0.3); },
    thunder: (t) => { hiss(t, 6000, 0.08, 1); hiss(t + 0.04, 420, 1.1, 1.3, 0.3); tone(t + 0.03, 90, 26, 0.9, 'sawtooth', 0.24); },
    // Hélice con ruido de aire. Se acerca durante el primer segundo y medio y se aleja bajando de tono hasta los 2,6 s.
    avion: (t) => {
      const near = t + 1.5, end = t + 2.6, swell = ac.createGain(), chop = ac.createGain(), blades = ac.createOscillator(), depth = ac.createGain(), air = ac.createBufferSource(), band = ac.createBiquadFilter();
      swell.gain.setValueAtTime(0.03, t); swell.gain.exponentialRampToValueAtTime(0.5, near); swell.gain.exponentialRampToValueAtTime(0.02, end);
      // `blades` abre y cierra el volumen 26 veces por segundo, como las palas.
      chop.gain.value = 0.6; blades.frequency.value = 26; depth.gain.value = 0.4; blades.connect(depth).connect(chop.gain); chop.connect(swell).connect(out);
      for (const [f, v] of [[105, 0.4], [158, 0.2]]) {
        const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 1.12, near - 0.25); o.frequency.exponentialRampToValueAtTime(f * 0.8, near + 0.5);
        g.gain.value = v; o.connect(g).connect(chop); o.start(t); o.stop(end);
      }
      air.buffer = noise; air.loop = true; band.type = 'bandpass'; band.Q.value = 0.7; band.frequency.setValueAtTime(500, t); band.frequency.exponentialRampToValueAtTime(2200, near); band.frequency.exponentialRampToValueAtTime(400, end);
      air.connect(band).connect(swell); for (const s of [blades, air]) { s.start(t); s.stop(end); }
    },
    super: (t) => { for (let i = 0; i < 8; i++) tone(t + i * 0.05, 220 * 2 ** (i / 4), 230 * 2 ** (i / 4), 0.16, 'square', 0.1, true); },
    error: (t) => { tone(t, 150, 140, 0.1, 'square', 0.14); tone(t + 0.12, 110, 100, 0.18, 'square', 0.14); },
    ok: (t) => { tone(t, 660, 660, 0.07, 'square', 0.1); tone(t + 0.07, 990, 990, 0.16, 'square', 0.1, true); },
    pickup: (t) => [784, 1175, 1568].forEach((f, i) => tone(t + i * 0.05, f, f * 1.02, 0.12, 'square', 0.09, true)),
    // Dos notas rápidas hacia arriba, más breve que `pickup`.
    recoger: (t) => { tone(t, 880, 880, 0.05, 'square', 0.1); tone(t + 0.045, 1319, 1360, 0.11, 'square', 0.1); tone(t + 0.045, 2637, 2637, 0.09, 'triangle', 0.05); },
    listo: (t) => { for (const [i, f] of [392, 523, 784, 1047].entries()) tone(t + i * 0.08, f, f, 0.28, 'triangle', 0.2, true); tone(t + 0.32, 1568, 1568, 0.4, 'square', 0.05, true); },
    // Entrada pomposa de un enemigo especial.
    especial: (t) => { for (const [d, f] of [[0, 196], [0.14, 196], [0.28, 311]]) { tone(t + d, f, f, d ? 0.3 : 0.12, 'sawtooth', 0.12, true); tone(t + d, f / 2, f / 2, 0.3, 'square', 0.12); } hiss(t + 0.28, 700, 0.35, 0.5, 0.4); },
    move: (t) => tone(t, 520, 520, 0.04, 'square', 0.07),
    // Golpe de sello, campana y dos notas que suben.
    medalla: (t) => { hiss(t, 1100, 0.08, 1); tone(t, 140, 45, 0.2, 'sine', 0.5); for (const [f, v] of [[1047, 0.1], [2637, 0.05], [4186, 0.03]]) tone(t + 0.03, f, f, 0.9, 'triangle', v, true); [784, 1175].forEach((f, i) => tone(t + 0.1 + i * 0.09, f, f, 0.3, 'square', 0.07, true)); },
    // El obturador se abre y se cierra, y el flash se recarga.
    foto: (t) => { hiss(t, 5000, 0.035, 1); hiss(t + 0.09, 3200, 0.06, 0.9); tone(t + 0.09, 260, 90, 0.05, 'square', 0.12); tone(t + 0.18, 1800, 5200, 0.55, 'sine', 0.025); },
    choir: (t) => { for (const f of [220, 277, 330, 440, 554]) { tone(t, f, f * 1.005, 3.2, 'triangle', 0.09, true); tone(t, f * 1.01, f, 3.2, 'sawtooth', 0.02, true); } },
    logo: (t) => {
      [392, 494, 587, 784, 740, 880].forEach((f, i) => { tone(t + i * 0.11, f, f, 0.22, 'square', 0.1, true); tone(t + i * 0.11, f / 2, f / 2, 0.22, 'triangle', 0.12); });
      for (const f of [294, 392, 494, 587, 988]) tone(t + 0.72, f, f, 1.5, 'sawtooth', 0.06, true);
      hiss(t + 0.72, 7000, 0.9, 0.25);
    },
  };
  // Relleno de las frases hasta que llegue el audio de verdad. No imita el habla. Todas las de Sasel comparten un trueno con acorde y la de Phil una sintonía de empresa.
  const heaven = (t) => { hiss(t, 1800, 0.12, 0.25); hiss(t + 0.03, 320, 0.9, 0.45, 0.4); tone(t, 80, 34, 0.7, 'sine', 0.14); for (const f of [220, 330, 440]) tone(t + 0.05, f, f, 1.1, 'triangle', 0.05, true); };
  const chime = (t) => [587, 880, 1175].forEach((f, i) => tone(t + i * 0.09, f, f, 0.45, 'sine', 0.1, true));
  // Música original. Cada pista son 32 semicorcheas, en semitonos sobre la tónica, y `_` es silencio. En `drum`, `k` es bombo, `s` caja y `h` charles.
  const _ = null;
  const SONGS = {
    menu: { bpm: 112, root: 220, lead: [0, _, 3, _, 7, _, 10, _, 12, _, 10, _, 7, _, 3, _, -2, _, 2, _, 5, _, 8, _, 10, _, 8, _, 5, _, 2, _], bass: [0, _, _, 0, _, _, 0, _, 3, _, _, 3, _, _, 3, _, -4, _, _, -4, _, _, -4, _, -2, _, _, -2, _, _, -2, _], drum: 'k...s...k.k.s...' },
    prensa: { bpm: 148, root: 220, lead: [0, _, 0, 3, _, 5, _, 7, _, 7, _, 5, 3, _, 5, _, 0, _, 0, 3, _, 5, _, 10, _, 8, _, 7, 5, _, 3, _], bass: [0, 0, _, 0, 0, _, 0, _, -4, -4, _, -4, -4, _, -4, _, -2, -2, _, -2, -2, _, -2, _, 0, 0, _, 0, 3, _, 5, _], drum: 'k.h.s.h.k.k.s.hh' },
    consola: { bpm: 156, root: 196, lead: [12, _, 11, _, 7, _, 3, _, 12, _, 11, _, 7, _, 8, _, 14, _, 12, _, 8, _, 5, _, 7, 8, 7, 5, 3, _, 2, _], bass: [0, _, 0, 0, _, 0, _, 0, 0, _, 0, 0, _, 0, _, 0, 5, _, 5, 5, _, 5, _, 5, 7, _, 7, 7, _, 7, _, 7], drum: 'k.k.s..kk.k.s.s.' },
    gala: { bpm: 164, root: 233, lead: [0, 4, 7, 12, 7, 4, 0, _, 2, 5, 9, 14, 9, 5, 2, _, 3, 7, 10, 15, 10, 7, 3, _, 14, _, 12, _, 11, _, 7, _], bass: [0, _, 0, _, 0, _, 0, _, 2, _, 2, _, 2, _, 2, _, 3, _, 3, _, 3, _, 3, _, 7, _, 7, _, 7, _, 7, _], drum: 'k.h.s.h.k.h.s.ks' },
  };
  const LOOP = 128;
  const steps = (s) => 60 / s.bpm / 4;
  const song = (s) => {
    // Dos vueltas seguidas. Se guarda la segunda, que ya arrastra el eco de la primera y empalma sin corte.
    const step = steps(s), n = (semi) => 2 ** (semi / 12);
    for (let i = 0; i < LOOP * 2; i++) {
      const t = i * step, k = i % 32, l = s.lead[k], b = s.bass[k], d = s.drum[i % 16], f = s.root * (Math.floor(i / 64) % 2 ? 2 : 1);
      if (l !== _) tone(t, f * n(l), f * n(l), step * 1.8, 'square', 0.034, true);
      if (b !== _) tone(t, (s.root / 4) * n(b), (s.root / 4) * n(b), step * 1.6, 'triangle', 0.17);
      if (d === 'k') tone(t, 150, 40, 0.12, 'sine', 0.3); if (d === 's') hiss(t, 2400, 0.12, 0.24); if (d === 'h') hiss(t, 8000, 0.04, 0.12);
    }
  };
  async function render(seconds, play) {
    ac = new OfflineAudioContext(1, Math.ceil(seconds * SR), SR);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000;
    out = ac.createGain(); out.connect(lp).connect(ac.destination);
    echo = ac.createDelay(1); echo.delayTime.value = 0.16;
    const fb = ac.createGain(), wet = ac.createGain(); fb.gain.value = 0.32; wet.gain.value = 0.28;
    // El retardo se realimenta atenuado para repetir el eco.
    echo.connect(fb).connect(echo); echo.connect(wet).connect(out);
    noise = ac.createBuffer(1, SR / 2, SR); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    play(); return (await ac.startRendering()).getChannelData(0);
  }
  const pack = (x, gain) => {
    const b = new Uint8Array(x.length * 2), v = new DataView(b.buffer); x.forEach((s, i) => v.setInt16(i * 2, Math.max(-1, Math.min(1, s * gain)) * 32767, true));
    let t = ''; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(t);
  };
  const res = { SR, fx: {}, voces: {}, musica: {} };
  const short = [...Object.entries(FX).map(([k, f]) => ['fx', k, f]), ...quotes.map((id) => ['voces', id, id.startsWith('phil') ? chime : heaven])];
  const done = new Map();
  for (const [dir, k, f] of short) if (wanted === null || !wanted[dir].includes(k)) {
    // Recorta el silencio final de cada efecto.
    if (!done.has(f)) { const x = await render(8, () => f(0.002)); let end = x.length; while (end > 1 && Math.abs(x[end - 1]) < 0.002) end--; done.set(f, pack(x.subarray(0, end), 0.6)); }
    res[dir][k] = done.get(f);
  }
  for (const [k, s] of Object.entries(SONGS)) if (wanted === null || !wanted.musica.includes(k)) {
    const len = LOOP * steps(s), x = (await render(len * 2, () => song(s))).subarray(Math.round(len * SR)), peak = x.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
    res.musica[k] = pack(x, 0.9 / peak); console.log(`${k}: pico ${peak.toFixed(2)}`);
  }
  return res;
}
/** Cabecera WAV mono de 16 bits seguida de las muestras. */
function wav(pcm, sr) {
  const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40); return Buffer.concat([h, pcm]);
}
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' }), p = await br.newPage(); p.on('console', (m) => console.log(m.text()));
const names = (dir) => readdirSync(root + dir).map((f) => f.replace(/\.[^.]+$/, ''));
const res = await p.evaluate(synth, { wanted: all ? null : { fx: names('fx'), voces: names('voces'), musica: names('musica') }, quotes }); await br.close();
for (const dir of ['fx', 'voces', 'musica']) for (const [k, b64] of Object.entries(res[dir])) { writeFileSync(`${root}${dir}/${k}.wav`, wav(Buffer.from(b64, 'base64'), res.SR)); console.log(`${dir}/${k}.wav`); }
