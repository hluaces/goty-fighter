import type { PhaseId } from './core/config';
import { hero } from './heroes';
/** Frases de Sasel y el coro que acompaña a Phil. `id` es el nombre de su fichero en audio/voces. */
export const QUOTES = {
  phil: [{ id: 'phil-aleluya', text: '¡¡AAAALELUYA!!' }],
  saselEntra: [{ id: 'sasel-saludo', text: 'HOA, MU BUENA SEÑORE' }, { id: 'sasel-comer', text: 'A COMER' }],
  saselIra: [{ id: 'sasel-fuera', text: '¡¡FUERA DE MI VISTA!!' }],
  saselRemata: [{ id: 'sasel-ladron', text: '¡¡LADRÓN!! ¡¡LADRÓN!!' }],
};
/** Titular de entrega de premios para quien pierde. El nombre va aparte porque se anuncia después. */
export const casualAward = () => `EL PREMIO AL ${hero().casual} ES PARA...`;
/** Lo que dice el presentador en la gala. Parodia de cualquier entrega de premios, sin citas de nadie. */
export const HOST = {
  premiere: ['WORLD PREMIERE', 'Y AHORA, 14 ANUNCIOS', 'OTRO TRÁILER SIN FECHA', 'VOLVEMOS TRAS ESTA PRIMICIA'],
  finale: ['TE QUEDAN 30 SEGUNDOS DE DISCURSO', 'DALE LAS GRACIAS A TODOS, PERO RÁPIDO'],
};
/** Lo que dice Luengazo del PC del bonus, destruido o no. */
export const PC = { smashed: 'AHORA CORRE IGUAL.', standing: 'SIGUE A 0.5 FPS. NI SE HA NOTADO.' };
/** Villano de cada fase y lo que dice si se acaba el tiempo. */
export const VILLAINS: Record<PhaseId, { name: string; lose: string[] }> = {
  prensa: {
    name: 'EL DIRECTOR',
    lose: ['MI ANÁLISIS ES INDEPENDIENTE. MI MALETÍN, TAMBIÉN.', 'LE DOY UN 9 A TU DERROTA. PULE LO JUSTO.', 'VUELVE CUANDO TENGAS CÓDIGO DE PRENSA.', 'YA TENÍA ESCRITA TU DERROTA. SOLO FALTABA EL EMBARGO.', 'TU PODCAST NO SALE NI EN LAS CARTAS AL DIRECTOR.'],
  },
  consola: {
    name: 'EL COMERCIAL',
    lose: ['EL LECTOR SE VENDE APARTE. TU DIGNIDAD TAMBIÉN.', 'HAS PERDIDO A 60 FPS ESTABLES. DE NADA.', 'TE VENDO LA REVANCHA REMASTERIZADA POR 79,99 €.', '¿QUIERES UN REMAKE DE TU DERROTA?', 'CON LA GARANTÍA EXTENDIDA HABRÍAS DURADO DOS GOLPES MÁS.'],
  },
  remake: {
    name: 'LA ENVIDIOSA',
    lose: ['TU DERROTA SALE EN 2031. EN TRES EDICIONES.', 'TE ANUNCIO EL REMAKE DE ESTA PALIZA.', 'CON MI TARJETA HABRÍAS PERDIDO A MÁS FOTOGRAMAS.', 'LA MITAD DE TUS GOLPES LOS HE GENERADO YO.', 'LOS CHIPS SE QUEDAN AQUÍ. LA REVANCHA, +10 €.'],
  },
  gala: {
    name: 'OJOS POCHOS',
    lose: ['SE TE ACABÓ EL DISCURSO. PASAMOS A PUBLICIDAD.', 'EL PREMIO SE QUEDA AQUÍ. LOS ANUNCIOS TE LOS LLEVAS TODOS.', 'TU CATEGORÍA SE ENTREGÓ FUERA DE CÁMARA.', 'GRACIAS POR VENIR. NOS VEMOS EL AÑO QUE VIENE, CON MÁS TRÁILERES.'],
  },
};
/** Lo que grita el ofendidito. */
export const SHOUTS = ['¡WOKE!', '¡RATIO!', '¡CANCELADO!', '¡BOICOT!', '¡POSTUREO!', 'HILO 1/47', '¡GO BROKE!', '¡DEVOLUCIÓN!', '¡FUNADO!'];
/** Los demás del servidor. Cada uno con su motivo para no estar disponible. */
export const ROSTER: { name: string; why: string }[] = [
  { name: 'MAGORULES', why: 'Disponible en 48 cuotas con intereses' },
  { name: 'MORDISKO', why: 'Sigue debatiendo los términos de uso' },
  { name: 'SIMBILLA', why: 'Lo está comprando en Turquía, que sale 8 € más barato' },
  { name: 'MAMEL', why: 'Cuando construya su casa podrá jugarse' },
  { name: 'DEBEJOTA', why: 'Su PC de mierda no corre este juego' },
  { name: 'EDUARDO', why: 'No ha respondido cuando le pedimos que viniera a grabar' },
  { name: 'TONOGUNDIN', why: 'Bajo embargo hasta que salga su review' },
  { name: 'OSCARMLAGE', why: '¿Xbox sí o no? Aún sin respuesta' },
  { name: '???', why: '' },
];
export const LOCKED = ['COMING SOON', 'UNLOCK FOR 59 €', 'EXCLUSIVO TEMPORAL DE PS5', 'INCLUIDO EN ABELLA PASS ULTIMATE', 'DÍA 1 EN GAME PASS (2031)', 'SOLO EN LA EDICIÓN COLECCIONISTA', 'REMASTER EN CAMINO: 79,99 €', 'NO DISPONIBLE EN TU BARRIO'];
