/** Página de un enlace compartido. Rehace la tarjeta con el código `c` de la URL. */
import { decode } from './core/code';
import { hero } from './heroes';
import { SCORES, drawCard, num } from './share';
const box = document.querySelector<HTMLElement>('#tarjeta')!, run = decode(new URLSearchParams(location.search).get('c') ?? '');
if (!run) box.textContent = 'A este enlace le falta un trozo. La partida se ha perdido, como la dignidad pipera.';
else {
  const { faces, name, levels } = hero(), before = run.score, face = new Image(); run.settle();
  face.src = `../../art/hd/${run.gala?.won ? faces.award : run.over ? faces.lose : faces.win[0]}.webp`;
  await face.decode();
  const card = drawCard(run, before, face, false); card.setAttribute('role', 'img');
  card.setAttribute('aria-label', `${name}: ${num(run.score)} puntos. Nota final: ${SCORES[run.grade]}, ${levels[run.grade]}.`); box.replaceChildren(card);
}
