// KataGo worker：第一次请求时下载引擎和网络；按任务返回着法或死子。
// 协议（经 AIClient，cancelByMessage）：{ id, position: GoTask, level } → { id, move } | { id, error }；{ id, cancel: true } → 停止该搜索。
// 下载引擎期间每秒最多回一次 { id, alive: true }，让 AIClient 只在没有进展时才超时。
import type { Level } from '../board-common/types';
import type { GoTask } from './goAI';
import { deadFromOwnership, moveQuery, ownershipQuery, pickMove } from './katagoQuery';
import { fetchBytes } from '../board-common/download';
import { startSession, type EmscriptenFactory, type KataGoSession } from './katagoSession';

const scope = self as unknown as {
  onmessage: ((e: { data: unknown }) => void) | null;
  postMessage(m: unknown): void;
  location: { origin: string };
};

let session: Promise<KataGoSession> | null = null;
let currentId = 0; // 最近一个请求，保活消息报给它
let lastAlive = 0;

function alive() {
  const now = Date.now();
  if (now - lastAlive < 1000) return;
  lastAlive = now;
  scope.postMessage({ id: currentId, alive: true });
}

async function load(): Promise<KataGoSession> {
  const base = new URL(`${import.meta.env.BASE_URL}katago/`, scope.location.origin);
  const [factory, wasm, model] = await Promise.all([
    import(/* @vite-ignore */ new URL('katago.js', base).href).then(m => m.default as EmscriptenFactory),
    fetchBytes(new URL('katago.wasm', base), alive),
    fetchBytes(new URL('g170-b6c96.bin.gz', base), alive),
  ]);
  return startSession(factory, model, 2, wasm);
}

scope.onmessage = async ({ data }) => {
  const msg = data as { id: number; cancel?: boolean; position?: GoTask; level?: Level };
  const id = String(msg.id);
  if (msg.cancel) {
    session?.then(s => s.terminate(id)).catch(() => {});
    return;
  }
  currentId = msg.id;
  try {
    // 加载失败（如网络中断）时清掉缓存，下次请求重试
    session ??= load().catch(e => { session = null; throw e; });
    const s = await session;
    const { task, position } = msg.position!;
    if (task === 'move') {
      const res = await s.analyze(moveQuery(id, position, msg.level!));
      scope.postMessage({ id: msg.id, move: pickMove(res, position, msg.level!, Math.random) });
    } else {
      const res = await s.analyze(ownershipQuery(id, position));
      scope.postMessage({ id: msg.id, move: deadFromOwnership(position, res.ownership ?? []) });
    }
  } catch (e) {
    scope.postMessage({ id: msg.id, error: e instanceof Error ? e.message : String(e) });
  }
};
