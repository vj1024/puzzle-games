import { useCallback, useEffect, useRef, useState } from 'react';
import { useRecords } from '../../store/RecordsContext';
import { AI_CANCELLED } from './aiClient';
import { LEVELS, type BoardGameId, type GameConfig, type GameOutcome, type MoveSource, type Player, type Rules } from './types';

export interface BoardGame<P, M> {
  config: GameConfig | null;        // null = 还没开局（显示设置面板）
  position: P | null;
  positions: P[];                   // positions[0] 为开局局面，走子数 = positions.length - 1
  outcome: GameOutcome | null;
  aiThinking: boolean;
  aiError: string | null;
  isHumanTurn: boolean;             // pvp 时只要没终局就是 true
  canUndo: boolean;
  start(config: GameConfig, initial: P): void;
  move(move: M): boolean;           // 被拒绝时返回 false，局面不变
  undo(): void;
  resign(): void;
  retryAi(): void;
  reset(): void;                    // 回到设置面板（config=null），取消 AI
}

/** 人机模式下悔棋的目标：当前之前最近一个轮到人下的局面，没有则返回 -1 */
function undoTarget<P>(positions: P[], rules: Rules<P, unknown>, config: GameConfig): number {
  if (config.mode === 'pvp') return positions.length - 2;
  for (let i = positions.length - 2; i >= 0; i--) {
    if (rules.toMove(positions[i]) === config.humanPlayer) return i;
  }
  return -1;
}

interface Saved<P, M> { config: GameConfig; positions: P[]; moves: M[]; startedAt: number }

/** 读存档并逐手重放校验；格式不对、有非法着法或已终局都丢弃 */
function loadSave<P, M>(key: string, rules: Rules<P, M>): Saved<P, M> | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const s = JSON.parse(raw);
    const c = s?.config;
    if (!c || !['pvp', 'pve'].includes(c.mode) || ![0, 1].includes(c.humanPlayer) || !LEVELS.includes(c.level)
      || !Array.isArray(s.moves) || s.initial == null) throw new Error('bad save');
    const positions: P[] = [s.initial];
    for (const m of s.moves as M[]) {
      const next = rules.play(positions[positions.length - 1], m);
      if (next === null) throw new Error('bad move');
      positions.push(next);
    }
    if (rules.outcome(positions[positions.length - 1])) throw new Error('finished');
    const config: GameConfig = { mode: c.mode, humanPlayer: c.humanPlayer, level: c.level };
    return { config, positions, moves: s.moves, startedAt: Number(s.startedAt) || Date.now() };
  } catch {
    localStorage.removeItem(key);
    return null;
  }
}

/**
 * 通用对局流程：同屏 / 人机、悔棋、认输、AI 调度、终局记战绩。
 * createAi 只在第一次需要 AI 时调用一次（之后复用，卸载时 dispose）。
 */
export function useBoardGame<P, M>(options: {
  game: BoardGameId;
  rules: Rules<P, M>;
  createAi: () => MoveSource<P, M>;
  /** 战绩分开统计的变体（由开局局面决定），如围棋的棋盘大小 */
  variant?: (initial: P) => string;
  /** 轮到 AI 时，当前局面至少要展示多少毫秒 AI 才能落子（如等吃子提示播完）；AI 思考已超过就不再等 */
  aiDelay?: (prev: P | undefined, next: P) => number;
  /** 进行中的对局存到 localStorage 的这个键（存开局局面 + 着法，恢复时重放），重新进入页面时继续 */
  saveKey?: string;
}): BoardGame<P, M> {
  const { game, rules, variant, saveKey, aiDelay } = options;
  const createAiRef = useRef(options.createAi);
  const aiRef = useRef<MoveSource<P, M> | null>(null);
  const { saveBoardGameResult } = useRecords();

  const [restored] = useState(() => (saveKey ? loadSave(saveKey, rules) : null));
  const [config, setConfig] = useState<GameConfig | null>(restored?.config ?? null);
  // 局面与着法一起更新：moves[i] 把 positions[i] 变成 positions[i+1]
  const [line, setLine] = useState<{ positions: P[]; moves: M[] }>(
    () => (restored ? { positions: restored.positions, moves: restored.moves } : { positions: [], moves: [] }),
  );
  const { positions } = line;
  const [resigned, setResigned] = useState<GameOutcome | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const startedAtRef = useRef(restored?.startedAt ?? 0);
  const recordedRef = useRef(false);

  const position = positions.length ? positions[positions.length - 1] : null;
  const outcome = resigned ?? (position === null ? null : rules.outcome(position));
  const toMove: Player | null = position === null ? null : rules.toMove(position);
  const live = config !== null && position !== null && outcome === null;
  const waiting = position !== null && rules.awaitingHumans?.(position) === true;
  const aiTurn = live && config.mode === 'pve' && !waiting && toMove !== config.humanPlayer;
  const aiThinking = aiTurn && aiError === null;
  const isHumanTurn = live && !aiTurn;
  const canUndo = live && positions.length > 1 && undoTarget(positions, rules, config) >= 0;

  // 轮到 AI 就请求；局面变化或卸载时 cleanup 取消，迟到结果靠 stale 丢弃
  useEffect(() => {
    if (!aiThinking || position === null || config === null) return;
    const ai = (aiRef.current ??= createAiRef.current());
    let stale = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const readyAt = Date.now() + (aiDelay?.(positions[positions.length - 2], position) ?? 0);
    ai.request(position, config.level).then(
      move => {
        if (stale) return;
        const next = rules.play(position, move);
        if (next === null) {
          setAiError('illegal');
          return;
        }
        const apply = () => setLine(l => ({ positions: [...l.positions, next], moves: [...l.moves, move] }));
        const wait = readyAt - Date.now();
        if (wait > 0) timer = setTimeout(apply, wait);
        else apply();
      },
      (e: unknown) => {
        const msg = e instanceof Error ? e.message : String(e);
        if (!stale && msg !== AI_CANCELLED) setAiError(msg);
      },
    );
    return () => {
      stale = true;
      clearTimeout(timer);
      ai.cancel();
    };
  }, [aiThinking, position, positions, config, rules, aiDelay]);

  useEffect(() => () => {
    aiRef.current?.dispose();
    aiRef.current = null;
  }, []);

  // 下过至少一手且未终局就存档，否则清掉
  useEffect(() => {
    if (!saveKey) return;
    try {
      if (config && line.moves.length && outcome === null) {
        localStorage.setItem(saveKey, JSON.stringify({ config, initial: line.positions[0], moves: line.moves, startedAt: startedAtRef.current }));
      } else {
        localStorage.removeItem(saveKey);
      }
    } catch {
      // 存储已满等：不影响对局
    }
  }, [saveKey, config, line, outcome]);

  // 终局只记一次
  useEffect(() => {
    if (!outcome || !config || recordedRef.current) return;
    recordedRef.current = true;
    saveBoardGameResult({
      game,
      ...(variant && positions.length ? { variant: variant(positions[0]) } : {}),
      mode: config.mode,
      ...(config.mode === 'pve' ? { level: config.level, humanPlayer: config.humanPlayer } : {}),
      winner: outcome.winner,
      reason: outcome.reason,
      moves: position !== null && rules.moveCount ? rules.moveCount(position) : positions.length - 1,
      time: Date.now() - startedAtRef.current,
    });
  }, [outcome, config, game, positions, position, rules, variant, saveBoardGameResult]);

  const start = useCallback((next: GameConfig, initial: P) => {
    setConfig(next);
    setLine({ positions: [initial], moves: [] });
    setResigned(null);
    setAiError(null);
    recordedRef.current = false;
    startedAtRef.current = Date.now();
  }, []);

  const move = useCallback((m: M): boolean => {
    if (!isHumanTurn || position === null) return false;
    const next = rules.play(position, m);
    if (next === null) return false;
    setLine(l => ({ positions: [...l.positions, next], moves: [...l.moves, m] }));
    return true;
  }, [isHumanTurn, position, rules]);

  const undo = useCallback(() => {
    if (!canUndo || config === null) return;
    const target = undoTarget(positions, rules, config);
    setLine(l => ({ positions: l.positions.slice(0, target + 1), moves: l.moves.slice(0, target) }));
    setAiError(null);
  }, [canUndo, config, positions, rules]);

  const resign = useCallback(() => {
    if (!live || toMove === null) return;
    const loser = config.mode === 'pve' ? config.humanPlayer : toMove;
    setResigned({ winner: (1 - loser) as Player, reason: 'resign' });
  }, [live, config, toMove]);

  const retryAi = useCallback(() => setAiError(null), []);

  const reset = useCallback(() => {
    setConfig(null);
    setLine({ positions: [], moves: [] });
    setResigned(null);
    setAiError(null);
  }, []);

  return { config, position, positions, outcome, aiThinking, aiError, isHumanTurn, canUndo, start, move, undo, resign, retryAi, reset };
}
