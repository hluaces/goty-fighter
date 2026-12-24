/** Reproduce los ficheros de audio/fx, audio/voces y audio/musica. El nombre del fichero, sin extensión, es el del sonido. */
import mix from '../audio/mezcla.json';
import { Bag } from './core/rng';
/** Agrupa los ficheros por nombre. Si hay varios, el WAV va el último y sirve de reserva. */
const group = (files: Record<string, string>) => {
  const by = new Map<string, string[]>(), wav = (f: string) => Number(f.endsWith('.wav'));
  for (const [path, url] of Object.entries(files).sort(([a], [b]) => wav(a) - wav(b))) { const k = path.split('/').pop()!.replace(/\.[^.]+$/, ''); by.set(k, [...(by.get(k) ?? []), url]); }
  return by;
};
// Vite cambia cada glob al compilar por un mapa de ruta a URL.
const FX = group(import.meta.glob<string>('../audio/fx/*.{wav,mp3,ogg,opus,m4a,flac}', { eager: true, query: '?url', import: 'default' }));
const SONGS = group(import.meta.glob<string>('../audio/musica/*.{wav,mp3,ogg,opus,m4a,flac}', { eager: true, query: '?url', import: 'default' }));
const VOICES = group(import.meta.glob<string>('../audio/voces/*.{wav,mp3,ogg,opus,m4a,flac}', { eager: true, query: '?url', import: 'default' }));
export type Fx = 'ko' | 'shoryu' | 'recoger' | 'jab' | 'cross' | 'hook' | 'slap' | 'whiff' | 'jump' | 'orb' | 'orbhit' | 'burst' | 'segment' | 'clang' | 'hurt' | 'thrown' | 'stamp' | 'goty' | 'ultragoty' | 'warn' | 'mando' | 'shout' | 'thunder' | 'super' | 'error' | 'ok' | 'move' | 'choir' | 'logo' | 'avion' | 'pickup' | 'listo' | 'especial' | 'medalla' | 'foto';
/** Las pistas sin fichero propio usan la de `BORROWED` o, si no tienen, `menu`. */
type Song = 'titulo' | 'seleccion' | 'porra' | 'victoria' | 'derrota' | 'resultado' | 'prensa' | 'consola' | 'bonus' | 'remake' | 'gala';
/** Pista prestada mientras no haya un fichero con el nombre de la fase. */
const BORROWED: Partial<Record<Song, Song>> = { bonus: 'consola' };
const extra = (k: string) => (mix.ajustes as Record<string, number>)[k] ?? 1;

let ac: AudioContext | undefined, master: GainNode, songBus: GainNode, muted = false;
export function audio(): AudioContext | undefined {
  try {
    if (!ac) {
      ac = new AudioContext(); master = ac.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ac.destination);
      songBus = ac.createGain(); songBus.gain.value = mix.musica; songBus.connect(master);
    }
    if (ac.state !== 'running') ac.resume().catch(() => { /* se reintenta en el próximo gesto */ });
    return ac;
  } catch { return undefined; }
}
export function toggleMute() { muted = !muted; if (audio()) master.gain.value = muted ? 0 : 1; return muted; }

/** Prueba cada fichero en orden, porque no todos los navegadores leen todos los formatos. */
async function load(c: AudioContext, files: string[]) {
  for (const url of files) try { return await c.decodeAudioData(await (await fetch(url)).arrayBuffer()); } catch { /* prueba el siguiente */ }
  throw new Error('sin formato compatible');
}
const bufs = new Map<string, AudioBuffer>(); let loading = false;
export async function loadSounds() {
  const c = audio(); if (!c || loading) return; loading = true;
  await Promise.allSettled([...FX, ...VOICES].filter(([k]) => !bufs.has(k)).map(async ([k, files]) => { bufs.set(k, await load(c, files)); }));
  loading = false;
}
/** Sonidos con variantes (`whiff`, `whiff_2`...). Se sortean sin repetir la última. */
const VARIANTS = new Map([...FX.keys()].filter((k) => FX.has(`${k}_2`)).map((k) => [k, new Bag([...FX.keys()].filter((f) => f.replace(/_\d+$/, '') === k), Math.random)]));
/** `rate` cambia el tono. `wet`, de 0 a 1, añade sala, graves y fuerza. Un sonido que falta o aún no ha cargado no suena. */
export function sfx(name: Fx, rate = 1, wet = 0) { play(VARIANTS.get(name)?.next() ?? name, mix.fx * extra(`fx/${name}`), rate, Math.min(1, Math.max(0, wet))); }
/** Frase de Sasel o de Phil, por el nombre de su fichero. */
export function quote(id: string) { hush(); voice = play(id, mix.voces * extra(`voces/${id}`)); }
let voice: AudioBufferSourceNode | undefined;
/** Corta la frase que suena, por ejemplo al saltar la escena. */
export function hush() { voice?.stop(); voice = undefined; }
function play(name: string, gain: number, rate = 1, wet = 0) {
  const c = audio(), b = bufs.get(name); if (!c || !b) return;
  const s = c.createBufferSource(), g = c.createGain(); g.gain.value = gain; s.buffer = b; s.playbackRate.value = rate; s.connect(g);
  if (wet) thicken(c, g, wet); else g.connect(master);
  s.start();
  return s;
}
/** Sala de medio segundo y limitador, compartidos por todos los golpes con `wet`. Se crean con el primero. */
let hall: { limiter: AudioNode; reverb: AudioNode } | undefined;
/** Amplitud de entrada que cubre la curva del limitador. */
const REACH = 4;
function makeHall(c: AudioContext) {
  // Hasta 0,5 deja la onda intacta. Lo que pasa de ahí se dobla y nunca llega a 0,9.
  const bend = (x: number) => Math.sign(x) * (Math.abs(x) < 0.5 ? Math.abs(x) : 0.5 + 0.4 * Math.tanh((Math.abs(x) - 0.5) / 0.4));
  const limiter = new GainNode(c, { gain: 1 / REACH }), shape = new WaveShaperNode(c, { curve: Float32Array.from({ length: 4097 }, (_, i) => bend((i / 2048 - 1) * REACH)) });
  // La sala es ruido que se apaga. El `ConvolverNode` lo usa como eco de cada golpe.
  const echo = c.createBuffer(1, c.sampleRate / 2, c.sampleRate), d = echo.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  const reverb = new ConvolverNode(c, { buffer: echo }); limiter.connect(shape).connect(master); reverb.connect(limiter);
  return { limiter, reverb };
}
function thicken(c: AudioContext, from: GainNode, wet: number) {
  hall ??= makeHall(c); from.gain.value *= 1 + 0.4 * wet;
  const low = new BiquadFilterNode(c, { type: 'lowshelf', frequency: 160, gain: 6 * wet }), send = new GainNode(c, { gain: 0.6 * wet });
  // El golpe, con los graves realzados, va al limitador y una copia va a la sala.
  from.connect(low).connect(hall.limiter); low.connect(send).connect(hall.reverb);
}

type Track = { key: string; buf: Promise<AudioBuffer> };
let song: Song | undefined, playing: { key: string; src: AudioBufferSourceNode; from: number; length: number } | undefined;
/** `left` es dónde se quedó la última pista, para seguir tras una pausa. `track` guarda solo la actual, porque una canción larga ocupa decenas de megas. */
let left = { key: '', at: 0 }, track: Track | undefined;
/** Sin `name` detiene la música. Con `resume` sigue por donde iba. */
export function music(name?: Song, resume = false) {
  const key = name && (SONGS.has(name) ? name : BORROWED[name] ?? 'menu'); song = name;
  if (playing && playing.key === key) return;
  const c = audio();
  if (playing && c) { left = { key: playing.key, at: (c.currentTime - playing.from) % playing.length }; playing.src.stop(); }
  playing = undefined; if (c && key) void start(c, name!, key, resume && left.key === key ? left.at : 0);
}
async function start(c: AudioContext, name: Song, key: string, at: number) {
  const files = SONGS.get(key); if (!files) return;
  if (track?.key !== key) track = { key, buf: load(c, files) };
  const mine = track; let buf: AudioBuffer;
  try { buf = await mine.buf; } catch { if (track === mine) track = undefined; return; }
  // Mientras cargaba se ha podido pedir otra pista.
  if (song !== name || playing || track !== mine) return;
  const src = c.createBufferSource(), g = c.createGain();
  g.gain.value = extra(`musica/${key}`); src.buffer = buf; src.loop = true; src.connect(g).connect(songBus); src.start(0, at);
  playing = { key, src, from: c.currentTime - at, length: buf.duration };
}
/** Sube la música mientras el presentador manda terminar. */
export function swellMusic(on: boolean) { const c = audio(); if (c) songBus.gain.setTargetAtTime(mix.musica * (on ? 1.9 : 1), c.currentTime, 0.2); }
export function duckMusic(on: boolean) { if (audio()) songBus.gain.value = mix.musica * (on ? 0.35 : 1); }
