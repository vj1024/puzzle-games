import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/Button/Button';
import { Modal } from '../../components/Modal/Modal';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { useRecords } from '../../store/RecordsContext';
import { GameControls } from '../board-common/GameControls';
import { GameSetup } from '../board-common/GameSetup';
import type { GameConfig, GameOutcome, MoveSource } from '../board-common/types';
import { useBoardGame } from '../board-common/useBoardGame';
import { useBoardZoom } from '../board-common/BoardZoom';
import { FAIRY_LEVELS, FairyAI } from '../fairy/fairyAI';
import { ChessBoard } from './ChessBoard';
import { checkedKing, chessRules, createChess, sanOf, type ChessPosition } from './engine';
import styles from './Chess.module.css';

const DEFAULT_CONFIG: GameConfig = { mode: 'pve', humanPlayer: 0, level: 2 };
const defaultAi = () => new FairyAI<ChessPosition>('chess', p => p.moves, FAIRY_LEVELS);

/** Fairy-Stockfish WASM 用了多线程，需要 SharedArrayBuffer */
const isolated = () => window.crossOriginIsolated === true;

export function Chess({ createAi = defaultAi }: { createAi?: () => MoveSource<ChessPosition, string> }) {
  const { t } = useTranslation();
  const [saved, setSaved] = useLocalStorage<GameConfig>('boardGameConfig:chess', DEFAULT_CONFIG);
  const zoom = useBoardZoom('chess');
  const game = useBoardGame<ChessPosition, string>({ game: 'chess', rules: chessRules, createAi, saveKey: 'boardGameSave:chess' });
  const { getBoardGameStats } = useRecords();
  const [dismissed, setDismissed] = useState(false);
  const names: [string, string] = [t('chess.white'), t('chess.black')];
  const pveBlocked = saved.mode === 'pve' && !isolated();

  const start = () => {
    const { mode, humanPlayer, level } = saved;
    game.start({ mode, humanPlayer, level }, createChess());
    setDismissed(false);
  };

  const resultTitle = (o: GameOutcome) => {
    if (o.winner === null) return t('boardGame.draw');
    if (game.config?.mode === 'pve') return t(o.winner === game.config.humanPlayer ? 'boardGame.youWin' : 'boardGame.youLose');
    return t('boardGame.wins', { name: names[o.winner] });
  };
  const reasonText = (o: GameOutcome) => t(o.reason === 'resign' ? 'boardGame.reason.resign' : `chess.reason.${o.reason}`);

  const { config, position, positions, outcome } = game;
  const stats = config?.mode === 'pve' ? getBoardGameStats('chess', config.level) : null;
  const toMove = position ? chessRules.toMove(position) : 0;
  const last = position?.moves[position.moves.length - 1];
  const announce = last ? `${names[1 - toMove]} ${sanOf(positions[positions.length - 2], last)}` : '';
  const orientation = config?.mode === 'pve' && config.humanPlayer === 1 ? 'black' : 'white';

  return (
    <div className={styles.page} style={zoom.style}>
      <h1 className={styles.title}>{t('chess.title')}</h1>

      {!config || !position ? (
        <GameSetup value={saved} onChange={v => setSaved({ ...saved, ...v })} onStart={start} playerNames={names} startDisabled={pveBlocked}>
          {pveBlocked && <p className={styles.notice}>{t('boardGame.needIsolation')}</p>}
        </GameSetup>
      ) : (
        <>
          <div className={styles.info}>
            {config.mode === 'pve' && <span>{t(`boardGame.level${config.level}`)}</span>}
            {!outcome && <span className={styles.turn}>{t('boardGame.turn', { name: names[toMove] })}</span>}
            {!outcome && checkedKing(position) && <span className={styles.check}>{t('chess.check')}</span>}
            {stats && <span>{t('boardGame.stats', { ...stats })}</span>}
            {zoom.control}
          </div>
          <ChessBoard
            position={position}
            orientation={orientation}
            disabled={!game.isHumanTurn}
            label={t('chess.boardLabel')}
            announce={announce}
            onMove={game.move}
          />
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
          {reasonText(outcome)}
        </Modal>
      )}
    </div>
  );
}
