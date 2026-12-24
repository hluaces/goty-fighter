# Sonidos del juego

- `fx/`: un fichero por efecto.
- `voces/`: una frase de Sasel por fichero y el aleluya de Tito Phil. En `sasel-saludo` y `sasel-comer` suena un trueno de relleno hasta que se ponga el audio de verdad.
- `musica/`: un fichero por pista. Se repite en bucle.

## Cambiar un sonido

1. Copie el fichero nuevo en la carpeta con el mismo nombre. Vale `wav`, `mp3`, `ogg`, `opus`, `m4a` o `flac`.
2. Si la extensión es distinta, deje el `wav` antiguo. Suena el nuevo, y el `wav` queda de reserva para los navegadores que no lean ese formato.
3. Compile otra vez con `npm run build`.

Las versiones antiguas de Safari no leen `opus` ni `ogg`. Use `mp3` o `m4a` si quiere que el sonido nuevo se oiga en todos los móviles.

## Créditos en el juego

La pantalla de créditos lee `creditos.json`. En `ficheros` van los sonidos que cubre cada entrada. `bun test src` falla si un sonido no tiene crédito.

## Variantes

Un efecto puede tener varias versiones: `whiff`, `whiff_2`, `whiff_3`. El juego sortea una cada vez y no repite la última. Para añadir otra, use el número siguiente.

## Volumen

`mezcla.json` guarda el volumen general de `fx`, `voces` y `musica`. En `ajustes` se corrige un sonido suelto, por ejemplo `{ "musica/gala": 0.7, "fx/jab": 1.2 }`.

## Música

Toda la música se repite en bucle, también las sintonías cortas de `victoria` y `derrota`.

| Fichero | Dónde suena |
|---|---|
| `menu` | Cualquier pantalla sin pista propia |
| `titulo` | La pantalla del título |
| `seleccion`, `porra`, `victoria`, `derrota`, `resultado` | Esa pantalla. No existen de serie |
| `prensa`, `consola`, `remake` | Fases 1, 2 y 3 |
| `gala` | Fase secreta |

## Efectos

| Fichero | Cuándo suena |
|---|---|
| `jab`, `cross`, `hook`, `slap` | Los tres golpes de la cadena y el bofetón |
| `whiff`, `jump` | Golpe lanzado y salto |
| `shoryu` | El gancho ascendente de Luengazo. Si toca, suenan además `hook` y `burst` |
| `ko` | KO |
| `orb`, `orbhit`, `burst` | El orbe sale, toca a un enemigo y revienta el sello |
| `stamp`, `goty`, `ultragoty` | Sube la nota del sello. `stamp` suena más agudo con cada nota |
| `warn` | Va a entrar un obstáculo por la izquierda |
| `mando`, `shout` | La pipera lanza un mando y el ofendidito grita. `mando` suena también con los tiros de los especiales |
| `especial` | Entra el enemigo especial de la fase |
| `pickup` | Luengazo coge un objeto. Con POBRE PASS suena más grave |
| `recoger` | Un objeto recogido, más breve que `pickup` |
| `listo` | La barra de Tito Phil está llena |
| `thrown`, `clang`, `hurt` | Algo se estampa, un golpe bloqueado y Luengazo recibe |
| `segment`, `super`, `thunder`, `choir` | Se rompe un tramo, Tito Phil, rayos de Sasel y barra de Sasel llena |
| `avion` | El vuelo sobre el mapa, de unos 2,6 s |
| `medalla` | Se estampa la nota de la fase, si no es 0/10, GOTY ni ULTRAGOTY |
| `foto` | Aparece la tarjeta de la partida |
| `ok`, `move`, `error`, `logo` | Menús y logo de arranque |

`sfx(nombre, tono, wet)` admite `wet` de 0 a 1, que añade sala, graves y volumen.

`node tools/sintetizar.mjs` crea los que falten. Con `--todo` regenera todos y borra los cambios hechos sobre los `wav`.
