/**
 * 移动端布局检查：用 CDP 打开每个页面，量 scrollWidth 是否超过视口。
 *
 * 为什么需要它：桌面闸门只看 HTML 结构，看不出「手机上横向溢出」。
 * 分类页曾把两列网格写进内联样式，盖掉了断点，手机上直接撑破屏幕。
 *
 * 用法：
 *   npm run preview        # 另开一个终端
 *   npm run mobile         # 默认测 127.0.0.1:5188 上的 dist
 *   node tools/check-mobile.js https://worldmammals.com   # 也可以测线上
 */

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');

const BASE = (process.argv[2] || 'http://127.0.0.1:5188').replace(/\/$/, '');
const WIDTHS = [360, 390, 414];
const PORT = 9333;
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function pages() {
  // 线上用无后缀 URL，本地 dist 用 .html
  const online = /^https?:/.test(BASE) && !BASE.includes('127.0.0.1');
  const DIST = path.join(__dirname, '..', 'dist');
  const out = [];
  const walk = (dir, prefix) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) walk(path.join(dir, e.name), prefix + e.name + '/');
      else if (e.name.endsWith('.html')) out.push(prefix + e.name);
    }
  };
  walk(DIST, '');
  return out
    .filter((f) => !f.startsWith('404'))
    .map((f) => {
      let p = '/' + f;
      if (online) p = p.replace(/\.html$/, '').replace(/^\/index$/, '/');
      return p;
    });
}

const get = (p) =>
  new Promise((res, rej) => {
    http
      .get({ host: '127.0.0.1', port: PORT, path: p }, (r) => {
        let d = '';
        r.on('data', (c) => (d += c));
        r.on('end', () => res(JSON.parse(d)));
      })
      .on('error', rej);
  });

(async () => {
  const targets = pages();
  console.log(`检查 ${targets.length} 个页面 × ${WIDTHS.length} 个宽度\n`);

  const child = spawn(
    EDGE,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-proxy-server',
      '--no-first-run',
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${process.env.TEMP}\\cdp-mobile-check`,
      'about:blank'
    ],
    { stdio: 'ignore' }
  );

  let list;
  for (let i = 0; i < 40; i++) {
    try {
      list = await get('/json/list');
      if (list.length) break;
    } catch (e) {
      /* 还没起来 */
    }
    await sleep(250);
  }
  if (!list || !list.length) {
    console.error('无法连接到浏览器调试端口');
    child.kill();
    process.exit(1);
  }

  const page = list.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const send = (method, params) =>
    new Promise((res) => {
      const mid = ++id;
      pending.set(mid, res);
      ws.send(JSON.stringify({ id: mid, method, params }));
    });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m.result);
      pending.delete(m.id);
    }
  };
  await new Promise((r) => (ws.onopen = r));
  await send('Page.enable');

  const problems = [];

  for (const p of targets) {
    for (const w of WIDTHS) {
      await send('Emulation.setDeviceMetricsOverride', {
        width: w,
        height: 900,
        deviceScaleFactor: 1,
        // mobile:true 会让 Chrome 把超宽页面整体缩小去适配，
        // 溢出被藏起来。用桌面模式量，媒体查询照样按宽度生效，溢出才看得见。
        mobile: false
      });
      await send('Page.navigate', { url: BASE + p });
      await sleep(900);

      const expr = `(() => {
        const vw = window.innerWidth;
        const bad = [];
        document.querySelectorAll('*').forEach(el => {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && (r.right > vw + 1 || r.left < -1)) {
            bad.push(el.tagName.toLowerCase() + '.' + (el.className || '').toString().split(' ')[0]
              + ' [' + Math.round(r.left) + ',' + Math.round(r.right) + ']');
          }
        });
        return JSON.stringify({
          vw,
          scrollWidth: document.documentElement.scrollWidth,
          bad: bad.slice(0, 4)
        });
      })()`;
      const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
      const m = JSON.parse(r.result.value);

      if (m.scrollWidth > m.vw + 1) {
        problems.push({ p, w, msg: `横向溢出：scrollWidth ${m.scrollWidth} > 视口 ${m.vw}`, bad: m.bad });
        break;
      }
    }
  }

  ws.close();
  child.kill();

  if (problems.length) {
    console.log(`发现 ${problems.length} 个问题：\n`);
    problems.forEach((x) => {
      console.log(`  ${x.p}  @${x.w}px  ${x.msg}`);
      x.bad.forEach((b) => console.log(`      ${b}`));
    });
    process.exit(1);
  }
  console.log('移动端检查通过：没有横向溢出。');
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
