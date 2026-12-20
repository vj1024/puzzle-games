import { useState, useRef, useCallback, useEffect } from 'react';

export function useTimer() {
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startRef = useRef(0);
  const accumulatedRef = useRef(0);

  const tick = useCallback(() => {
    setElapsed(accumulatedRef.current + (Date.now() - startRef.current));
  }, []);

  // 离开页面时停掉 interval，避免泄漏
  useEffect(() => () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
  }, []);

  // 以 intervalRef 判断运行状态：同一事件里 start 后立即 pause 时，running 状态还没更新
  const start = useCallback(() => {
    if (intervalRef.current) return;
    startRef.current = Date.now();
    intervalRef.current = setInterval(tick, 100);
    setRunning(true);
  }, [tick]);

  /** 暂停并返回精确的累计用时（ms） */
  const pause = useCallback((): number => {
    if (!intervalRef.current) return accumulatedRef.current;
    accumulatedRef.current += Date.now() - startRef.current;
    clearInterval(intervalRef.current);
    intervalRef.current = null;
    setElapsed(accumulatedRef.current);
    setRunning(false);
    return accumulatedRef.current;
  }, []);

  const reset = useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = null;
    accumulatedRef.current = 0;
    startRef.current = 0;
    setElapsed(0);
    setRunning(false);
  }, []);

  const resume = useCallback(() => {
    start();
  }, [start]);

  return { elapsed, running, start, pause, resume, reset };
}
