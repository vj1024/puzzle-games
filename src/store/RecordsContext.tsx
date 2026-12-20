import { createContext, useContext, useCallback, type ReactNode } from 'react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import type { BoardGameId, Level, Mode, Player } from '../games/board-common/types';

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

export interface BoardGameHistoryEntry {
  game: BoardGameId;
  variant?: string;      // 同一棋类下分开统计的变体，如围棋的棋盘大小
  mode: Mode;
  level?: Level;         // 仅人机模式
  humanPlayer?: Player;  // 仅人机模式
  winner: Player | null; // null = 和棋
  reason: string;
  moves: number;
  time: number;
  completedAt: number;
}

export interface BoardGameStats { win: number; loss: number; draw: number }

export type HistoryEntry = SlidingHistoryEntry | SudokuHistoryEntry | BoardGameHistoryEntry;

interface Records {
  slidingPuzzle: Record<string, SlidingRecord | null>;
  sudoku: Record<string, SudokuRecord | null>;
  // 可选：旧数据没有这个字段
  // 键为 game，有变体时为 `${game}:${variant}`
  boardGames?: Partial<Record<string, Partial<Record<Level, BoardGameStats>>>>;
}

interface RecordsContextType {
  records: Records;
  history: HistoryEntry[];
  saveSlidingRecord: (size: number, time: number, steps: number) => boolean;
  saveSudokuRecord: (difficulty: string, time: number) => boolean;
  saveBoardGameResult: (entry: Omit<BoardGameHistoryEntry, 'completedAt'>) => void;
  getBoardGameStats: (game: BoardGameId, level: Level, variant?: string) => BoardGameStats;
}

const EMPTY_STATS: BoardGameStats = { win: 0, loss: 0, draw: 0 };
const statsKey = (game: BoardGameId, variant?: string) => (variant ? `${game}:${variant}` : game);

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

  const saveBoardGameResult = useCallback((entry: Omit<BoardGameHistoryEntry, 'completedAt'>) => {
    pushHistory({ ...entry, completedAt: Date.now() });
    const { game, variant, mode, level, winner, humanPlayer } = entry;
    if (mode !== 'pve' || !level) return; // 同屏对战只记历史
    const key: keyof BoardGameStats = winner === null ? 'draw' : winner === humanPlayer ? 'win' : 'loss';
    setRecords(prev => {
      const k = statsKey(game, variant);
      const byGame = prev.boardGames?.[k] ?? {};
      const stats = byGame[level] ?? EMPTY_STATS;
      return {
        ...prev,
        boardGames: { ...prev.boardGames, [k]: { ...byGame, [level]: { ...stats, [key]: stats[key] + 1 } } },
      };
    });
  }, [setRecords, pushHistory]);

  const getBoardGameStats = useCallback(
    (game: BoardGameId, level: Level, variant?: string) => records.boardGames?.[statsKey(game, variant)]?.[level] ?? EMPTY_STATS,
    [records],
  );

  return (
    <RecordsContext.Provider value={{ records, history, saveSlidingRecord, saveSudokuRecord, saveBoardGameResult, getBoardGameStats }}>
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
