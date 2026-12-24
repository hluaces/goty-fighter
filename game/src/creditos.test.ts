import { expect, test } from 'bun:test';
import { readdirSync } from 'node:fs';
import list from '../audio/creditos.json';
const entries = list as { uso: string; titulo: string; autor: string; licencia: string; licenciaUrl: string; url: string; cambios: string; ficheros?: string[] }[];
const files = ['fx', 'musica', 'voces'].flatMap((dir) => readdirSync(new URL(`../audio/${dir}`, import.meta.url)).map((f) => `${dir}/${f.replace(/\.[^.]+$/, '')}`));
const covered = entries.flatMap((e) => e.ficheros ?? []);

test('cada fichero de sonido tiene su crédito', () => {
  expect([...new Set(files)].filter((f) => !covered.includes(f))).toEqual([]);
});
test('ningún crédito cita un sonido que ya no existe', () => {
  expect(covered.filter((f) => !files.includes(f))).toEqual([]);
});
test('cada crédito trae uso, título, autor y cambios, y solo dos van sin licencia', () => {
  for (const e of entries) for (const k of ['uso', 'titulo', 'autor', 'cambios'] as const) expect(e[k], `${e.titulo}: ${k}`).toBeTruthy();
  expect(entries.filter((e) => !e.licencia).map((e) => e.autor)).toEqual(['Capcom', 'Sasel']);
});
