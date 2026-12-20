import { useTranslation } from 'react-i18next';
import styles from './BestRecord.module.css';

interface BestRecordProps {
  time?: number | null;
  steps?: number | null;
}

function formatTime(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  if (min > 0) return `${min}m ${sec}s`;
  return `${sec}s`;
}

export function BestRecord({ time, steps }: BestRecordProps) {
  const { t } = useTranslation();

  if (!time && !steps) {
    return <span className={styles.empty}>{t('common.noRecord')}</span>;
  }

  return (
    <div className={styles.record}>
      {time != null && (
        <span>{t('common.time')}: <span className={styles.value}>{formatTime(time)}</span></span>
      )}
      {steps != null && (
        <span>{t('common.steps')}: <span className={styles.value}>{steps}</span></span>
      )}
    </div>
  );
}
