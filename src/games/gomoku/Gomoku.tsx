import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/Button/Button';
import { Modal } from '../../components/Modal/Modal';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { useRecords } from '../../store/RecordsContext';
import { AIClient } from '../board-common/aiClient';
import { GameControls } from '../board-common/GameControls';
import { GameSetup, SetupOption } from '../board-common/GameSetup';
import type { GameConfig, GameOutcome } from '../board-common/types';
import { useBoardGame } from '../board-common/useBoardGame';
import { useBoardZoom } from '../board-common/BoardZoom';
import { GomokuBoard } from './Board';
import { createGomoku, gomokuRules, type GomokuPosition, type GomokuRule } from './engine';
import styles from './Gomoku.module.css';

type Saved = GameConfig & { rule: GomokuRule };
const DEFAULT_CONFIG: Saved = { mode: 'pve', humanPlayer: 0, level: 2, rule: 'freestyle' };

const createAi = () => new AIClient<GomokuPosition, number>(
  () => new Worker(new URL('./ai.worker.ts', import.meta.url), { type: 'module' }),
);

export function Gomoku() {
  const { t } = useTranslation();
  const [saved, setSaved] = useLocalStorage<Saved>('boardGameConfig:gomoku', DEFAULT_CONFIG);
  const zoom = useBoardZoom('gomoku');
  const game = useBoardGame<GomokuPosition, number>({ game: 'gomoku', rules: gomokuRules, createAi, saveKey: 'boardGameSave:gomoku' });
  const { getBoardGameStats } = useRecords();
  const [dismissed, setDismissed] = useState(false);
  const names: [string, string] = [t('gomoku.black'), t('gomoku.white')];

  const start = () => {
    const { mode, humanPlayer, level, rule } = saved;
    game.start({ mode, humanPlayer, level }, createGomoku(rule));
    setDismissed(false);
  };

  const resultTitle = (o: GameOutcome) => {
    if (o.winner === null) return t('boardGame.draw');
    if (game.config?.mode === 'pve') return t(o.winner === game.config.humanPlayer ? 'boardGame.youWin' : 'boardGame.youLose');
    return t('boardGame.wins', { name: names[o.winner] });
  };
  const reasonText = (o: GameOutcome) =>
    t(o.reason === 'resign' ? 'boardGame.reason.resign' : `gomoku.reason.${o.reason}`);

  const { config, position, outcome } = game;
  const stats = config?.mode === 'pve' ? getBoardGameStats('gomoku', config.level) : null;

  return (
    <div className={styles.page} style={zoom.style}>
      <h1 className={styles.title}>{t('gomoku.title')}</h1>

      {!config || !position ? (
        <GameSetup value={saved} onChange={v => setSaved({ ...saved, ...v })} onStart={start} playerNames={names}>
          <SetupOption
            label={t('gomoku.rule')}
            options={[
              { value: 'freestyle' as GomokuRule, label: t('gomoku.freestyle') },
              { value: 'renju' as GomokuRule, label: t('gomoku.renju') },
            ]}
            value={saved.rule}
            onPick={rule => setSaved({ ...saved, rule })}
          />
        </GameSetup>
      ) : (
        <>
          <div className={styles.info}>
            <span>{t(`gomoku.${position.rule}`)}</span>
            {config.mode === 'pve' && <span>{t(`boardGame.level${config.level}`)}</span>}
            {!outcome && <span className={styles.turn}>{t('boardGame.turn', { name: names[position.moves.length % 2] })}</span>}
            {stats && <span>{t('boardGame.stats', { ...stats })}</span>}
            {zoom.control}
          </div>
          <GomokuBoard position={position} onPlay={game.move} disabled={!game.isHumanTurn} />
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
