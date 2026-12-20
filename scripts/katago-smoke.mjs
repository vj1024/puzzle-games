// KataGo WASM 冒烟测试：在 Node 中加载 public/katago/ 的产物并检查基本查询、maxTime 和 terminate。
// 用法：npm run smoke:katago
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = new URL('../public/katago/', import.meta.url);
const factory = (await import(new URL('katago.js', dir).href)).default;
const model = readFileSync(fileURLToPath(new URL('g170-b6c96.bin.gz', dir)));
const cfg = ['logToStderr = true', 'reportAnalysisWinratesAs = BLACK', 'numSearchThreads = 1', 'nnMaxBatchSize = 1',
  'numAnalysisThreads = 1'].join('\n') + '\n';

const waiters = new Map();
const errors = [];
const t0 = performance.now();
const mod = await factory({
  arguments: ['analysis', '-config', '/engine.cfg', '-model', '/model.bin.gz'],
  preRun: [m => { m.FS.writeFile('/engine.cfg', cfg); m.FS.writeFile('/model.bin.gz', model); }],
  print: line => { if (line.startsWith('{')) { const r = JSON.parse(line); waiters.get(r.id)?.(r); } },
  printErr: line => { if (/error|exception|failed/i.test(line)) errors.push(line); },
});
const send = q => mod.ccall('katago_input', null, ['string'], [JSON.stringify(q)]);
const query = q => new Promise(res => { waiters.set(q.id, res); send(q); });
const base = size => ({ rules: 'chinese', komi: 7.5, boardXSize: size, boardYSize: size, moves: [] });

let failed = 0;
function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} — ${detail}`);
  if (!ok) failed++;
}

let t = performance.now();
let r = await query({ ...base(9), id: 'p9', maxVisits: 1, includePolicy: true, includeOwnership: true });
check('9 路策略与归属', r.policy?.length === 82 && r.ownership?.length === 81,
  `policy ${r.policy?.length}, ownership ${r.ownership?.length}, ${(performance.now() - t).toFixed(0)} ms（含加载，进程启动后 ${(performance.now() - t0).toFixed(0)} ms）`);

t = performance.now();
r = await query({ ...base(19), id: 'v50', maxVisits: 50 });
check('19 路 50 次访问', /^([A-HJ-T]([1-9]|1[0-9])|pass)$/.test(r.moveInfos?.[0]?.move ?? ''),
  `best ${r.moveInfos?.[0]?.move}, ${(performance.now() - t).toFixed(0)} ms`);

t = performance.now();
r = await query({ ...base(19), id: 'mt', maxVisits: 5000, overrideSettings: { maxTime: 0.5 } });
const mt = performance.now() - t;
check('maxTime 0.5 s 生效', mt < 1000, `${mt.toFixed(0)} ms, visits ${r.rootInfo?.visits}`);

t = performance.now();
const long = query({ ...base(19), id: 'long', maxVisits: 5000 });
setTimeout(() => send({ id: 'stop', action: 'terminate', terminateId: 'long' }), 300);
r = await Promise.race([long, new Promise(res => setTimeout(() => res(null), 1000 + 300))]);
check('terminate 停止搜索', r !== null, r ? `${(performance.now() - t).toFixed(0)} ms, visits ${r.rootInfo?.visits}` : '1.3 s 内没有返回');

if (errors.length) console.log('stderr:', errors.slice(0, 3).join(' | '));
process.exit(failed ? 1 : 0);
