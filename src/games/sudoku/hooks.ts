import { useState, useCallback } from 'react';
import { useTimer } from '../../hooks/useTimer';
import { useRecords } from '../../store/RecordsContext';
import {
  initSudoku, setCellValue, toggleNote, isComplete, eraseCell, checkSolution,
  type Difficulty, type SudokuState, type CellValue,
} from './engine';

interface HistoryEntry {
  state: SudokuState;
  type: 'init' | 'set' | 'note' | 'erase';
}

export function useSudoku() {
  const [difficulty, setDifficultyState] = useState<Difficulty>('easy');
  const [state, setState] = useState<SudokuState>(() => initSudoku('easy'));
  const [selectedCell, setSelectedCell] = useState<[number, number] | null>(null);
  const [notesMode, setNotesMode] = useState(false);
  const [showErrors, setShowErrors] = useState(true);
  const [completed, setCompleted] = useState(false);
  const [checkErrors, setCheckErrors] = useState<Set<string>>(new Set());
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [paused, setPaused] = useState(false);
  // history[0] 是开局盘面，historyIndex 指向当前盘面
  const [history, setHistory] = useState<HistoryEntry[]>(() => [{ state, type: 'init' }]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const timer = useTimer();
  const { records, saveSudokuRecord } = useRecords();

  const startNew = useCallback((diff?: Difficulty) => {
    const d = diff ?? difficulty;
    setDifficultyState(d);
    const next = initSudoku(d);
    setState(next);
    setSelectedCell(null);
    setNotesMode(false);
    setCompleted(false);
    setIsNewRecord(false);
    setPaused(false);
    setCheckErrors(new Set());
    setHistory([{ state: next, type: 'init' }]);
    setHistoryIndex(0);
    timer.reset();
  }, [difficulty, timer]);

  const pushHistory = useCallback((newState: SudokuState, type: HistoryEntry['type']) => {
    setHistory(prev => {
      const trimmed = prev.slice(0, historyIndex + 1);
      return [...trimmed, { state: newState, type }];
    });
    setHistoryIndex(prev => prev + 1);
  }, [historyIndex]);

  const handleNumber = useCallback((num: number) => {
    if (!selectedCell || completed || paused) return;
    const [row, col] = selectedCell;

    if (notesMode) {
      const next = toggleNote(state, row, col, num);
      if (next !== state) {
        setState(next);
        pushHistory(next, 'note');
        setCheckErrors(new Set());
        if (!timer.running) timer.start();
      }
    } else {
      const next = setCellValue(state, row, col, num as CellValue);
      if (next !== state) {
        setState(next);
        pushHistory(next, 'set');
        setCheckErrors(new Set());
        if (!timer.running) timer.start();
        if (isComplete(next)) {
          const time = timer.pause();
          setCompleted(true);
          const isNew = saveSudokuRecord(difficulty, time);
          setIsNewRecord(isNew);
        }
      }
    }
  }, [selectedCell, completed, paused, state, notesMode, timer, difficulty, pushHistory, saveSudokuRecord]);

  const handleCheck = useCallback(() => {
    if (completed || paused) return;
    setCheckErrors(checkSolution(state));
  }, [state, completed, paused]);

  const handleErase = useCallback(() => {
    if (!selectedCell || completed || paused) return;
    const [row, col] = selectedCell;
    const next = eraseCell(state, row, col);
    if (next !== state) {
      setState(next);
      pushHistory(next, 'erase');
      setCheckErrors(new Set());
    }
  }, [selectedCell, completed, paused, state, pushHistory]);

  const handleUndo = useCallback(() => {
    if (historyIndex <= 0 || paused) return;
    setState(history[historyIndex - 1].state);
    setHistoryIndex(historyIndex - 1);
    setCheckErrors(new Set());
  }, [history, historyIndex, paused]);

  const handleRedo = useCallback(() => {
    if (historyIndex >= history.length - 1 || paused) return;
    const nextIndex = historyIndex + 1;
    setState(history[nextIndex].state);
    setHistoryIndex(nextIndex);
    setCheckErrors(new Set());
  }, [history, historyIndex, paused]);

  const pause = useCallback(() => {
    if (!timer.running) return;
    timer.pause();
    setPaused(true);
  }, [timer]);

  const resume = useCallback(() => {
    timer.resume();
    setPaused(false);
  }, [timer]);

  const bestRecord = records.sudoku[difficulty] ?? null;

  return {
    state, difficulty, selectedCell, notesMode, showErrors, checkErrors,
    completed, paused, isNewRecord, bestRecord, timer,
    pause, resume,
    setSelectedCell, setNotesMode, setShowErrors,
    startNew, handleNumber, handleCheck, handleErase, handleUndo, handleRedo,
    canUndo: historyIndex > 0,
    canRedo: historyIndex < history.length - 1,
  };
}
