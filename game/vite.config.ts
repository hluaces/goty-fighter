import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { hero } from './src/heroes';
import { SCORES } from './src/share';
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const TEMPLATE = 'r/nota/index.html';
/** Genera de `r/0/` a `r/6/` con la plantilla. Cada nota necesita su página porque Discord lee el título y la imagen del HTML sin ejecutar nada. */
const pages: Plugin = {
  name: 'paginas-de-nota', apply: 'build', enforce: 'post',
  generateBundle(_, bundle) {
    const page = bundle[TEMPLATE]; if (page?.type !== 'asset') throw new Error(`Falta ${TEMPLATE}`);
    delete bundle[TEMPLATE];
    SCORES.forEach((score, n) => this.emitFile({ type: 'asset', fileName: `r/${n}/index.html`, source: String(page.source).replaceAll('__TITULO__', `${score}: ${hero().levels[n]}`).replaceAll('__NOTA__', String(n)) }));
  },
};
/** Rutas relativas, para que funcione en una subcarpeta como la de GitHub Pages. */
export default defineConfig({ base: './', define: { __VERSION__: JSON.stringify(version) }, plugins: [pages], build: { rolldownOptions: { input: ['index.html', TEMPLATE] } } });
