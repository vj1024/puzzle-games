// Fairy-Stockfish worker：第一次请求时下载引擎；按请求搜索并返回 UCI 着法。
// 协议（经 AIClient，cancelByMessage）：{ id, position: FairySearch } → { id, move } | { id, error }；{ id, cancel: true } → 停止该搜索。
// 下载引擎期间每秒最多回一次 { id, alive: true }，让 AIClient 只在没有进展时才超时。
import { fetchBytes } from '../board-common/download';
import { startFairy, type FairyFactory, type FairySearch, type FairySession } from './fairySession';

const scope = self as unknown as {
  onmessage: ((e: { data: unknown }) => void) | null;
  postMessage(m: unknown): void;
  location: { origin: string };
};

let session: Promise<FairySession> | null = null;
const searches = new Map<number, AbortController>();
let currentId = 0; // 最近一个请求，保活消息报给它
let lastAlive = 0;

function alive() {
  const now = Date.now();
  if (now - lastAlive < 1000) return;
  lastAlive = now;
  scope.postMessage({ id: currentId, alive: true });
}

async function load(): Promise<FairySession> {
  const base = new URL(`${import.meta.env.BASE_URL}fairy-stockfish/`, scope.location.origin);
  const [factory, wasm] = await Promise.all([
    import(/* @vite-ignore */ new URL('fairy-stockfish.js', base).href).then(m => m.default as FairyFactory),
    fetchBytes(new URL('fairy-stockfish.wasm', base), alive),
  ]);
  return startFairy(factory, wasm);
}

scope.onmessage = async ({ data }) => {
  const msg = data as { id: number; cancel?: boolean; position?: FairySearch };
  if (msg.cancel) {
    searches.get(msg.id)?.abort();
    return;
  }
  currentId = msg.id;
  const ctl = new AbortController();
  searches.set(msg.id, ctl);
  try {
    // 加载失败（如网络中断）时清掉缓存，下次请求重试
    session ??= load().catch(e => { session = null; throw e; });
    const move = await (await session).bestMove(msg.position!, ctl.signal);
    if (!ctl.signal.aborted) scope.postMessage({ id: msg.id, move });
  } catch (e) {
    if (!ctl.signal.aborted) scope.postMessage({ id: msg.id, error: e instanceof Error ? e.message : String(e) });
  } finally {
    searches.delete(msg.id);
  }
};
