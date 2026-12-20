import { createContext, useContext, useCallback, type ReactNode } from 'react';
import { useLocalStorage } from '../hooks/useLocalStorage';

export interface SlidingRecord { time: number; steps: number }
export interface SudokuRecord { time: number }

export interface SlidingHistoryEntry {
  game: 'sliding-puzzle';
  size: number;
  time: number;       // duration in ms
  steps: number;
  completedAt: number; // timestamp
}

export interface SudokuHistoryEntry {
  game: 'sudoku';
  difficulty: string;
  time: number;
  completedAt: number;
}

export type HistoryEntry = SlidingHistoryEntry | SudokuHistoryEntry;

interface Records {
  slidingPuzzle: Record<string, SlidingRecord | null>;
  sudoku: Record<string, SudokuRecord | null>;
}

interface RecordsContextType {
  records: Records;
  history: HistoryEntry[];
  saveSlidingRecord: (size: number, time: number, steps: number) => boolean;
  saveSudokuRecord: (difficulty: string, time: number) => boolean;
}

const MAX_HISTORY = 1000;

const defaultRecords: Records = { slidingPuzzle: {}, sudoku: {} };
const RecordsContext = createContext<RecordsContextType | null>(null);

export function RecordsProvider({ children }: { children: ReactNode }) {
  const [records, setRecords] = useLocalStorage<Records>('records', defaultRecords);
  const [history, setHistory] = useLocalStorage<HistoryEntry[]>('history', []);

  const pushHistory = useCallback((entry: HistoryEntry) => {
    setHistory(prev => [entry, ...prev].slice(0, MAX_HISTORY));
  }, [setHistory]);

  const saveSlidingRecord = useCallback((size: number, time: number, steps: number): boolean => {
    const key = `${size}x${size}`;
    const existing = records.slidingPuzzle[key];
    const isNew = !existing || time < existing.time || (time === existing.time && steps < existing.steps);
    if (isNew) {
      setRecords(prev => ({
        ...prev,
        slidingPuzzle: { ...prev.slidingPuzzle, [key]: { time, steps } },
      }));
    }
    pushHistory({ game: 'sliding-puzzle', size, time, steps, completedAt: Date.now() });
    return isNew;
  }, [records, setRecords, pushHistory]);

  const saveSudokuRecord = useCallback((difficulty: string, time: number): boolean => {
    const existing = records.sudoku[difficulty];
    const isNew = !existing || time < existing.time;
    if (isNew) {
      setRecords(prev => ({
        ...prev,
        sudoku: { ...prev.sudoku, [difficulty]: { time } },
      }));
    }
    pushHistory({ game: 'sudoku', difficulty, time, completedAt: Date.now() });
    return isNew;
  }, [records, setRecords, pushHistory]);

  return (
    <RecordsContext.Provider value={{ records, history, saveSlidingRecord, saveSudokuRecord }}>
      {children}
    </RecordsContext.Provider>
  );
}

// 与 Provider 放在一起便于维护；代价仅是改此文件时 HMR 整页刷新
// eslint-disable-next-line react-refresh/only-export-components
export function useRecords() {
  const ctx = useContext(RecordsContext);
  if (!ctx) throw new Error('useRecords must be used within RecordsProvider');
  return ctx;
}
