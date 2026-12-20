import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/Button/Button';
import { Modal } from '../../components/Modal/Modal';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { useRecords } from '../../store/RecordsContext';
import { GameControls } from '../board-common/GameControls';
import { GameSetup, SetupOption } from '../board-common/GameSetup';
import { GridBoard, type BoardFlash, type PointMark } from '../board-common/GridBoard';
import type { GameConfig, GameOutcome, MoveSource } from '../board-common/types';
import { useBoardGame } from '../board-common/useBoardGame';
import { useBoardZoom } from '../board-common/BoardZoom';
import { captureInfo, createGo, GO_SIZES, goRules, playError, type GoMove, type GoPosition, type GoSize, type PlayError } from './engine';
import { GoAI } from './goAI';
import { toGtp } from './katagoQuery';
import { scoreArea } from './scoring';
import { ScorePanel } from './ScorePanel';
import styles from './Go.module.css';

/** 走子 + 判死子；页面测试注入假实现 */
export type GoEngine = MoveSource<GoPosition, GoMove> & { deadStones(p: GoPosition): Promise<number[]> };

type Saved = GameConfig & { size: GoSize };
const DEFAULT_CONFIG: Saved = { mode: 'pve', humanPlayer: 0, level: 2, size: 9 };

/** 战绩按棋盘大小分开统计 */
const goVariant = (p: GoPosition) => String(p.size);

/**
 * 吃子提示：先闪围住对方的子，再闪被提的子后消失。
 * 看最后两手：人机模式下人吃子后 AI 会立即应一手，key 不变才能让提示播完而不被撤掉或重播。
 */
function captureFlash(positions: GoPosition[]): BoardFlash | undefined {
  const now = positions[positions.length - 1]?.cells;
  for (let k = positions.length - 1; k >= Math.max(1, positions.length - 2); k--) {
    const prev = positions[k - 1], next = positions[k];
    const info = captureInfo(prev, next);
    if (!info) continue;
    const vanish = prev.cells[info.captured[0]] as 1 | 2;
    const captured = info.captured.filter(i => now[i] === 0); // 被提的点已再次落子就不画临时棋子
    return { key: next.moves.length, steps: [{ points: info.attackers }, { points: captured, vanish }] };
  }
  return undefined;
}

/** 吃子提示两步各 0.8 秒（见 GridBoard 的 FLASH_STEP_S），播完 AI 才落子；减少动态效果时不播也不等 */
const CAPTURE_FLASH_MS = 1600;
const waitForCaptureFlash = (prev: GoPosition | undefined, next: GoPosition) =>
  prev && captureInfo(prev, next) && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? CAPTURE_FLASH_MS : 0;

/** KataGo WASM 用了多线程，需要 SharedArrayBuffer */
const isolated = () => window.crossOriginIsolated === true;

export function Go({ createAi = () => new GoAI() }: { createAi?: () => GoEngine }) {
  const { t } = useTranslation();
  const [saved, setSaved] = useLocalStorage<Saved>('boardGameConfig:go', DEFAULT_CONFIG);
  // 走子与判死子共用一个引擎（一个 worker）
  const createRef = useRef(createAi);
  const aiRef = useRef<GoEngine | null>(null);
  const getAi = useCallback(() => (aiRef.current ??= createRef.current()), []);
  const zoom = useBoardZoom('go');
  const game = useBoardGame<GoPosition, GoMove>({ game: 'go', rules: goRules, createAi: getAi, variant: goVariant, saveKey: 'boardGameSave:go', aiDelay: waitForCaptureFlash });
  const { getBoardGameStats } = useRecords();
  const [dismissed, setDismissed] = useState(false);
  // 判死子：双人模式手动请求的局面、失败的局面（人机模式的请求由 enteredScoring 推导）
  const [requested, setRequested] = useState<GoPosition | null>(null);
  const [failedFor, setFailedFor] = useState<GoPosition | null>(null);
  const [settled, setSettled] = useState(() => new Set<GoPosition>()); // 已拿到结果的局面
  // 刚才点到的不能落子的点：只在同一局面下显示原因
  const [illegal, setIllegal] = useState<{ at: GoPosition; reason: PlayError } | null>(null);
  const names: [string, string] = [t('go.black'), t('go.white')];
  const { config, position, positions, outcome } = game;

  // 判死子结果异步返回时要拿最新的局面和 move
  const latest = useRef({ position, move: game.move });
  useLayoutEffect(() => { latest.current = { position, move: game.move }; });
  useEffect(() => () => aiRef.current?.dispose(), []);

  const requestDead = useCallback((p: GoPosition) => {
    getAi().deadStones(p).then(
      dead => {
        setSettled(s => new Set(s).add(p));
        if (latest.current.position !== p) return; // 局面已变（手动标记、继续对局、悔棋）：丢弃
        latest.current.move({ type: 'setDead', dead });
      },
      () => setFailedFor(p),
    );
  }, [getAi]);

  // 人机模式：双方停一手刚进入点目时自动判断；每个局面只判一次（悔棋退回来不再判）
  const enteredScoring = position?.phase === 'scoring' && positions[positions.length - 2]?.phase === 'play' ? position : null;
  const judged = useRef(new WeakSet<GoPosition>());
  useEffect(() => {
    if (!enteredScoring || config?.mode !== 'pve' || judged.current.has(enteredScoring)) return;
    judged.current.add(enteredScoring);
    requestDead(enteredScoring);
  }, [enteredScoring, config, requestDead]);

  const start = () => {
    const { mode, humanPlayer, level, size } = saved;
    game.start({ mode, humanPlayer, level }, createGo(size));
    setDismissed(false);
  };

  const scoring = position?.phase === 'scoring';
  const area = useMemo(() => (position && scoring ? scoreArea(position.cells, position.size, position.dead) : null), [position, scoring]);
  const marks = useMemo(() => {
    if (!position || !area) return undefined;
    const m = new Map<number, PointMark>();
    for (const i of position.dead) m.set(i, 'dead');
    area.owner.forEach((o, i) => {
      if (o && position.cells[i] === 0) m.set(i, o === 1 ? 'black-area' : 'white-area');
    });
    return m;
  }, [position, area]);

  const flash = useMemo(() => captureFlash(positions), [positions]);

  const resultTitle = (o: GameOutcome) => {
    if (config?.mode === 'pve') return t(o.winner === config.humanPlayer ? 'boardGame.youWin' : 'boardGame.youLose');
    return o.winner === null ? t('boardGame.draw') : t('boardGame.wins', { name: names[o.winner] });
  };

  const stats = config?.mode === 'pve' && position ? getBoardGameStats('go', config.level, goVariant(position)) : null;
  const toMove = position ? position.moves.length % 2 : 0;
  const lastMove = position?.moves[position.moves.length - 1];
  const pveBlocked = saved.mode === 'pve' && !isolated();
  const failed = position !== null && failedFor === position;
  const pending = position !== null && !failed && !settled.has(position)
    && (requested === position || (config?.mode === 'pve' && enteredScoring === position));

  const onPoint = (i: number) => {
    if (!position) return;
    if (scoring) {
      if (position.cells[i]) game.move({ type: 'toggleDead', index: i });
    } else if (position.cells[i] === 0 && game.isHumanTurn && !game.move({ type: 'play', index: i })) {
      const reason = playError(position, i);
      if (reason) setIllegal({ at: position, reason });
    }
  };

  return (
    <div className={styles.page} style={zoom.style}>
      <h1 className={styles.title}>{t('go.title')}</h1>

      {!config || !position ? (
        <GameSetup
          value={saved}
          onChange={v => setSaved({ ...saved, ...v })}
          onStart={start}
          playerNames={names}
          startDisabled={pveBlocked}
        >
          <SetupOption
            label={t('go.size')}
            options={GO_SIZES.map(s => ({ value: s, label: `${s}×${s}` }))}
            value={saved.size}
            onPick={size => setSaved({ ...saved, size })}
          />
          {pveBlocked && <p className={styles.notice}>{t('boardGame.needIsolation')}</p>}
        </GameSetup>
      ) : (
        <>
          <div className={styles.info}>
            <span>{`${position.size}×${position.size}`}</span>
            {config.mode === 'pve' && <span>{t(`boardGame.level${config.level}`)}</span>}
            <span>{t('go.captures', { black: position.captures[0], white: position.captures[1] })}</span>
            {!outcome && !scoring && <span className={styles.turn}>{t('boardGame.turn', { name: names[toMove] })}</span>}
            {!outcome && !scoring && lastMove?.type === 'pass' && (
              <span className={styles.turn}>{t('go.passed', { name: names[1 - toMove] })}</span>
            )}
            {stats && <span>{t('boardGame.stats', { ...stats })}</span>}
            {zoom.control}
          </div>
          <GridBoard
            size={position.size}
            cells={position.cells}
            lastMove={lastMove?.type === 'play' ? lastMove.index : undefined}
            marks={marks}
            disabled={!game.isHumanTurn}
            label={t('go.boardLabel', { size: position.size, moves: position.moves.length, name: names[toMove] })}
            announce={lastMove ? `${names[1 - toMove]} ${lastMove.type === 'play' ? toGtp(lastMove.index, position.size) : t('go.pass')}` : ''}
            onPoint={onPoint}
            hoverColor={scoring ? undefined : toMove === 0 ? 1 : 2}
            flash={flash}
          />
          {illegal?.at === position && <p className={styles.notice} role="alert">{t(`go.illegal.${illegal.reason}`)}</p>}
          {scoring && area && !outcome ? (
            <ScorePanel
              score={area.score}
              onConfirm={() => game.move({ type: 'score' })}
              onResume={() => game.move({ type: 'resume' })}
              onAutoDead={config.mode === 'pvp' && isolated() ? () => { setRequested(position); requestDead(position); } : undefined}
              autoDeadPending={pending}
              autoDeadFailed={failed}
            />
          ) : (
            !outcome && (
              <Button size="small" variant="secondary" className={styles.pass} disabled={!game.isHumanTurn} onClick={() => game.move({ type: 'pass' })}>
                {t('go.pass')}
              </Button>
            )
          )}
          <GameControls
            canUndo={game.canUndo}
            onUndo={game.undo}
            onResign={game.resign}
            resignDisabled={outcome !== null}
            onRestart={game.reset}
            aiThinking={game.aiThinking}
            aiError={game.aiError}
            onRetry={game.retryAi}
          />
        </>
      )}

      {outcome && !dismissed && (
        <Modal
          title={resultTitle(outcome)}
          actions={
            <>
              <Button onClick={start}>{t('boardGame.playAgain')}</Button>
              <Button variant="secondary" onClick={() => setDismissed(true)}>{t('common.back')}</Button>
            </>
          }
        >
          {t(outcome.reason === 'resign' ? 'boardGame.reason.resign' : 'go.reason.score')}
          {position?.score && ` · ${t('go.score', { black: position.score.black, white: position.score.white })}`}
        </Modal>
      )}
    </div>
  );
}
