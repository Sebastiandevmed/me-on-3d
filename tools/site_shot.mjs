#!/usr/bin/env node
// Captura real de un sitio en vivo para los mockups de proyectos: escritorio 1600x979 y celular
// 390x689 @2x (misma proporcion que los mockups existentes). Oculta los elementos que se le pasen
// en OCULTAR (selectores CSS separados por coma), por ejemplo el boton flotante de WhatsApp.
//
// CSS='...' agrega reglas extra.
// Uso: OCULTAR='.sf-whatsapp-float' node tools/site_shot.mjs https://selectivafit.shop selectiva
// Salida: generated/mockups/<nombre>-desktop-real.png y <nombre>-movil-real.png
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'generated', 'mockups'); mkdirSync(OUT, { recursive: true });
const [URL_, NOMBRE] = process.argv.slice(2);
if (!URL_ || !NOMBRE) { console.error('uso: node tools/site_shot.mjs <url> <nombre>'); process.exit(1); }
const OCULTAR = process.env.OCULTAR || '';
const CSS = process.env.CSS || ''; // CSS extra, p. ej. para forzar animaciones de entrada
const DBG = 9361;
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${DBG}`, `--user-data-dir=${tmpdir()}/me3d-siteshot`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
process.on('exit', () => { try { chrome.kill(); } catch {} });
let target = null;
for (let i = 0; i < 40 && !target; i++) { await sleep(250); try { const l = await (await fetch(`http://127.0.0.1:${DBG}/json`)).json(); target = l.find((p) => p.type === 'page'); } catch {} }
const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0; const pending = {};
const send = (m, p = {}) => new Promise((r) => { const i = ++id; pending[i] = r; ws.send(JSON.stringify({ id: i, method: m, params: p })); });
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending[d.id]) { pending[d.id](d); delete pending[d.id]; } };
await new Promise((r) => (ws.onopen = r));
await send('Page.enable'); await send('Runtime.enable');
const ev = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true })).result?.result?.value;
const css = (OCULTAR ? OCULTAR + '{display:none!important}' : '') + CSS;
const ocultar = () => css && ev(`(() => { const s = document.createElement('style'); s.textContent = ${JSON.stringify(css)}; document.head.appendChild(s); return 1; })()`);

async function captura(w, h, dsf, movil, sufijo) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dsf, mobile: movil });
  await send('Emulation.setUserAgentOverride', { userAgent: movil
    ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
    : 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' });
  await send('Page.navigate', { url: URL_ });
  for (let i = 0; i < 40; i++) { await sleep(500); if (await ev('document.readyState') === 'complete') break; }
  await sleep(4000); await ocultar(); await sleep(500);
  const r = await send('Page.captureScreenshot', { format: 'png' });
  const f = `${OUT}/${NOMBRE}-${sufijo}-real.png`;
  writeFileSync(f, Buffer.from(r.result.data, 'base64'));
  console.log(f);
}
await captura(1600, 979, 1, false, 'desktop');
await captura(390, 689, 2, true, 'movil');
process.exit(0);
