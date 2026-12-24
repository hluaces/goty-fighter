import Phaser from 'phaser';
import { W, H } from './ui';
import { G } from './state';
import { GALA } from './core/config';
import { audio } from './sfx';
import { setupGamepad } from './mando';
import { setupScreen } from './pantalla';
import { setupSound } from './sonido';
import { Intro } from './scenes/intro';
import { Credits } from './scenes/credits';
import { Select } from './scenes/select';
import { Porra } from './scenes/porra';
import { Fight } from './scenes/fight';
import { Summon } from './scenes/summon';
import { Victory } from './scenes/victory';
import { Rival } from './scenes/rival';
import { Result } from './scenes/result';
setupGamepad();
// Con el suavizado del lienzo, Chrome con NVIDIA en Linux pierde a ratos parte del dibujo, como el marcador. Las imágenes se suavizan igual.
const game = new Phaser.Game({ type: Phaser.AUTO, antialiasGL: false, parent: 'g', dom: { createContainer: true }, width: W, height: H, backgroundColor: '#101018', audio: { noAudio: true }, scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH }, scene: [Intro, Credits, Select, Porra, Fight, Summon, Victory, Rival, Result] });
if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { bonus: { game, G, GALA } });
// Safari solo desbloquea el sonido al soltar el dedo, no al apoyarlo.
for (const e of ['pointerup', 'touchend', 'keydown']) window.addEventListener(e, () => audio());
setupScreen(game, setupSound(), () => game.scene.isActive('fight') || game.scene.isActive('summon'));
