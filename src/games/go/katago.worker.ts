// KataGo worker：第一次请求时下载引擎和网络；按任务返回着法或死子。
// 协议（经 AIClient，cancelByMessage）：{ id, position: GoTask, level } → { id, move } | { id, error }；{ id, cancel: true } → 停止该搜索。
import type { Level } from '../board-common/types';
import type { GoTask } from './goAI';
import { deadFromOwnership, moveQuery, ownershipQuery, pickMove } from './katagoQuery';
import { startSession, type EmscriptenFactory, type KataGoSession } from './katagoSession';

const scope = self as unknown as {
  onmessage: ((e: { data: unknown }) => void) | null;
  postMessage(m: unknown): void;
  location: { origin: string };
};

let session: Promise<KataGoSession> | null = null;

async function load(): Promise<KataGoSession> {
  const base = new URL(`${import.meta.env.BASE_URL}katago/`, scope.location.origin);
  const [factory, model] = await Promise.all([
    import(/* @vite-ignore */ new URL('katago.js', base).href).then(m => m.default as EmscriptenFactory),
    fetch(new URL('g170-b6c96.bin.gz', base)).then(r => {
      if (!r.ok) throw new Error(`network HTTP ${r.status}`);
      return r.arrayBuffer();
    }),
  ]);
  return startSession(factory, new Uint8Array(model), 2);
}

scope.onmessage = async ({ data }) => {
  const msg = data as { id: number; cancel?: boolean; position?: GoTask; level?: Level };
  const id = String(msg.id);
  if (msg.cancel) {
    session?.then(s => s.terminate(id)).catch(() => {});
    return;
  }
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
