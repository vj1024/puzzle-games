// Fairy-Stockfish worker 的消息处理（与 self、下载解耦，便于测试）。
// 协议（经 AIClient，cancelByMessage）：{ id, position: FairySearch } → { id, move } | { id, error }；{ id, cancel: true } → 停止该搜索。
// 加载引擎期间每秒最多回一次 { id, alive: true }，让 AIClient 只在没有进展时才超时。
import type { FairySearch, FairySession } from './fairySession';

interface Scope {
  onmessage: ((e: { data: unknown }) => void) | null;
  postMessage(m: unknown): void;
}

export function serveFairy(scope: Scope, load: (alive: () => void) => Promise<FairySession>): void {
  let session: Promise<FairySession> | null = null;
  const searches = new Map<number, AbortController>();
  let currentId = 0; // 最近一个请求，保活消息报给它
  let lastAlive = -Infinity;

  const alive = () => {
    const now = Date.now();
    if (now - lastAlive < 1000) return;
    lastAlive = now;
    scope.postMessage({ id: currentId, alive: true });
  };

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
      session ??= load(alive).catch(e => { session = null; throw e; });
      const move = await (await session).bestMove(msg.position!, ctl.signal);
      if (!ctl.signal.aborted) scope.postMessage({ id: msg.id, move });
    } catch (e) {
      if (!ctl.signal.aborted) scope.postMessage({ id: msg.id, error: e instanceof Error ? e.message : String(e) });
    } finally {
      searches.delete(msg.id);
    }
  };
}
