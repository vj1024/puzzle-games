// Fairy-Stockfish WASM 冒烟测试：在 Node 中加载 public/fairy-stockfish/ 的产物，检查 UCI、各变体与难度、stop。
// 用法：npm run smoke:fairy
const dir = new URL('../public/fairy-stockfish/', import.meta.url);
const factory = (await import(new URL('fairy-stockfish.js', dir).href)).default;

const lines = [];
let wake = () => {};
const mod = await factory({ print: l => { lines.push(l); wake(); }, printErr: l => lines.push(l) });
const send = cmd => mod.ccall('fsf_input', null, ['string'], [cmd]);
async function until(pred, ms) {
  const end = performance.now() + ms;
  for (;;) {
    const i = lines.findIndex(pred);
    if (i >= 0) return lines.splice(0, i + 1)[i];
    if (performance.now() > end) return null;
    await new Promise(r => { wake = r; setTimeout(r, 20); });
  }
}

let failed = 0;
function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} — ${detail}`);
  if (!ok) failed++;
}

send('uci');
check('uci', (await until(l => l === 'uciok', 10000)) !== null, 'uciok');

for (const variant of ['chess', 'xiangqi']) {
  send(`setoption name UCI_Variant value ${variant}`);
  for (const skill of [-20, 20]) {
    for (const movetime of [100, 2000]) {
      send(`setoption name Skill Level value ${skill}`);
      send('ucinewgame');
      send('position startpos');
      const t = performance.now();
      send(`go movetime ${movetime}`);
      const bm = await until(l => l.startsWith('bestmove'), movetime + 5000);
      const ms = performance.now() - t;
      check(`${variant} skill ${skill} movetime ${movetime}`, /^bestmove [a-z]\d+[a-z]\d+/.test(bm ?? '') && Math.abs(ms - movetime) < 300,
        `${bm}, ${ms.toFixed(0)} ms`);
    }
  }
}

send('position startpos');
const t = performance.now();
send('go infinite');
setTimeout(() => send('stop'), 300);
const bm = await until(l => l.startsWith('bestmove'), 5000);
check('stop', bm !== null && performance.now() - t < 1300, `${bm}, ${(performance.now() - t).toFixed(0)} ms`);

send('quit');
console.log(failed ? `${failed} 项失败` : '全部通过');
process.exit(failed ? 1 : 0);
