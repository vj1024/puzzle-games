import { useTranslation } from 'react-i18next';
import { Button } from '../../components/Button/Button';
import styles from './GameControls.module.css';
import { AI_TIMEOUT } from './aiClient';

/** 对局操作栏：悔棋、认输、新对局，以及 AI 状态 */
export function GameControls({ canUndo, onUndo, onResign, resignDisabled, onRestart, aiThinking, aiError, onRetry }: {
  canUndo: boolean;
  onUndo(): void;
  onResign(): void;
  resignDisabled: boolean;
  onRestart(): void;
  aiThinking: boolean;
  aiError: string | null;
  onRetry(): void;
}) {
  const { t } = useTranslation();
  return (
    <div className={styles.controls}>
      <div className={styles.status} aria-live="polite">
        {aiThinking && t('boardGame.thinking')}
        {aiError && (
          <>
            {/* 带上原因，便于用户反馈 */}
            <span className={styles.error}>{`${t('boardGame.aiError')}：${aiError === AI_TIMEOUT ? t('boardGame.timeout') : aiError}`}</span>
            <Button size="small" variant="secondary" onClick={onRetry}>{t('boardGame.retry')}</Button>
          </>
        )}
      </div>
      <div className={styles.actions}>
        <Button size="small" variant="secondary" disabled={!canUndo} onClick={onUndo}>{t('boardGame.undo')}</Button>
        <Button size="small" variant="secondary" disabled={resignDisabled} onClick={onResign}>{t('boardGame.resign')}</Button>
        <Button size="small" variant="secondary" onClick={onRestart}>{t('boardGame.newGame')}</Button>
      </div>
    </div>
  );
}
