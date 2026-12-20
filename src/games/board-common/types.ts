// 四种棋共用的类型。规则引擎是纯函数，通过 Rules 接口交给 useBoardGame。

export type Mode = 'pvp' | 'pve';
export type Level = 1 | 2 | 3 | 4 | 5;
export const LEVELS: readonly Level[] = [1, 2, 3, 4, 5];
/** 0 = 先手（五子棋黑、象棋红、国际象棋白），1 = 后手 */
export type Player = 0 | 1;
export type BoardGameId = 'gomoku' | 'go' | 'chess' | 'xiangqi';

export interface GameConfig { mode: Mode; humanPlayer: Player; level: Level }

/** winner=null 为和棋；reason 是 i18n 键后缀，如 'five'、'resign' */
export interface GameOutcome { winner: Player | null; reason: string }

export interface Rules<P, M> {
  toMove(position: P): Player;
  /** 非法着法返回 null */
  play(position: P, move: M): P | null;
  outcome(position: P): GameOutcome | null;
  /** 为 true 时由人操作（如围棋点目）：不请求 AI，人机模式下人也可以走，不看 toMove */
  awaitingHumans?(position: P): boolean;
  /** 计入战绩的步数；不提供时为局面数 - 1（围棋要排除点目操作） */
  moveCount?(position: P): number;
}

/** 着法来源：本地 AI，将来也可以是网络对手 */
export interface MoveSource<P, M> {
  request(position: P, level: Level): Promise<M>;
  cancel(): void;
  dispose(): void;
}
