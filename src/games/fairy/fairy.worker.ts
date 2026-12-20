// Fairy-Stockfish worker 入口：第一次请求时下载引擎，消息处理见 fairyWorker.ts。
import { fetchBytes } from '../board-common/download';
import { startFairy, type FairyFactory } from './fairySession';
import { serveFairy } from './fairyWorker';

const scope = self as unknown as Parameters<typeof serveFairy>[0] & { location: { origin: string } };

serveFairy(scope, async alive => {
  const base = new URL(`${import.meta.env.BASE_URL}fairy-stockfish/`, scope.location.origin);
  const [factory, wasm] = await Promise.all([
    import(/* @vite-ignore */ new URL('fairy-stockfish.js', base).href).then(m => m.default as FairyFactory),
    fetchBytes(new URL('fairy-stockfish.wasm', base), alive),
  ]);
  return startFairy(factory, wasm);
});
