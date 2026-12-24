# GOTY FIGHTER

Juego web de peleas hecho con Phaser 4, TypeScript y Vite.

## Desarrollo

```sh
cd game
npm ci
npm run dev      # servidor de desarrollo
bun test src     # reglas del juego
npm run build
npm run smoke    # partidas completas en Chrome, necesita la compilación anterior
```

## Publicar una versión

1. Suba los cambios a `main`. Use `fix: ` para un arreglo y `feat: ` para una novedad.
2. GitHub abre o actualiza una PR con la versión nueva y su lista de cambios.
3. Fusione esa PR cuando quiera publicar. Se crean la etiqueta y la release, y el juego se publica en GitHub Pages.

Para publicar `main` a mano sin versión nueva, abra la pestaña Actions y use Release > Run workflow.
