import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
/** Rutas relativas, para que funcione en una subcarpeta como la de GitHub Pages. */
export default defineConfig({ base: './', define: { __VERSION__: JSON.stringify(version) } });
