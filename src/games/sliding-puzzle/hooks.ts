import { useState, useCallback } from 'react';
import { useTimer } from '../../hooks/useTimer';
import { useRecords } from '../../store/RecordsContext';
import {
  initSlidingPuzzle, moveTiles, moveByDirection, isComplete,
  type SlidingState,
} from './engine';

const SIZES = [3, 4, 5, 6, 7, 8, 9, 10] as const;
export type SlidingSize = typeof SIZES[number];

const DEFAULT_SIZE: SlidingSize = 4;

function loadSavedSize(): SlidingSize {
  try {
    const saved = localStorage.getItem('slidingPuzzleSize');
    if (saved) {
      const n = parseInt(saved, 10);
      if (SIZES.includes(n as SlidingSize)) return n as SlidingSize;
    }
  } catch { /* localStorage 不可用时用默认尺寸 */ }
  return DEFAULT_SIZE;
}

export function useSlidingPuzzle() {
  const [size, setSizeState] = useState<SlidingSize>(loadSavedSize);
  const [state, setState] = useState<SlidingState>(() => initSlidingPuzzle(loadSavedSize()));
  const [completed, setCompleted] = useState(false);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [paused, setPaused] = useState(false);
  const timer = useTimer();
  const { records, saveSlidingRecord } = useRecords();

  const startNew = useCallback((newSize?: SlidingSize) => {
    const s = newSize ?? size;
    setSizeState(s);
    localStorage.setItem('slidingPuzzleSize', String(s));
    setState(initSlidingPuzzle(s));
    setCompleted(false);
    setIsNewRecord(false);
    setPaused(false);
    timer.reset();
  }, [size, timer]);

  const handleMove = useCallback((tileIndex: number) => {
    if (completed || paused) return;
    const next = moveTiles(state, tileIndex);
    if (!next) return;
    setState(next);
    if (!timer.running) timer.start();
    if (isComplete(next)) {
      const time = timer.pause();
      setCompleted(true);
      const isNew = saveSlidingRecord(next.size, time, next.steps);
      setIsNewRecord(isNew);
    }
  }, [state, completed, paused, timer, saveSlidingRecord]);

  const handleDirection = useCallback((dir: 'up' | 'down' | 'left' | 'right') => {
    if (completed || paused) return;
    const next = moveByDirection(state, dir);
    if (!next) return;
    setState(next);
    if (!timer.running) timer.start();
    if (isComplete(next)) {
      const time = timer.pause();
      setCompleted(true);
      const isNew = saveSlidingRecord(next.size, time, next.steps);
      setIsNewRecord(isNew);
    }
  }, [state, completed, paused, timer, saveSlidingRecord]);

  const handlePause = useCallback(() => {
    if (!timer.running) return;
    timer.pause();
    setPaused(true);
  }, [timer]);

  const handleResume = useCallback(() => {
    timer.resume();
    setPaused(false);
  }, [timer]);

  const recordKey = `${size}x${size}`;
  const bestRecord = records.slidingPuzzle[recordKey] ?? null;

  return {
    size, state, completed, paused, isNewRecord, bestRecord,
    SIZES, timer,
    startNew, handleMove, handleDirection,
    pause: handlePause, resume: handleResume,
  };
}
