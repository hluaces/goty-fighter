import { expect, test } from 'bun:test';
import { labelsFor } from './mando';

/** Cada fila lista los rótulos de abajo, derecha, izquierda, arriba, LB, RB y el botón que salta el entrenamiento. */
const CASES: [labels: string, ids: string[]][] = [
  ['A B X Y LB RB VIEW', ['Xbox 360 Controller (XInput STANDARD GAMEPAD)', 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02fd)', '045e-028e-Microsoft X-Box 360 pad', 'xinput', 'Wireless Controller (STANDARD GAMEPAD Vendor: 2dc8 Product: 3106)', 'USB Gamepad (Vendor: 0079 Product: 0011)', '']],
  ['✕ ○ ☐ △ L1 R1 SHARE', ['Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)', '054c-05c4-Wireless Controller', '54c-5c4-Wireless Controller', 'DUALSHOCK 4 Wireless Controller Extended Gamepad', 'Wireless Controller Extended Gamepad']],
  ['✕ ○ ☐ △ L1 R1 CREATE', ['DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', '054c-0ce6-Wireless Controller', '54c-df2-Wireless Controller']],
  ['B A Y X L R −', ['Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', '057e-2009-Pro Controller', '57e-2009-Pro Controller', 'Nintendo Switch Pro Controller']],
];
for (const [labels, ids] of CASES) for (const id of ids) test(`«${id}» → ${labels}`, () => {
  const { a, b, x, y, l, r, back } = labelsFor(id); expect([a, b, x, y, l, r, back].join(' ')).toBe(labels);
});
