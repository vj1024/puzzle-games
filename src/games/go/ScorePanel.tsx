import { useTranslation } from 'react-i18next';
import { Button } from '../../components/Button/Button';
import type { GoScore } from './engine';
import styles from './ScorePanel.module.css';

/** 点目阶段：实时分数与确认/继续；onAutoDead 不传则不显示自动判断按钮 */
export function ScorePanel({ score, onConfirm, onResume, onAutoDead, autoDeadPending, autoDeadFailed }: {
  score: GoScore;
  onConfirm(): void;
  onResume(): void;
  onAutoDead?: () => void;
  autoDeadPending: boolean;
  autoDeadFailed: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className={styles.panel}>
      <p className={styles.hint}>{t('go.scoring')}</p>
      <p className={styles.score}>{t('go.score', { black: score.black, white: score.white })}</p>
      {autoDeadPending && <p className={styles.hint}>{t('boardGame.thinking')}</p>}
      {autoDeadFailed && <p className={styles.error}>{t('go.autoDeadFailed')}</p>}
      <div className={styles.actions}>
        <Button size="small" onClick={onConfirm}>{t('go.confirm')}</Button>
        <Button size="small" variant="secondary" onClick={onResume}>{t('go.resume')}</Button>
        {onAutoDead && (
          <Button size="small" variant="secondary" onClick={onAutoDead} disabled={autoDeadPending}>{t('go.autoDead')}</Button>
        )}
      </div>
    </div>
  );
}
