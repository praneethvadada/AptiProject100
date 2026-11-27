// A very small headless-Chrome driver for checking screens (the app's service worker needs a real browser).
// Needs Node 22+ and Google Chrome; set CHROME to its path if it is not in the usual place.
//
//   const open = require('./screen-driver');
//   const page = await open('/tmp/profile-a');                      // phone size; a throwaway profile folder
//   await page.goto('http://127.0.0.1:13000/signin');
//   await page.type('input[type=tel]', '9000000001'); await page.click('Send code', 'button');
//   console.log(await page.sees('Enter the code'), page.logs);      // logs: page exceptions and console errors
//   await page.shot('/tmp/signin.png', true); await page.close();
const { spawn } = require('child_process'), fs = require('fs'), path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME = process.env.CHROME || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');

module.exports = async function open(dir, view = { width: 390, height: 844, mobile: true }) {
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(dir, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
  const [port, wsPath] = fs.readFileSync(portFile, 'utf8').trim().split('\n');
  const ws = new WebSocket(`ws://127.0.0.1:${port}${wsPath}`);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0; const pending = new Map(), logs = [];
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
    const i = ++id; const t = setTimeout(() => { pending.delete(i); no(new Error(`no reply to ${method}`)); }, 30000);
    pending.set(i, { ok: (v) => { clearTimeout(t); ok(v); }, no: (e) => { clearTimeout(t); no(e); } }); ws.send(JSON.stringify({ id: i, method, params, sessionId }));
  });
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) { const p = pending.get(d.id); pending.delete(d.id); if (p) d.error ? p.no(new Error(d.error.message)) : p.ok(d.result); return; }
    if (d.method === 'Runtime.exceptionThrown') logs.push(`exception: ${d.params.exceptionDetails.exception?.description?.slice(0, 300)}`);
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') logs.push(`console: ${d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 300)}`);
  };
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId: page } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Page.enable', {}, page); await send('Runtime.enable', {}, page);
  await send('Emulation.setDeviceMetricsOverride', { ...view, deviceScaleFactor: 1 }, page);
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, page);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'evaluate failed');
    return r.result.value;
  };
  const until = async (expression, ms = 15000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { try { const v = await evaluate(expression); if (v) return v; } catch { /* page changing */ } await sleep(250); }
    return false;
  };
  const q = JSON.stringify;
  const find = (label, selector) => `[...document.querySelectorAll(${q(selector)})].find((e) => e.innerText.trim().includes(${q(label)}) && !e.disabled)`;
  return {
    sleep, evaluate, until, logs,
    send: (method, params) => send(method, params, page),            // any DevTools call on the page (offline: Network.*)
    browser: (method, params) => send(method, params),
    goto: async (url) => { await send('Page.navigate', { url }, page); await sleep(700); await until("document.readyState === 'complete'"); await sleep(600); },
    text: () => evaluate('document.body.innerText'),
    sees: (s, ms) => until(`document.body.innerText.includes(${q(s)})`, ms),
    click: async (label, selector = 'button, a, label') => {
      if (!(await until(`(() => { const el = ${find(label, selector)}; if (!el) return false; el.click(); return true; })()`))) throw new Error(`nothing to click: ${label}`);
      await sleep(500);
    },
    // A real mouse click, which the page treats as the person's own (full screen needs that).
    tap: async (label, selector = 'button, a') => {
      const at = await until(`(() => { const el = ${find(label, selector)}; if (!el) return false; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      if (!at) throw new Error(`nothing to tap: ${label}`);
      for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 }, page);
      await sleep(500);
    },
    type: async (selector, value) => { await until(`!!document.querySelector(${q(selector)})`); await evaluate(`document.querySelector(${q(selector)}).focus()`); for (const c of value) { await send('Input.insertText', { text: c }, page); await sleep(60); } },
    shot: async (file, full) => {
      const height = full ? Math.min(2200, await evaluate('document.documentElement.scrollHeight')) : null;
      const r = await send('Page.captureScreenshot', { format: 'png', ...(full ? { captureBeyondViewport: true, clip: { x: 0, y: 0, width: view.width, height, scale: 1 } } : {}) }, page);
      fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
    },
    close: async () => { try { await send('Browser.close'); } catch { /* closing */ } proc.kill(); },
  };
};
