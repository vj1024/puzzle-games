import { useCallback, useEffect, useRef, useState } from 'react';
import { useRecords } from '../../store/RecordsContext';
import { AI_CANCELLED } from './aiClient';
import type { BoardGameId, GameConfig, GameOutcome, MoveSource, Player, Rules } from './types';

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
}): BoardGame<P, M> {
  const { game, rules, variant } = options;
  const createAiRef = useRef(options.createAi);
  const aiRef = useRef<MoveSource<P, M> | null>(null);
  const { saveBoardGameResult } = useRecords();

  const [config, setConfig] = useState<GameConfig | null>(null);
  const [positions, setPositions] = useState<P[]>([]);
  const [resigned, setResigned] = useState<GameOutcome | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const startedAtRef = useRef(0);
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
    ai.request(position, config.level).then(
      move => {
        if (stale) return;
        const next = rules.play(position, move);
        if (next === null) setAiError('illegal');
        else setPositions(ps => [...ps, next]);
      },
      (e: unknown) => {
        const msg = e instanceof Error ? e.message : String(e);
        if (!stale && msg !== AI_CANCELLED) setAiError(msg);
      },
    );
    return () => {
      stale = true;
      ai.cancel();
    };
  }, [aiThinking, position, config, rules]);

  useEffect(() => () => {
    aiRef.current?.dispose();
    aiRef.current = null;
  }, []);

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
    setPositions([initial]);
    setResigned(null);
    setAiError(null);
    recordedRef.current = false;
    startedAtRef.current = Date.now();
  }, []);

  const move = useCallback((m: M): boolean => {
    if (!isHumanTurn || position === null) return false;
    const next = rules.play(position, m);
    if (next === null) return false;
    setPositions(ps => [...ps, next]);
    return true;
  }, [isHumanTurn, position, rules]);

  const undo = useCallback(() => {
    if (!canUndo || config === null) return;
    const target = undoTarget(positions, rules, config);
    setPositions(ps => ps.slice(0, target + 1));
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
    setPositions([]);
    setResigned(null);
    setAiError(null);
  }, []);

  return { config, position, positions, outcome, aiThinking, aiError, isHumanTurn, canUndo, start, move, undo, resign, retryAi, reset };
}
