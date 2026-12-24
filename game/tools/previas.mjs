/** Dibuja `public/r/0.jpg` a `6.jpg`, la imagen que enseña Discord para cada nota. Se lanza a mano con `bun tools/previas.mjs` si cambian los niveles. */
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { hero } from '../src/heroes';
import { SCORES } from '../src/share';
import { FONT, GRADE_COLORS } from '../src/theme';
const root = new URL('../public/', import.meta.url), { faces, levels, name } = hero(); mkdirSync(new URL('r/', root), { recursive: true });
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' }), p = await b.newPage({ viewport: { width: 1200, height: 630 } });
for (const [n, score] of SCORES.entries()) {
  const face = readFileSync(new URL(`art/hd/${n < 2 ? faces.lose : faces.win[n % faces.win.length]}.webp`, root)).toString('base64');
  await p.setContent(`<style>*{box-sizing:border-box}body{margin:0;width:1200px;height:630px;overflow:hidden;position:relative;color:#fff;font-family:${FONT};text-align:center;background:repeating-conic-gradient(from 0deg at 240px 290px,#ffffff12 0 15deg,transparent 0 30deg) ${n < 2 ? '#4a0d14' : '#0b2a5c'}}
    div{position:absolute;-webkit-text-stroke:12px #000;paint-order:stroke fill;line-height:1.05}img{position:absolute;left:0;bottom:94px;width:490px;height:510px;object-fit:contain;object-position:bottom}</style>
    <img src="data:image/webp;base64,${face}"><div style="left:480px;width:700px;top:18px;font-size:92px;font-style:italic;color:#ffb21a">GOTY FIGHTER</div>
    <div style="left:480px;width:700px;top:128px;font-size:38px;color:#cfd6e6">NOTA FINAL</div><div style="left:480px;width:700px;top:165px;font-size:200px;color:${GRADE_COLORS[n]};transform:rotate(-4deg)">${score}</div>
    <div style="left:490px;width:680px;top:395px;height:135px;font-size:58px;color:${GRADE_COLORS[n]};display:flex;align-items:center;justify-content:center;text-wrap:balance">${levels[n]}</div>
    <div style="left:0;width:1200px;bottom:0;height:94px;background:#000000e0;border-top:4px solid #fff;-webkit-text-stroke:0;display:flex;align-items:center;justify-content:space-around;font-size:46px"><span style="color:#ffd54a">${name}</span><span>¿LO SUPERAS?</span></div>`);
  await p.evaluate(() => document.images[0].decode()); await p.screenshot({ path: new URL(`r/${n}.jpg`, root).pathname, type: 'jpeg', quality: 86 });
}
await b.close();
